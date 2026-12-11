import { DeckSlide, normalizeSlides } from "@/lib/slideSpec";
import SlideCanvas, { useElementWidth } from "./SlideCanvas";

function Cell({ slide, index, logoUrl }: { slide: DeckSlide; index: number; logoUrl?: string }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  return (
    <div className="space-y-1">
      <div ref={ref} className="rounded-md overflow-hidden border shadow-sm bg-white">
        <SlideCanvas slide={slide} logoUrl={logoUrl || slide.logoUrl} width={width} />
      </div>
      <p className="text-[11px] text-muted-foreground">Slide {index + 1}</p>
    </div>
  );
}

/** Read-only thumbnail grid of every slide. */
export default function SlideGridPreview({ content }: { content: any }) {
  const slides = normalizeSlides(content?.slides);
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
      {slides.map((s, i) => (
        <Cell key={s.id} slide={s} index={i} logoUrl={content?.logoUrl} />
      ))}
    </div>
  );
}
