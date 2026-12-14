import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Presentation, Video, Loader2, Mic, CheckCircle, AlertCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { normalizeSlides, withLegacyFields } from "@/lib/slideSpec";
import { buildPptx, browserPrepareImage, browserCoverBackground } from "@/lib/buildPptx";

interface Props {
  module: any;
  isOwner: boolean;
}

/** The slide deck of a Create-with-AI presentation, wherever it is stored on the module. */
function getDeck(slides: any): any | null {
  if (!slides || typeof slides !== "object" || Array.isArray(slides)) return null;
  if (Array.isArray(slides.slides) && slides.slides.length > 0) return slides;
  if (Array.isArray(slides.deck?.slides) && slides.deck.slides.length > 0) return slides.deck;
  return null;
}

/**
 * Lets the owner switch a Create-with-AI presentation between click-through
 * slides and a narrated video, and (re)build the video after reviewing notes.
 * Uploaded PPTs are not shown here (they already become videos automatically).
 */
export default function PresentationFormatPanel({ module, isOwner }: Props) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { role } = useUserRole();
  const slidesMeta = module?.slides;
  const deck = useMemo(() => getDeck(slidesMeta), [slidesMeta]);
  const isForgePresentation =
    !!deck && !!module?.forge_status && (module.module_type === "ppt" || module.module_type === "presentation");
  const canEdit = isOwner || role === "sme_expert";

  const [dialogOpen, setDialogOpen] = useState(false);
  const [notes, setNotes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [busyMsg, setBusyMsg] = useState("");

  const { data: job } = useQuery({
    queryKey: ["format-panel-job", module?.id],
    enabled: isForgePresentation && canEdit,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("video_generation_jobs")
        .select("status,progress,current_step,error_message,created_at")
        .eq("module_id", module.id)
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      return (data && data[0]) || null;
    },
    refetchInterval: (q) => (q.state.data?.status === "processing" ? 5000 : false),
  });

  if (!isForgePresentation || !canEdit) return null;

  const mode: "slides" | "video" = slidesMeta?.viewMode === "slides" || !slidesMeta?.fileUrl ? "slides" : "video";
  const processing = job?.status === "processing";
  const videoReady = job?.status === "completed" && !!slidesMeta?.fileUrl;
  const failed = job?.status === "failed";

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["module", module.id] });
    queryClient.invalidateQueries({ queryKey: ["format-panel-job", module.id] });
    queryClient.invalidateQueries({ queryKey: ["slideshow-job", module.id] });
    queryClient.invalidateQueries({ queryKey: ["slideshow-assets", module.id] });
  };

  const setViewMode = async (next: "slides" | "video") => {
    setBusy(true);
    try {
      const { error } = await supabase
        .from("modules")
        .update({ slides: { ...slidesMeta, viewMode: next } })
        .eq("id", module.id);
      if (error) throw error;
      toast.success(next === "video" ? "Learners now see the narrated video." : "Learners now see the slides.");
      refresh();
    } catch (e: any) {
      toast.error(e?.message || "Could not switch the format");
    } finally {
      setBusy(false);
    }
  };

  const openDialog = () => {
    setNotes(normalizeSlides(deck.slides).map((s) => s.speakerNotes || ""));
    setDialogOpen(true);
  };

  const startBuild = async () => {
    if (!user) return;
    setBusy(true);
    try {
      const original = normalizeSlides(deck.slides);
      const changed = original.some((s, i) => (s.speakerNotes || "") !== (notes[i] || ""));
      const updatedSlides = withLegacyFields(
        original.map((s, i) => ({ ...s, speakerNotes: notes[i] || "" })),
        deck.logoUrl,
        deck.theme,
      );
      const content = { ...deck, slides: updatedSlides };

      // The video is built from a .pptx. Reuse the saved one unless it is missing or the notes changed.
      let pptxUrl: string | undefined = slidesMeta?.pptxUrl || slidesMeta?.fileUrl;
      if (!pptxUrl || changed) {
        setBusyMsg("Building the PowerPoint file...");
        const { data: blob, skippedImages } = await buildPptx(content, {
          prepareImage: browserPrepareImage,
          coverBackground: browserCoverBackground,
          outputType: "blob",
        });
        if (skippedImages > 0) toast.warning(`${skippedImages} picture(s) could not be added to the file.`);
        const path = `${user.id}/forge-pptx/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pptx`;
        const { error: upErr } = await supabase.storage.from("module-files").upload(path, blob as Blob, {
          contentType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        });
        if (upErr) throw upErr;
        pptxUrl = supabase.storage.from("module-files").getPublicUrl(path).data.publicUrl;
      }

      const speakerNotes = updatedSlides
        .map((s, i) => ({ slideNumber: i + 1, text: (s.speakerNotes || "").trim() }))
        .filter((n) => n.text.length > 0);

      setBusyMsg("Saving...");
      const payload = {
        ...content,
        pptxUrl,
        type: "ppt",
        fileUrl: pptxUrl,
        fileName: slidesMeta?.fileName || "presentation.pptx",
        slideCount: updatedSlides.length,
        hasNarration: speakerNotes.length > 0,
        speakerNotes,
        narrationLanguage: "en",
        // Learners keep seeing the slides while the video builds; switch over once it is ready.
        viewMode: "slides",
      };
      delete (payload as any).deck;
      const { error: upd } = await supabase.from("modules").update({ module_type: "ppt", slides: payload }).eq("id", module.id);
      if (upd) throw upd;

      setBusyMsg("Starting the video build...");
      const { error: fnErr } = await supabase.functions.invoke("convert-ppt-to-video", { body: { moduleId: module.id } });
      if (fnErr) throw fnErr;

      toast.success("The narration video is being built. Learners keep seeing the slides until you switch.");
      setDialogOpen(false);
      refresh();
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || "Could not start the video build");
      refresh();
    } finally {
      setBusy(false);
      setBusyMsg("");
    }
  };

  const wordCount = (t: string) => t.split(/\s+/).filter(Boolean).length;

  return (
    <>
      <Card className="mb-6">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 font-medium text-sm">
              {mode === "video" ? <Video className="h-4 w-4 text-primary" /> : <Presentation className="h-4 w-4 text-primary" />}
              Learners currently see: {mode === "video" ? "Narrated video" : "Slides"}
            </div>
            <div className="flex flex-wrap gap-2 ml-auto">
              {mode === "video" ? (
                <Button size="sm" variant="outline" disabled={busy} onClick={() => setViewMode("slides")}>
                  <Presentation className="h-4 w-4 mr-1" /> Switch to slides
                </Button>
              ) : videoReady ? (
                <Button size="sm" disabled={busy || processing} onClick={() => setViewMode("video")}>
                  <Video className="h-4 w-4 mr-1" /> Switch to narrated video
                </Button>
              ) : null}
              <Button size="sm" variant="outline" disabled={busy || processing} onClick={openDialog}>
                {videoReady || failed ? <RefreshCw className="h-4 w-4 mr-1" /> : <Mic className="h-4 w-4 mr-1" />}
                {videoReady || failed ? "Rebuild narration video" : "Make narration video"}
              </Button>
            </div>
          </div>

          {processing && (
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Building the video{job?.current_step ? `: ${job.current_step}` : "..."}
              </div>
              <Progress value={job?.progress ?? 5} className="h-1.5" />
              <p className="text-xs text-muted-foreground">Learners keep seeing the slides meanwhile. This page updates by itself.</p>
            </div>
          )}
          {!processing && videoReady && mode === "slides" && (
            <p className="text-xs text-green-600 flex items-center gap-1">
              <CheckCircle className="h-3.5 w-3.5" /> The narration video is ready. Switch learners over when you are happy with it.
            </p>
          )}
          {failed && (
            <p className="text-xs text-destructive flex items-center gap-1">
              <AlertCircle className="h-3.5 w-3.5" /> The last video build failed{job?.error_message ? `: ${job.error_message}` : "."} Learners are unaffected.
            </p>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={(o) => !busy && setDialogOpen(o)}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Narration script</DialogTitle>
            <DialogDescription>
              The video reads these notes aloud, one slide at a time. Edit anything you want. Slides with no notes are narrated from their slide text.
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto space-y-4 pr-1">
            {normalizeSlides(deck.slides).map((s, i) => (
              <div key={s.id + i} className="space-y-1">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">
                    Slide {i + 1}: {s.title}
                  </p>
                  <span className="text-xs text-muted-foreground">{wordCount(notes[i] || "")} words</span>
                </div>
                <Textarea
                  rows={3}
                  value={notes[i] || ""}
                  onChange={(e) => setNotes((prev) => prev.map((n, idx) => (idx === i ? e.target.value : n)))}
                  placeholder="Narration for this slide (leave empty to narrate the slide text)"
                />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button disabled={busy} onClick={startBuild}>
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {busyMsg || "Working..."}
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4 mr-2" /> Build narration video
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
