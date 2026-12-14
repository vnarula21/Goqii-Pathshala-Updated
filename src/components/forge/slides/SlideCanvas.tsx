import { useEffect, useLayoutEffect, useRef, useState, CSSProperties } from "react";
import { ImageIcon } from "lucide-react";
import {
  BODY_FONT,
  Box,
  CANVAS,
  DeckSlide,
  THEME,
  TITLE_FONT,
  fitList,
  fitText,
  getBoxes,
  LIST_INDENT,
  resolveTheme,
} from "@/lib/slideSpec";

/** Width of an element, kept up to date with ResizeObserver. */
export function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

const boxStyle = (b: Box): CSSProperties => ({
  position: "absolute",
  left: b.x,
  top: b.y,
  width: b.w,
  height: b.h,
});

interface CanvasTextProps {
  value: string;
  onChange?: (v: string) => void;
  box: Box;
  fontPx: number;
  color: string;
  bold?: boolean;
  align?: "left" | "center";
  placeholder?: string;
  anchor?: "top" | "center" | "bottom";
}

function CanvasText({ value, onChange, box, fontPx, color, bold, align = "left", placeholder, anchor = "top" }: CanvasTextProps) {
  const [editing, setEditing] = useState(false);
  const [local, setLocal] = useState(value);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setLocal(value), [value]);
  useEffect(() => {
    if (editing) ref.current?.focus();
  }, [editing]);

  const font: CSSProperties = {
    fontFamily: THEME.titleFont,
    fontSize: fontPx,
    lineHeight: 1.3,
    fontWeight: bold ? 700 : 400,
    color,
    textAlign: align,
  };
  const commit = () => {
    setEditing(false);
    if (local !== value) onChange?.(local);
  };

  if (editing && onChange) {
    return (
      <textarea
        ref={ref}
        value={local}
        onChange={(e) => setLocal(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setLocal(value);
            setEditing(false);
          }
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            commit();
          }
        }}
        style={{ ...boxStyle(box), ...font, background: "rgba(255,255,255,0.95)", color: THEME.text, border: "2px solid #3b82f6", borderRadius: 6, padding: 6, resize: "none", outline: "none", zIndex: 5 }}
      />
    );
  }
  return (
    <div
      onClick={onChange ? (e) => { e.stopPropagation(); setEditing(true); } : undefined}
      style={{
        ...boxStyle(box),
        ...font,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        justifyContent: anchor === "center" ? "center" : anchor === "bottom" ? "flex-end" : "flex-start",
        cursor: onChange ? "text" : "default",
        whiteSpace: "pre-wrap",
        wordBreak: "break-word",
      }}
      className={onChange ? "hover:outline hover:outline-2 hover:outline-blue-400/60 rounded" : undefined}
    >
      {value || (onChange ? <span style={{ opacity: 0.45, fontStyle: "italic" }}>{placeholder}</span> : null)}
    </div>
  );
}

interface CanvasListProps {
  items: string[];
  onChange?: (v: string[]) => void;
  box: Box;
  fontPx: number;
  color: string;
  numbered?: boolean;
  placeholder?: string;
  accent: string;
}

function CanvasList({ items, onChange, box, fontPx, color, numbered, placeholder, accent }: CanvasListProps) {
  const [editing, setEditing] = useState(false);
  const joined = items.join("\n");
  const [local, setLocal] = useState(joined);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setLocal(joined), [joined]);
  useEffect(() => {
    if (editing) ref.current?.focus();
  }, [editing]);

  const commit = () => {
    setEditing(false);
    if (local !== joined) onChange?.(local.split("\n").map((s) => s.trim()).filter(Boolean));
  };

  if (editing && onChange) {
    return (
      <div style={{ ...boxStyle(box), zIndex: 5 }}>
        <textarea
          ref={ref}
          value={local}
          onChange={(e) => setLocal(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setLocal(joined);
              setEditing(false);
            }
          }}
          style={{ width: "100%", height: "100%", fontFamily: THEME.bodyFont, fontSize: Math.min(fontPx, 26), lineHeight: 1.35, color: THEME.text, background: "rgba(255,255,255,0.97)", border: "2px solid #3b82f6", borderRadius: 6, padding: 8, resize: "none", outline: "none" }}
        />
        <div style={{ position: "absolute", bottom: -30, left: 0, fontSize: 16, color: "#2563eb", fontFamily: "sans-serif" }}>
          One point per line. Click outside to apply.
        </div>
      </div>
    );
  }
  return (
    <div
      onClick={onChange ? (e) => { e.stopPropagation(); setEditing(true); } : undefined}
      style={{ ...boxStyle(box), overflow: "hidden", cursor: onChange ? "text" : "default", fontFamily: THEME.bodyFont, fontSize: fontPx, lineHeight: 1.3, color }}
      className={onChange ? "hover:outline hover:outline-2 hover:outline-blue-400/60 rounded" : undefined}
    >
      {items.length === 0 && onChange && <span style={{ opacity: 0.45, fontStyle: "italic" }}>{placeholder || "Click to add points"}</span>}
      {items.map((it, i) => (
        <div key={i} style={{ display: "flex", gap: 12, marginBottom: fontPx * 0.55 }}>
          {numbered ? (
            <span
              style={{ flex: `0 0 ${fontPx * 1.15}px`, height: fontPx * 1.15, borderRadius: "50%", background: accent, color: "#fff", fontSize: fontPx * 0.65, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", marginTop: fontPx * 0.08 }}
            >
              {i + 1}
            </span>
          ) : (
            <span style={{ flex: `0 0 ${fontPx * 0.4}px`, height: fontPx * 0.4, borderRadius: "50%", background: accent, marginTop: fontPx * 0.5, marginLeft: 4, marginRight: LIST_INDENT - fontPx * 0.4 - 16 }} />
          )}
          <span style={{ flex: 1, wordBreak: "break-word" }}>{it}</span>
        </div>
      ))}
    </div>
  );
}

function ImageBox({ box, url, hint, rounded = 14, onClick, selected }: { box: Box; url?: string; hint?: string; rounded?: number; onClick?: () => void; selected?: boolean }) {
  return (
    <div
      onClick={onClick ? (e) => { e.stopPropagation(); onClick(); } : undefined}
      style={{ ...boxStyle(box), borderRadius: rounded, overflow: "hidden", background: "#e2e8f0", cursor: onClick ? "pointer" : "default", outline: selected ? "3px solid #3b82f6" : undefined }}
    >
      {url ? (
        <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
      ) : (
        <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, color: "#64748b", padding: 24, textAlign: "center", fontFamily: "sans-serif" }}>
          <ImageIcon size={56} />
          <span style={{ fontSize: 22 }}>No image yet</span>
          {hint && <span style={{ fontSize: 16, opacity: 0.8, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{hint}</span>}
        </div>
      )}
    </div>
  );
}

export interface SlideCanvasProps {
  slide: DeckSlide;
  logoUrl?: string;
  /** Displayed width in CSS px. The slide is drawn at 1280 wide and scaled. */
  width: number;
  /** When provided, text blocks become click-to-edit. */
  onChange?: (updates: Partial<DeckSlide>) => void;
  onImageClick?: () => void;
  className?: string;
}

export interface SlideFitInfo {
  overflow: boolean;
}

export function slideOverflow(slide: DeckSlide, hasLogo: boolean): boolean {
  const b = getBoxes(slide, hasLogo);
  const title = fitText(slide.title || "", b.title, slide.layout === "title-only" ? TITLE_FONT.cover : TITLE_FONT.content, slide.layout === "title-only" ? TITLE_FONT.coverMin : TITLE_FONT.min, 2);
  if (title.overflow) return true;
  if (b.body) {
    const items = slide.layout === "summary" ? slide.takeaways || [] : slide.bulletPoints || [];
    return fitList(items, b.body, slide.layout === "summary" ? BODY_FONT.summary : BODY_FONT.bullets, BODY_FONT.min).overflow;
  }
  if (b.left && b.right) {
    return (
      fitList(slide.leftColumn || [], b.left, BODY_FONT.columns, BODY_FONT.min).overflow ||
      fitList(slide.rightColumn || [], b.right, BODY_FONT.columns, BODY_FONT.min).overflow
    );
  }
  return false;
}

export default function SlideCanvas({ slide, logoUrl, width, onChange, onImageClick, className }: SlideCanvasProps) {
  const scale = width > 0 ? width / CANVAS.w : 0;
  const hasLogo = !!logoUrl;
  const b = getBoxes(slide, hasLogo);
  const isCover = b.coverStyle;
  const theme = resolveTheme(slide.theme);

  const titleFit = fitText(
    slide.title || "",
    b.title,
    isCover ? TITLE_FONT.cover : TITLE_FONT.content,
    isCover ? TITLE_FONT.coverMin : TITLE_FONT.min,
    isCover ? 4 : 2,
  );
  const textColor = isCover ? "#ffffff" : THEME.text;

  const set = (u: Partial<DeckSlide>) => onChange?.(u);
  const edit = onChange ? set : undefined;

  const bodyItems = slide.layout === "summary" ? slide.takeaways || [] : slide.bulletPoints || [];
  const bodyFit = b.body ? fitList(bodyItems, b.body, slide.layout === "summary" ? BODY_FONT.summary : BODY_FONT.bullets, BODY_FONT.min) : null;
  const leftFit = b.left ? fitList(slide.leftColumn || [], b.left, BODY_FONT.columns, BODY_FONT.min) : null;
  const rightFit = b.right ? fitList(slide.rightColumn || [], b.right, BODY_FONT.columns, BODY_FONT.min) : null;
  const colFont = Math.min(leftFit?.fontPx ?? BODY_FONT.columns, rightFit?.fontPx ?? BODY_FONT.columns);
  const subtitleFit = b.subtitle ? fitText(slide.subtitle || "", b.subtitle, BODY_FONT.subtitle, 18) : null;
  const captionFit = b.caption ? fitText(slide.caption || "", b.caption, BODY_FONT.caption, 16, 2) : null;

  return (
    <div style={{ width, height: width * (CANVAS.h / CANVAS.w), position: "relative", overflow: "hidden" }} className={className}>
      <div
        style={{
          width: CANVAS.w,
          height: CANVAS.h,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          position: "absolute",
          top: 0,
          left: 0,
          background: isCover ? `linear-gradient(135deg, ${theme.accentDark}, ${theme.accent})` : THEME.background,
          visibility: scale ? "visible" : "hidden",
        }}
      >
        {!isCover && <div style={{ position: "absolute", left: 0, top: 0, width: CANVAS.w, height: 10, background: theme.accent }} />}

        {logoUrl && (
          <div style={{ ...boxStyle(b.logo), display: "flex", alignItems: "center", justifyContent: isCover ? "flex-start" : "flex-end", background: isCover ? "rgba(255,255,255,0.95)" : undefined, borderRadius: isCover ? 10 : 0, padding: isCover ? 8 : 0 }}>
            <img src={logoUrl} alt="Logo" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
          </div>
        )}

        <CanvasText
          value={slide.title}
          onChange={edit ? (v) => set({ title: v }) : undefined}
          box={b.title}
          fontPx={titleFit.fontPx}
          color={textColor}
          bold
          anchor={isCover ? "bottom" : "center"}
          placeholder="Slide title"
        />

        {b.subtitle && (
          <CanvasText
            value={slide.subtitle || ""}
            onChange={edit ? (v) => set({ subtitle: v }) : undefined}
            box={b.subtitle}
            fontPx={subtitleFit?.fontPx ?? BODY_FONT.subtitle}
            color={theme.accentSoft}
            placeholder="Subtitle"
          />
        )}

        {b.body && bodyFit && (
          <CanvasList
            items={bodyItems}
            onChange={edit ? (v) => set(slide.layout === "summary" ? { takeaways: v } : { bulletPoints: v }) : undefined}
            box={b.body}
            fontPx={bodyFit.fontPx}
            color={THEME.text}
            numbered={slide.layout === "summary"}
            accent={theme.accent}
          />
        )}

        {b.left && b.right && (
          <>
            <CanvasList items={slide.leftColumn || []} onChange={edit ? (v) => set({ leftColumn: v }) : undefined} box={b.left} fontPx={colFont} color={THEME.text} placeholder="Left column" accent={theme.accent} />
            <CanvasList items={slide.rightColumn || []} onChange={edit ? (v) => set({ rightColumn: v }) : undefined} box={b.right} fontPx={colFont} color={THEME.text} placeholder="Right column" accent={theme.accent} />
          </>
        )}

        {b.caption && (
          <CanvasText
            value={slide.caption || ""}
            onChange={edit ? (v) => set({ caption: v }) : undefined}
            box={b.caption}
            fontPx={captionFit?.fontPx ?? BODY_FONT.caption}
            color={THEME.muted}
            align="center"
            anchor="center"
            placeholder="Caption"
          />
        )}

        {b.image && (
          <ImageBox box={b.image} url={slide.imageUrl} hint={slide.imageSuggestion} rounded={0} onClick={onImageClick} />
        )}
      </div>
    </div>
  );
}
