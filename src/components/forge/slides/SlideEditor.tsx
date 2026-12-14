import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  DeckSlide,
  LAYOUT_OPTIONS,
  SlideLayout,
  changeLayout,
  newSlide,
  normalizeSlides,
  randomId,
  slideHasImage,
  withLegacyFields,
  THEME_PRESETS,
} from "@/lib/slideSpec";
import SlideCanvas, { slideOverflow, useElementWidth } from "./SlideCanvas";
import EditableImage from "../EditableImage";

interface SlideEditorProps {
  content: any;
  onContentChange: (content: any) => void;
  logoUrl?: string;
}

export default function SlideEditor({ content, onContentChange, logoUrl }: SlideEditorProps) {
  const slides = useMemo(() => normalizeSlides(content?.slides), [content?.slides]);
  const effectiveLogo = content?.logoUrl || logoUrl;
  const [selected, setSelected] = useState(0);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [newLayoutChoice, setNewLayoutChoice] = useState<SlideLayout>("bullets-with-image");
  const [stageRef, stageWidth] = useElementWidth<HTMLDivElement>();

  const idx = Math.min(selected, Math.max(slides.length - 1, 0));
  const slide = slides[idx];

  const commit = (next: DeckSlide[]) => {
    onContentChange({ ...content, ...(effectiveLogo ? { logoUrl: effectiveLogo } : {}), slides: withLegacyFields(next, effectiveLogo, content?.theme) });
  };

  const updateSlide = (updates: Partial<DeckSlide>) => {
    const next = slides.map((s, i) => (i === idx ? { ...s, ...updates } : s));
    commit(next);
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= slides.length || from === to) return;
    const next = [...slides];
    const [m] = next.splice(from, 1);
    next.splice(to, 0, m);
    commit(next);
    setSelected(to);
  };

  const duplicate = () => {
    const copy: DeckSlide = { ...slide, id: randomId(), title: slide.title };
    const next = [...slides];
    next.splice(idx + 1, 0, copy);
    commit(next);
    setSelected(idx + 1);
  };

  const remove = () => {
    if (slides.length <= 1) {
      toast.error("A presentation needs at least one slide");
      return;
    }
    const next = slides.filter((_, i) => i !== idx);
    commit(next);
    setSelected(Math.max(0, idx - 1));
  };

  const addAfter = () => {
    const next = [...slides];
    next.splice(idx + 1, 0, newSlide(newLayoutChoice));
    commit(next);
    setSelected(idx + 1);
  };

  if (!content || typeof content === "string" || slides.length === 0) {
    return <div className="text-center py-8 text-muted-foreground">No slides yet</div>;
  }

  const hasImageSlot = slideHasImage(slide);
  const layoutHasImage = LAYOUT_OPTIONS.find((l) => l.value === slide.layout)?.hasImage;
  const overflow = slideOverflow(slide, !!effectiveLogo);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Label className="shrink-0">Presentation title</Label>
        <Input
          value={content.title || ""}
          onChange={(e) => onContentChange({ ...content, title: e.target.value })}
          placeholder="Untitled presentation"
        />
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <Label className="shrink-0 text-xs text-muted-foreground">Colour theme</Label>
        {THEME_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            title={p.label}
            onClick={() =>
              onContentChange({
                ...content,
                theme: p.theme,
                slides: withLegacyFields(slides, effectiveLogo, p.theme),
              })
            }
            className={`h-6 w-6 rounded-full border-2 ${content?.theme?.accent === p.theme.accent ? "border-foreground" : "border-transparent"}`}
            style={{ background: p.theme.accent }}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[190px_1fr] gap-4">
        {/* Filmstrip */}
        <div className="lg:max-h-[640px] overflow-y-auto space-y-2 pr-1 border rounded-lg p-2 bg-muted/30">
          {slides.map((s, i) => (
            <FilmstripItem
              key={s.id}
              slide={s}
              index={i}
              selected={i === idx}
              logoUrl={effectiveLogo}
              isDropTarget={dragOver === i && dragFrom !== null && dragFrom !== i}
              onSelect={() => setSelected(i)}
              onDragStart={() => setDragFrom(i)}
              onDragOver={() => setDragOver(i)}
              onDrop={() => {
                if (dragFrom !== null) move(dragFrom, i);
                setDragFrom(null);
                setDragOver(null);
              }}
              onDragEnd={() => {
                setDragFrom(null);
                setDragOver(null);
              }}
            />
          ))}
        </div>

        {/* Main editing area */}
        <div className="space-y-4 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={slide.layout} onValueChange={(v) => updateSlide(changeLayout(slide, v as SlideLayout))}>
              <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
              <SelectContent>
                {LAYOUT_OPTIONS.map((l) => (
                  <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="icon" title="Move up" disabled={idx === 0} onClick={() => move(idx, idx - 1)}>
              <ArrowUp className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" title="Move down" disabled={idx === slides.length - 1} onClick={() => move(idx, idx + 1)}>
              <ArrowDown className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={duplicate}>
              <Copy className="h-4 w-4 mr-1" /> Duplicate
            </Button>
            <Button variant="outline" size="sm" className="text-destructive" onClick={remove}>
              <Trash2 className="h-4 w-4 mr-1" /> Delete
            </Button>
            <div className="flex items-center gap-2 ml-auto">
              <Select value={newLayoutChoice} onValueChange={(v) => setNewLayoutChoice(v as SlideLayout)}>
                <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LAYOUT_OPTIONS.map((l) => (
                    <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button size="sm" onClick={addAfter}>
                <Plus className="h-4 w-4 mr-1" /> Add slide after
              </Button>
            </div>
          </div>

          <div ref={stageRef} className="w-full rounded-lg border shadow-sm overflow-hidden bg-white">
            <SlideCanvas slide={slide} logoUrl={effectiveLogo} width={stageWidth} onChange={updateSlide} />
          </div>
          <p className="text-xs text-muted-foreground">
            Slide {idx + 1} of {slides.length}. Click any text on the slide to edit it. In a list, put one point per line.
          </p>
          {overflow && (
            <div className="flex items-center gap-2 text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded px-3 py-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              There is too much text for this slide. Shorten it, split it across two slides, or pick a roomier layout.
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm">Speaker notes (also the narration script)</Label>
              <Textarea
                value={slide.speakerNotes || ""}
                onChange={(e) => updateSlide({ speakerNotes: e.target.value })}
                rows={6}
                placeholder="What the presenter says on this slide..."
              />
              <p className="text-xs text-muted-foreground">{(slide.speakerNotes || "").split(/\s+/).filter(Boolean).length} words</p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-sm">Image</Label>
                {layoutHasImage && slide.layout !== "image-focus" && (
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Switch
                      checked={hasImageSlot}
                      onCheckedChange={(v) => updateSlide({ hideImage: !v })}
                    />
                    Show image
                  </label>
                )}
              </div>
              {hasImageSlot ? (
                <>
                  <EditableImage
                    key={slide.id}
                    imageUrl={slide.imageUrl}
                    onImageChange={(url) => updateSlide({ imageUrl: url || undefined })}
                    alt={slide.title}
                    aspectRatio="video"
                    imageSuggestion={slide.imageSuggestion}
                    promptValue={slide.imageSuggestion}
                    contextLabel={slide.title}
                  />
                  <Textarea
                    value={slide.imageSuggestion || ""}
                    onChange={(e) => updateSlide({ imageSuggestion: e.target.value })}
                    rows={2}
                    className="text-xs"
                    placeholder="Image description. A new image is only created when you click Re-generate."
                  />
                </>
              ) : (
                <p className="text-xs text-muted-foreground border rounded p-3">
                  This layout has no image. Choose a layout with an image, or switch "Show image" on.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface FilmstripItemProps {
  slide: DeckSlide;
  index: number;
  selected: boolean;
  logoUrl?: string;
  isDropTarget: boolean;
  onSelect: () => void;
  onDragStart: () => void;
  onDragOver: () => void;
  onDrop: () => void;
  onDragEnd: () => void;
}

function FilmstripItem({ slide, index, selected, logoUrl, isDropTarget, onSelect, onDragStart, onDragOver, onDrop, onDragEnd }: FilmstripItemProps) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragOver={(e) => {
        e.preventDefault();
        onDragOver();
      }}
      onDrop={(e) => {
        e.preventDefault();
        onDrop();
      }}
      onDragEnd={onDragEnd}
      onClick={onSelect}
      className={`cursor-pointer rounded-md border-2 p-1 bg-background transition-colors ${
        selected ? "border-primary" : isDropTarget ? "border-primary/60 border-dashed" : "border-transparent hover:border-muted-foreground/30"
      }`}
    >
      <div className="flex items-center gap-1.5">
        <span className="text-[11px] text-muted-foreground w-4 text-right">{index + 1}</span>
        <div ref={ref} className="flex-1 rounded overflow-hidden border pointer-events-none">
          <SlideCanvas slide={slide} logoUrl={logoUrl} width={width} />
        </div>
      </div>
    </div>
  );
}
