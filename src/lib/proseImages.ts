import { DeckTheme } from "./slideSpec";

export interface ProseImageSlot {
  key: string; // "hero" or "sec:<index>"
  prompt: string;
  context: string;
}

type ProseType = "Article" | "Document";

const sectionTitle = (s: any) => s?.heading ?? s?.sectionTitle ?? s?.title ?? "";

/**
 * Cleans up a generated Article/Document: decides which parts get a picture (the hero for an
 * article, and each section the writer described a picture for), attaches the logo and colours.
 */
export function prepareProse(
  type: ProseType,
  content: any,
  opts: { logoUrl?: string; theme?: DeckTheme; wantImages: boolean },
): any {
  const sections = (content?.sections || []).map((s: any) => {
    const hasPrompt = !!s.imageSuggestion?.trim();
    return { ...s, hideImage: !opts.wantImages || !hasPrompt };
  });
  const next: any = { ...content, sections };
  if (type === "Article") {
    next.hideHeroImage = !opts.wantImages;
    if (opts.wantImages && !next.heroImageSuggestion?.trim()) {
      next.heroImageSuggestion = `Editorial illustration for an article titled "${next.title || ""}"`;
    }
  }
  if (opts.logoUrl) next.logoUrl = opts.logoUrl;
  if (opts.theme) next.theme = opts.theme;
  return next;
}

/** Every picture slot that has no picture yet. */
export function missingProseImages(type: ProseType, content: any): ProseImageSlot[] {
  const slots: ProseImageSlot[] = [];
  if (type === "Article" && !content?.hideHeroImage && !content?.heroImageUrl && content?.heroImageSuggestion?.trim()) {
    slots.push({ key: "hero", prompt: content.heroImageSuggestion.trim(), context: content.title || "Article" });
  }
  (content?.sections || []).forEach((s: any, i: number) => {
    if (!s.hideImage && !s.imageUrl && s.imageSuggestion?.trim()) {
      slots.push({ key: `sec:${i}`, prompt: s.imageSuggestion.trim(), context: sectionTitle(s) });
    }
  });
  return slots;
}

/** Returns a copy of the content with a picture set in one slot. */
export function applyProseImage(content: any, key: string, url: string): any {
  if (key === "hero") return { ...content, heroImageUrl: url };
  const idx = Number(key.split(":")[1]);
  const sections = [...(content.sections || [])];
  if (sections[idx]) sections[idx] = { ...sections[idx], imageUrl: url };
  return { ...content, sections };
}
