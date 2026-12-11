import { useEffect, useState } from "react";
import { DeckSlide } from "@/lib/slideSpec";
import SlideCanvas, { useElementWidth } from "./SlideCanvas";

/**
 * Read-only slide for learners/reviewers, drawn with the same design as the editor.
 *
 * The slide is positioned absolutely inside a 16:9 box, so its own size can never
 * feed back into the width we measure (that feedback made the slide grow forever).
 */
export default function DeckSlideView({ slide, isFullscreen }: { slide: DeckSlide; isFullscreen?: boolean }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [vh, setVh] = useState(typeof window !== "undefined" ? window.innerHeight : 800);
  useEffect(() => {
    const on = () => setVh(window.innerHeight);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  const maxW = isFullscreen ? Math.floor((vh - 120) * (16 / 9)) : undefined;

  return (
    <div ref={ref} style={{ width: "100%", maxWidth: maxW, margin: "0 auto", minWidth: 0 }}>
      <div
        className="rounded-lg overflow-hidden shadow-lg ring-1 ring-border bg-white"
        style={{ position: "relative", width: "100%", aspectRatio: "16 / 9" }}
      >
        <div style={{ position: "absolute", inset: 0 }}>
          {width > 0 && <SlideCanvas slide={slide} logoUrl={slide.logoUrl} width={width} />}
        </div>
      </div>
    </div>
  );
}
