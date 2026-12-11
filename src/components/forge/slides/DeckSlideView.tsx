import { useEffect, useState } from "react";
import { DeckSlide } from "@/lib/slideSpec";
import SlideCanvas, { useElementWidth } from "./SlideCanvas";

/** Read-only slide for learners/reviewers, drawn with the same design as the editor. */
export default function DeckSlideView({ slide, isFullscreen }: { slide: DeckSlide; isFullscreen?: boolean }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [vh, setVh] = useState(typeof window !== "undefined" ? window.innerHeight : 800);
  useEffect(() => {
    const on = () => setVh(window.innerHeight);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  const w = isFullscreen ? Math.min(width, Math.floor((vh - 120) * (16 / 9))) : width;
  return (
    <div ref={ref} className="w-full flex justify-center">
      {w > 0 && (
        <div className="rounded-lg overflow-hidden shadow-lg border bg-white">
          <SlideCanvas slide={slide} logoUrl={slide.logoUrl} width={w} />
        </div>
      )}
    </div>
  );
}
