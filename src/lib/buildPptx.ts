/**
 * Builds a real .pptx from the deck, using the same boxes and font sizes as the
 * on-screen editor (src/lib/slideSpec.ts), so the file matches what was edited.
 *
 * Pictures are cropped to their box (like CSS object-fit: cover) before they are
 * placed, so they are never stretched. Speaker notes go into the notes pane.
 */
import {
  BODY_FONT,
  Box,
  CANVAS,
  DeckSlide,
  LIST_INDENT,
  THEME,
  TITLE_FONT,
  fitList,
  fitText,
  getBoxes,
  normalizeSlides,
  resolveTheme,
  DeckTheme,
} from "./slideSpec";

const PX = 1 / 96; // px -> inches
const PT = 0.75; // px -> points
const hex = (c: string) => c.replace("#", "").toUpperCase();

export interface BuildPptxOptions {
  /** Returns a "image/jpeg;base64,..." string cropped to the box aspect, or null if it can't be loaded. */
  prepareImage: (url: string, box: Box) => Promise<string | null>;
  /** Returns a full-slide gradient image for the title slide, or null for a flat colour. */
  coverBackground?: (theme: DeckTheme) => Promise<string | null>;
  outputType?: "blob" | "nodebuffer";
  onProgress?: (done: number, total: number) => void;
}

export interface BuildPptxResult {
  data: any;
  /** Pictures that could not be fetched and were left out. */
  skippedImages: number;
}

const inch = (px: number) => Math.round(px * PX * 1000) / 1000;
const boxIn = (b: Box) => ({ x: inch(b.x), y: inch(b.y), w: inch(b.w), h: inch(b.h) });

export async function buildPptx(content: any, options: BuildPptxOptions): Promise<BuildPptxResult> {
  const PptxGenJS = (await import("pptxgenjs")).default;
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: "GOQII_16x9", width: inch(CANVAS.w), height: inch(CANVAS.h) });
  pptx.layout = "GOQII_16x9";
  pptx.title = content?.title || "Presentation";

  const slides: DeckSlide[] = normalizeSlides(content?.slides);
  const theme = resolveTheme(content?.theme || slides[0]?.theme);
  const logoUrl: string | undefined = content?.logoUrl;
  const hasLogo = !!logoUrl;
  let skipped = 0;

  let coverBg: string | null = null;
  if (slides.some((s) => s.layout === "title-only") && options.coverBackground) {
    coverBg = await options.coverBackground(theme);
  }

  let logoCache: { data: string | null; box: Box } | null = null;

  for (let i = 0; i < slides.length; i++) {
    const s = slides[i];
    const b = getBoxes(s, hasLogo);
    const slide = pptx.addSlide();
    const isCover = b.coverStyle;

    if (isCover) {
      if (coverBg) slide.background = { data: coverBg };
      else slide.background = { color: hex(theme.accentDark) };
    } else {
      slide.background = { color: hex(THEME.background) };
      slide.addShape("rect" as any, { x: 0, y: 0, w: inch(CANVAS.w), h: inch(10), fill: { color: hex(theme.accent) }, line: { color: hex(theme.accent), width: 0 } });
    }

    // Logo
    if (logoUrl) {
      if (!logoCache || logoCache.box.w !== b.logo.w || logoCache.box.h !== b.logo.h) {
        logoCache = { data: await options.prepareImage(logoUrl, { ...b.logo, contain: true } as any), box: b.logo };
      }
      if (logoCache.data) {
        slide.addImage({ data: logoCache.data, ...boxIn(b.logo) });
      } else skipped++;
    }

    // Title
    const titleFit = fitText(
      s.title || "",
      b.title,
      isCover ? TITLE_FONT.cover : TITLE_FONT.content,
      isCover ? TITLE_FONT.coverMin : TITLE_FONT.min,
      isCover ? 4 : 2,
    );
    slide.addText(s.title || "", {
      ...boxIn(b.title),
      fontFace: "Calibri",
      fontSize: Math.round(titleFit.fontPx * PT * 10) / 10,
      bold: true,
      color: isCover ? "FFFFFF" : hex(THEME.text),
      valign: isCover ? "bottom" : "middle",
      margin: 0,
      fit: "none",
    });

    if (b.subtitle && s.subtitle) {
      const f = fitText(s.subtitle, b.subtitle, BODY_FONT.subtitle, 18);
      slide.addText(s.subtitle, {
        ...boxIn(b.subtitle),
        fontFace: "Calibri",
        fontSize: Math.round(f.fontPx * PT * 10) / 10,
        color: hex(theme.accentSoft),
        valign: "top",
        margin: 0,
        fit: "none",
      });
    }

    const addList = (items: string[], box: Box, base: number, numbered = false) => {
      if (!items.length) return;
      const f = fitList(items, box, base, BODY_FONT.min);
      const runs = items.map((t) => ({
        text: t,
        options: {
          bullet: numbered ? { type: "number" as const, indent: LIST_INDENT * PT } : { indent: LIST_INDENT * PT },
          paraSpaceAfter: Math.round(f.fontPx * 0.55 * PT * 10) / 10,
          breakLine: true,
        },
      }));
      slide.addText(runs as any, {
        ...boxIn(box),
        fontFace: "Calibri",
        fontSize: Math.round(f.fontPx * PT * 10) / 10,
        color: hex(THEME.text),
        valign: "top",
        lineSpacingMultiple: 1.08,
        margin: 0,
        fit: "none",
      });
    };

    if (b.body) {
      if (s.layout === "summary") addList(s.takeaways || [], b.body, BODY_FONT.summary, true);
      else addList(s.bulletPoints || [], b.body, BODY_FONT.bullets);
    }
    if (b.left && b.right) {
      const lf = fitList(s.leftColumn || [], b.left, BODY_FONT.columns, BODY_FONT.min).fontPx;
      const rf = fitList(s.rightColumn || [], b.right, BODY_FONT.columns, BODY_FONT.min).fontPx;
      const base = Math.min(lf, rf);
      addList(s.leftColumn || [], b.left, base);
      addList(s.rightColumn || [], b.right, base);
    }
    if (b.caption && s.caption) {
      const f = fitText(s.caption, b.caption, BODY_FONT.caption, 16, 2);
      slide.addText(s.caption, {
        ...boxIn(b.caption),
        fontFace: "Calibri",
        fontSize: Math.round(f.fontPx * PT * 10) / 10,
        color: hex(THEME.muted),
        align: "center",
        valign: "middle",
        margin: 0,
        fit: "none",
      });
    }

    // Picture
    if (b.image && s.imageUrl) {
      const data = await options.prepareImage(s.imageUrl, b.image);
      if (data) slide.addImage({ data, ...boxIn(b.image) });
      else skipped++;
    }

    if (s.speakerNotes?.trim()) slide.addNotes(s.speakerNotes.trim());
    options.onProgress?.(i + 1, slides.length);
  }

  const data = await pptx.write({ outputType: options.outputType || "blob" } as any);
  return { data, skippedImages: skipped };
}

// ---------------------------------------------------------------------------
// Browser helpers (canvas). Not used in Node tests.
// ---------------------------------------------------------------------------

async function loadBitmap(url: string): Promise<ImageBitmap | null> {
  try {
    const res = await fetch(url, { mode: "cors" });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await createImageBitmap(blob);
  } catch {
    return null;
  }
}

/** Crop a picture to the box aspect (cover). `contain` boxes (logos) keep the whole image on a transparent canvas. */
export async function browserPrepareImage(url: string, box: Box & { contain?: boolean }): Promise<string | null> {
  const bmp = await loadBitmap(url);
  if (!bmp) return null;
  const scale = 2; // render at 2x for sharpness, capped below
  let w = Math.round(box.w * scale);
  let h = Math.round(box.h * scale);
  const maxW = 1600;
  if (w > maxW) {
    h = Math.round((h * maxW) / w);
    w = maxW;
  }
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  if (box.contain) {
    const r = Math.min(w / bmp.width, h / bmp.height);
    const dw = bmp.width * r;
    const dh = bmp.height * r;
    ctx.drawImage(bmp, (w - dw) / 2, (h - dh) / 2, dw, dh);
    bmp.close?.();
    return canvas.toDataURL("image/png").replace(/^data:/, "");
  }
  const r = Math.max(w / bmp.width, h / bmp.height);
  const dw = bmp.width * r;
  const dh = bmp.height * r;
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, (w - dw) / 2, (h - dh) / 2, dw, dh);
  bmp.close?.();
  return canvas.toDataURL("image/jpeg", 0.88).replace(/^data:/, "");
}

export async function browserCoverBackground(theme: DeckTheme): Promise<string | null> {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 1280, 720);
  g.addColorStop(0, theme.accentDark);
  g.addColorStop(1, theme.accent);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1280, 720);
  return canvas.toDataURL("image/jpeg", 0.9).replace(/^data:/, "");
}
