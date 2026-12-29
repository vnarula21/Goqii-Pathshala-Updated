import { consumeAiCredit } from "@/lib/aiCredit";
import { useCallback, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { DeckSlide, slideHasImage } from "@/lib/slideSpec";

/** Text prompt for a slide's picture: the AI's image description, else derived from the slide text. */
export function imagePromptFor(slide: DeckSlide): string {
  if (slide.imageSuggestion?.trim()) return slide.imageSuggestion.trim();
  const points = (slide.bulletPoints?.length ? slide.bulletPoints : slide.takeaways?.length ? slide.takeaways : [...(slide.leftColumn || []), ...(slide.rightColumn || [])]).slice(0, 3);
  return [slide.title, slide.subtitle, ...points].filter(Boolean).join(". ");
}

/** Calls the edge function once. Throws an Error with the real server message. */
export async function generateSlideImage(prompt: string, context?: string): Promise<string> {
  await consumeAiCredit("image");
  const { data, error } = await supabase.functions.invoke("generate-single-image", { body: { prompt, context } });
  if (error) {
    let msg = error.message;
    try {
      const body = await (error as any).context?.json?.();
      if (body?.error) msg = body.error;
    } catch {
      /* body not JSON */
    }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  if (!data?.imageUrl) throw new Error("No image URL returned");
  return data.imageUrl as string;
}

export interface ImageRunProgress {
  total: number;
  done: number;
  failed: number;
}

/**
 * Fills in a picture for every slide that has an image slot but no picture yet.
 * Existing pictures are never touched, so re-running only fills the gaps.
 */
export function useSlideImages() {
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<ImageRunProgress>({ total: 0, done: 0, failed: 0 });
  const [lastError, setLastError] = useState<string | null>(null);
  const cancelRef = useRef(false);

  const cancel = useCallback(() => {
    cancelRef.current = true;
  }, []);

  const generateMissing = useCallback(
    async (
      slides: DeckSlide[],
      onImage: (slideId: string, url: string) => void,
      concurrency = 3,
    ): Promise<{ failed: number }> => {
      const todo = slides.filter((s) => slideHasImage(s) && !s.imageUrl);
      cancelRef.current = false;
      setLastError(null);
      setProgress({ total: todo.length, done: 0, failed: 0 });
      if (todo.length === 0) return { failed: 0 };

      setIsRunning(true);
      let next = 0;
      let done = 0;
      let failed = 0;

      const worker = async () => {
        while (!cancelRef.current) {
          const i = next++;
          if (i >= todo.length) return;
          const slide = todo[i];
          let url: string | null = null;
          for (let attempt = 0; attempt < 2 && !url && !cancelRef.current; attempt++) {
            try {
              url = await generateSlideImage(imagePromptFor(slide), slide.title);
            } catch (e) {
              setLastError(e instanceof Error ? e.message : String(e));
              if (attempt === 0) await new Promise((r) => setTimeout(r, 1500));
            }
          }
          if (url) {
            onImage(slide.id, url);
            done++;
          } else {
            failed++;
          }
          setProgress({ total: todo.length, done, failed });
        }
      };

      try {
        await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, worker));
      } finally {
        setIsRunning(false);
      }
      return { failed };
    },
    [],
  );

  /** Same as generateMissing, for any list of {key, prompt, context} (used by Article and Document). */
  const generateForSlots = useCallback(
    async (
      slots: { key: string; prompt: string; context?: string }[],
      onImage: (key: string, url: string) => void,
      concurrency = 3,
    ): Promise<{ failed: number }> => {
      cancelRef.current = false;
      setLastError(null);
      setProgress({ total: slots.length, done: 0, failed: 0 });
      if (slots.length === 0) return { failed: 0 };
      setIsRunning(true);
      let next = 0;
      let done = 0;
      let failed = 0;
      const worker = async () => {
        while (!cancelRef.current) {
          const i = next++;
          if (i >= slots.length) return;
          const slot = slots[i];
          let url: string | null = null;
          for (let attempt = 0; attempt < 2 && !url && !cancelRef.current; attempt++) {
            try {
              url = await generateSlideImage(slot.prompt, slot.context);
            } catch (e) {
              setLastError(e instanceof Error ? e.message : String(e));
              if (attempt === 0) await new Promise((r) => setTimeout(r, 1500));
            }
          }
          if (url) {
            onImage(slot.key, url);
            done++;
          } else {
            failed++;
          }
          setProgress({ total: slots.length, done, failed });
        }
      };
      try {
        await Promise.all(Array.from({ length: Math.min(concurrency, slots.length) }, worker));
      } finally {
        setIsRunning(false);
      }
      return { failed };
    },
    [],
  );

  return { generateMissing, generateForSlots, cancel, isRunning, progress, lastError };
}
