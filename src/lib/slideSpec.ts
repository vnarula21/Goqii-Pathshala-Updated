/**
 * Single source of truth for how a generated slide is laid out.
 *
 * Every slide lives on a fixed 1280 x 720 (16:9) canvas. The in-browser editor
 * (SlideCanvas) and the PowerPoint builder (stage 4) both read the boxes and
 * font sizes from here, so what you edit is exactly what you export.
 *
 * Units are canvas pixels. PowerPoint points = px * 0.75 and inches = px / 96
 * (1280 x 720 px == 13.333 x 7.5 in).
 */

export type SlideLayout =
  | "title-only"
  | "bullets-with-image"
  | "bullets-full"
  | "two-column"
  | "image-focus"
  | "summary";

export const LAYOUT_OPTIONS: { value: SlideLayout; label: string; hasImage: boolean }[] = [
  { value: "title-only", label: "Title slide", hasImage: true },
  { value: "bullets-with-image", label: "Bullets + image", hasImage: true },
  { value: "bullets-full", label: "Bullets (full width)", hasImage: false },
  { value: "two-column", label: "Two columns", hasImage: true },
  { value: "image-focus", label: "Big image", hasImage: true },
  { value: "summary", label: "Summary / takeaways", hasImage: true },
];

export interface DeckSlide {
  id: string;
  slideNumber?: number;
  layout: SlideLayout;
  title: string;
  subtitle?: string;
  bulletPoints?: string[];
  leftColumn?: string[];
  rightColumn?: string[];
  takeaways?: string[];
  caption?: string;
  speakerNotes?: string;
  imageUrl?: string;
  imageSuggestion?: string;
  hideImage?: boolean;
  [key: string]: any;
}

export const CANVAS = { w: 1280, h: 720 } as const;

export const THEME = {
  background: "#ffffff",
  text: "#0f172a",
  muted: "#475569",
  accent: "#1d4ed8",
  accentDark: "#172554",
  accentSoft: "#dbeafe",
  titleFont: "Calibri, 'Segoe UI', Arial, sans-serif",
  bodyFont: "Calibri, 'Segoe UI', Arial, sans-serif",
} as const;

export interface DeckTheme {
  accent: string;
  accentDark: string;
  accentSoft: string;
}

const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0");
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}
function rgbToHex(r: number, g: number, b: number) {
  return `#${[r, g, b].map((v) => clamp(v).toString(16).padStart(2, "0")).join("")}`;
}
const mix = (hex: string, target: [number, number, number], amt: number) => {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex(r + (target[0] - r) * amt, g + (target[1] - g) * amt, b + (target[2] - b) * amt);
};

/** A full colour set from one brand colour: dark shade for the cover, soft tint for subtitles. */
export function deriveTheme(accent: string): DeckTheme {
  const safe = /^#?[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(accent) ? (accent.startsWith("#") ? accent : `#${accent}`) : "#1d4ed8";
  return { accent: safe, accentDark: mix(safe, [0, 0, 0], 0.62), accentSoft: mix(safe, [255, 255, 255], 0.82) };
}

export const THEME_PRESETS: { id: string; label: string; theme: DeckTheme }[] = [
  { id: "ocean", label: "Ocean blue", theme: deriveTheme("#1d4ed8") },
  { id: "emerald", label: "Emerald", theme: deriveTheme("#047857") },
  { id: "violet", label: "Violet", theme: deriveTheme("#6d28d9") },
  { id: "crimson", label: "Crimson", theme: deriveTheme("#be123c") },
  { id: "sunset", label: "Sunset orange", theme: deriveTheme("#c2410c") },
  { id: "teal", label: "Teal", theme: deriveTheme("#0f766e") },
  { id: "slate", label: "Slate", theme: deriveTheme("#334155") },
];

/** "Auto": a pleasant preset picked from the topic, so the same topic always gets the same look. */
export function autoTheme(seed: string): DeckTheme {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return THEME_PRESETS[h % THEME_PRESETS.length].theme;
}

export function resolveTheme(t?: Partial<DeckTheme> | null): DeckTheme {
  if (t?.accent) return deriveTheme(t.accent);
  return THEME_PRESETS[0].theme;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SlideBoxes {
  title: Box;
  subtitle?: Box;
  body?: Box;
  left?: Box;
  right?: Box;
  caption?: Box;
  image?: Box;
  logo: Box;
  coverStyle: boolean;
}

const MARGIN = 64;

/** True when this slide should show an image box. */
export function slideHasImage(slide: Pick<DeckSlide, "layout" | "hideImage">): boolean {
  if (slide.layout === "bullets-full") return false;
  if (slide.layout === "image-focus") return true;
  return !slide.hideImage;
}

export function getBoxes(slide: Pick<DeckSlide, "layout" | "hideImage">, hasLogo: boolean): SlideBoxes {
  const img = slideHasImage(slide);
  const contentTitle: Box = { x: MARGIN, y: 40, w: hasLogo ? 940 : 1152, h: 120 };
  const logo: Box = { x: CANVAS.w - MARGIN - 180, y: 36, w: 180, h: 64 };

  switch (slide.layout) {
    case "title-only":
      return {
        coverStyle: true,
        logo: { x: 80, y: 48, w: 200, h: 64 },
        title: { x: 80, y: 190, w: img ? 620 : 1120, h: 240 },
        subtitle: { x: 80, y: 450, w: img ? 620 : 1120, h: 140 },
        image: img ? { x: 760, y: 80, w: 440, h: 560 } : undefined,
      };
    case "bullets-with-image":
      return {
        coverStyle: false,
        logo,
        title: contentTitle,
        body: { x: MARGIN, y: 190, w: img ? 640 : 1152, h: 480 },
        image: img ? { x: 740, y: 190, w: 476, h: 400 } : undefined,
      };
    case "bullets-full":
      return {
        coverStyle: false,
        logo,
        title: contentTitle,
        body: { x: MARGIN, y: 190, w: 1152, h: 480 },
      };
    case "two-column":
      return {
        coverStyle: false,
        logo,
        title: contentTitle,
        left: img ? { x: MARGIN, y: 190, w: 350, h: 480 } : { x: MARGIN, y: 190, w: 560, h: 480 },
        right: img ? { x: 444, y: 190, w: 350, h: 480 } : { x: 656, y: 190, w: 560, h: 480 },
        image: img ? { x: 830, y: 190, w: 386, h: 400 } : undefined,
      };
    case "image-focus":
      return {
        coverStyle: false,
        logo,
        title: contentTitle,
        image: { x: MARGIN, y: 170, w: 1152, h: 430 },
        caption: { x: MARGIN, y: 616, w: 1152, h: 70 },
      };
    case "summary":
    default:
      return {
        coverStyle: false,
        logo,
        title: contentTitle,
        body: { x: MARGIN, y: 190, w: img ? 700 : 1152, h: 480 },
        image: img ? { x: 800, y: 190, w: 416, h: 400 } : undefined,
      };
  }
}

export const TITLE_FONT = { content: 44, cover: 60, min: 28, coverMin: 40 };

/** Rough width of one character as a fraction of the font size (Calibri-like). */
const CHAR_W = 0.52;
const LINE_H = 1.3;

function lineCount(text: string, fontPx: number, widthPx: number): number {
  if (!text) return 1;
  const perLine = Math.max(1, Math.floor(widthPx / (fontPx * CHAR_W)));
  // Word-wrap approximation
  let lines = 0;
  for (const para of text.split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines += 1;
      continue;
    }
    let cur = 0;
    let n = 1;
    for (const w of words) {
      const len = w.length;
      if (cur === 0) cur = len;
      else if (cur + 1 + len <= perLine) cur += 1 + len;
      else {
        n += 1;
        cur = len;
      }
      if (len > perLine) n += Math.floor(len / perLine);
    }
    lines += n;
  }
  return lines;
}

export interface FitResult {
  fontPx: number;
  overflow: boolean;
}

/** Largest font (<= base, >= min) at which a single block of text fits the box. */
export function fitText(text: string, box: Box, base: number, min: number, maxLines?: number): FitResult {
  for (let fs = base; fs >= min; fs -= 2) {
    const lines = lineCount(text, fs, box.w);
    const fitsHeight = lines * fs * LINE_H <= box.h;
    const fitsLines = maxLines ? lines <= maxLines : true;
    if (fitsHeight && fitsLines) return { fontPx: fs, overflow: false };
  }
  return { fontPx: min, overflow: true };
}

export const LIST_INDENT = 36;

/** Largest font at which a list of items fits the box (bullets or takeaways). */
export function fitList(items: string[], box: Box, base: number, min: number): FitResult {
  for (let fs = base; fs >= min; fs -= 2) {
    const textW = box.w - LIST_INDENT;
    let h = 0;
    for (const it of items) h += lineCount(it, fs, textW) * fs * LINE_H + fs * 0.55;
    if (h <= box.h) return { fontPx: fs, overflow: false };
  }
  return { fontPx: min, overflow: true };
}

export const BODY_FONT = { bullets: 28, columns: 24, summary: 28, caption: 24, subtitle: 28, min: 16 };

/** The list a layout shows as its main text (used when switching layouts). */
export function slideItems(slide: DeckSlide): string[] {
  switch (slide.layout) {
    case "two-column":
      return [...(slide.leftColumn || []), ...(slide.rightColumn || [])];
    case "summary":
      return slide.takeaways?.length ? slide.takeaways : slide.bulletPoints || [];
    case "image-focus":
      return slide.caption ? [slide.caption] : [];
    case "title-only":
      return slide.subtitle ? [slide.subtitle] : [];
    default:
      return slide.bulletPoints || [];
  }
}

export function randomId(): string {
  return `s_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

const VALID_LAYOUTS = new Set(LAYOUT_OPTIONS.map((l) => l.value));

/** Accepts whatever the generator / older drafts produced and returns a clean slide. */
export function normalizeSlide(raw: any, index: number, total: number): DeckSlide {
  let layout: SlideLayout = VALID_LAYOUTS.has(raw?.layout) ? raw.layout : "bullets-with-image";
  if (!VALID_LAYOUTS.has(raw?.layout)) {
    if (index === 0) layout = "title-only";
    else if (index === total - 1 && (raw?.takeaways?.length || 0) > 0) layout = "summary";
  }
  const bullets: string[] = (raw?.bulletPoints || raw?.bullets || []).filter((b: any) => typeof b === "string");
  return {
    ...raw,
    id: raw?.id || `slide-${index}`,
    layout,
    title: raw?.title || "",
    bulletPoints: bullets,
    leftColumn: raw?.leftColumn || [],
    rightColumn: raw?.rightColumn || [],
    takeaways: raw?.takeaways || [],
    speakerNotes: raw?.speakerNotes ?? raw?.narration_text ?? "",
  };
}

export function normalizeSlides(rawSlides: any[] | undefined): DeckSlide[] {
  const list = rawSlides || [];
  return list.map((s, i) => normalizeSlide(s, i, list.length));
}

/**
 * Keeps `bulletPoints` populated for every layout so older viewers that only
 * know "title + bulletPoints + image" still show the slide's text.
 */
export function withLegacyFields(slides: DeckSlide[], logoUrl?: string, theme?: DeckTheme): DeckSlide[] {
  return slides.map((s, i) => {
    // v2 marks slides made with the fixed slide design, so viewers draw them with it.
    const out: DeckSlide = { ...s, slideNumber: i + 1, v2: true };
    if (logoUrl) out.logoUrl = logoUrl;
    if (theme) out.theme = theme;
    if (s.layout !== "bullets-with-image" && s.layout !== "bullets-full") {
      out.bulletPoints = slideItems(s);
    }
    return out;
  });
}

/** Convert a slide to another layout without losing its text. */
export function changeLayout(slide: DeckSlide, layout: SlideLayout): DeckSlide {
  if (slide.layout === layout) return slide;
  const items = slideItems(slide);
  const next: DeckSlide = { ...slide, layout };
  switch (layout) {
    case "two-column": {
      const half = Math.ceil(items.length / 2);
      next.leftColumn = items.slice(0, half);
      next.rightColumn = items.slice(half);
      break;
    }
    case "summary":
      next.takeaways = items;
      break;
    case "image-focus":
      next.caption = slide.caption || items[0] || "";
      break;
    case "title-only":
      next.subtitle = slide.subtitle || items[0] || "";
      break;
    default:
      next.bulletPoints = items;
  }
  if (layout === "bullets-full") next.hideImage = true;
  else if (slide.layout === "bullets-full") next.hideImage = false;
  return next;
}

export function newSlide(layout: SlideLayout): DeckSlide {
  return {
    id: randomId(),
    layout,
    title: "New slide",
    bulletPoints: layout === "bullets-with-image" || layout === "bullets-full" ? ["Point one", "Point two", "Point three"] : [],
    leftColumn: layout === "two-column" ? ["Left point"] : [],
    rightColumn: layout === "two-column" ? ["Right point"] : [],
    takeaways: layout === "summary" ? ["Key takeaway"] : [],
    caption: layout === "image-focus" ? "Caption" : "",
    subtitle: layout === "title-only" ? "Subtitle" : "",
    speakerNotes: "",
    imageSuggestion: "",
    hideImage: layout === "bullets-full",
  };
}
