import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { Sparkles, ArrowRight, AlertCircle, RefreshCw, Check, XCircle, ImageIcon } from "lucide-react";
import { UseModuleForge, FormattedOutput } from "@/hooks/useModuleForge";
import { toast } from "sonner";
import ArticlePreview from "./ArticlePreview";
import DocumentPreview from "./DocumentPreview";
import VideoPreview from "./VideoPreview";
import SlideGridPreview from "./slides/SlideGridPreview";
import { normalizeSlides, withLegacyFields, slideHasImage, autoTheme, type DeckTheme } from "@/lib/slideSpec";
import { imagePromptFor, useSlideImages } from "@/hooks/useSlideImages";
import { prepareProse, missingProseImages, applyProseImage } from "@/lib/proseImages";

interface Step3Props {
  forge: UseModuleForge;
}

/** Cleans up the generator's slides: one image slot per slide, an image description for each, logo attached. */
function prepareDeck(output: FormattedOutput, logoUrl?: string, wantImages = true, theme?: DeckTheme): FormattedOutput {
  const slides = normalizeSlides(output.content?.slides).map((s) => {
    // Every slide gets exactly one picture, so the text-only layout becomes bullets + image.
    let slide = s.layout === "bullets-full" && wantImages ? { ...s, layout: "bullets-with-image" as const, hideImage: false } : s;
    if (!wantImages) slide = { ...slide, hideImage: true };
    else if (!slide.imageSuggestion?.trim()) slide = { ...slide, imageSuggestion: imagePromptFor(slide) };
    return slide;
  });
  return {
    ...output,
    content: { ...output.content, slides: withLegacyFields(slides, logoUrl, theme), ...(logoUrl ? { logoUrl } : {}), ...(theme ? { theme } : {}) },
  };
}

export default function Step3ContentDraft({ forge }: Step3Props) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedOutput, setGeneratedOutput] = useState<FormattedOutput | null>(forge.module.formattedOutput);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const cancelledRef = useRef(false);
  const outputRef = useRef<FormattedOutput | null>(forge.module.formattedOutput);
  const images = useSlideImages();

  const inputs = forge.module.forgeInputs;
  const selectedFormat = inputs?.format || "PPT";
  const wantImages = inputs?.imagesRequired !== false;

  const setOutput = (o: FormattedOutput) => {
    outputRef.current = o;
    setGeneratedOutput(o);
    forge.saveFormattedOutput(o);
  };

  /** Fills any slide that has an image slot but no picture. Pictures that already exist are kept. */
  const fillImages = async () => {
    const current = outputRef.current;
    if (current && (current.type === "Article" || current.type === "Document")) {
      const slots = missingProseImages(current.type, current.content);
      const { failed } = await images.generateForSlots(slots, (key, url) => {
        const latest = outputRef.current;
        if (!latest) return;
        setOutput({ ...latest, content: applyProseImage(latest.content, key, url) });
      });
      if (failed > 0) toast.warning(`${failed} image${failed > 1 ? "s" : ""} could not be created. You can retry them, or generate them one by one in the next step.`);
      else if (slots.length > 0) toast.success("Images created. Review them in the next step.");
      return;
    }
    if (!current || current.type !== "PPT") return;
    const slides = normalizeSlides(current.content?.slides);
    const { failed } = await images.generateMissing(slides, (slideId, url) => {
      const latest = outputRef.current;
      if (!latest) return;
      const updated = normalizeSlides(latest.content?.slides).map((s) => (s.id === slideId ? { ...s, imageUrl: url } : s));
      setOutput({ ...latest, content: { ...latest.content, slides: withLegacyFields(updated, latest.content?.logoUrl, latest.content?.theme) } });
    });
    if (failed > 0) {
      toast.warning(`${failed} image${failed > 1 ? "s" : ""} could not be created. You can retry them, or generate them one by one in the next step.`);
    } else if (slides.some((s) => slideHasImage(s) && !s.imageUrl)) {
      toast.success("Images created. Review them in the next step.");
    }
  };

  const handleGenerate = async () => {
    if (!inputs) {
      toast.error("Module inputs not found");
      return;
    }
    if (
      (generatedOutput?.type === "PPT" || generatedOutput?.type === "Article" || generatedOutput?.type === "Document") &&
      !window.confirm("This creates the content and all images again and replaces what you have now. Continue?")
    ) {
      return;
    }

    setIsGenerating(true);
    setGenerationError(null);
    setGeneratedOutput(null);
    outputRef.current = null;
    cancelledRef.current = false;

    try {
      let finalOutput = await forge.generateFinalModule(
        selectedFormat,
        inputs.formatPreferences,
        forge.module.approvedPrompt || undefined,
      );
      if (cancelledRef.current) return;
      const theme = inputs.brandTheme || autoTheme(inputs.topic || "");
      if (selectedFormat === "PPT") finalOutput = prepareDeck(finalOutput, inputs.logoUrl, wantImages, theme);
      if (selectedFormat === "Article" || selectedFormat === "Document") {
        finalOutput = { ...finalOutput, content: prepareProse(selectedFormat, finalOutput.content, { logoUrl: inputs.logoUrl, theme, wantImages }) };
      }

      setOutput(finalOutput);
      setIsGenerating(false);

      if ((selectedFormat === "PPT" || selectedFormat === "Article" || selectedFormat === "Document") && wantImages) {
        await fillImages();
      } else {
        toast.success("Content generated! Review and edit it in the next step.");
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Failed to generate module";
      setGenerationError(errorMessage);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCancel = () => {
    cancelledRef.current = true;
    setIsGenerating(false);
    toast.info("Generation cancelled.");
  };

  const handleContinue = () => {
    if (generatedOutput) forge.setCurrentStep(4);
  };

  const missingImages =
    generatedOutput?.type === "PPT"
      ? normalizeSlides(generatedOutput.content?.slides).filter((s) => slideHasImage(s) && !s.imageUrl).length
      : generatedOutput?.type === "Article" || generatedOutput?.type === "Document"
        ? missingProseImages(generatedOutput.type, generatedOutput.content).length
        : 0;

  const renderPreview = () => {
    if (!generatedOutput) return null;
    switch (generatedOutput.type) {
      case "PPT":
        return <SlideGridPreview content={generatedOutput.content} />;
      case "Article":
        return <ArticlePreview content={generatedOutput.content} />;
      case "Document":
        return <DocumentPreview content={generatedOutput.content} />;
      case "Video":
        return <VideoPreview content={generatedOutput.content} />;
      default:
        return null;
    }
  };

  const renderGeneratingUI = () => (
    <Card className="border-primary/20 bg-primary/5">
      <CardContent className="p-8">
        <div className="flex flex-col items-center text-center space-y-5">
          <Sparkles className="h-12 w-12 text-primary animate-pulse" />
          <div className="space-y-1">
            <p className="text-lg font-semibold">Writing your {selectedFormat === "PPT" ? "slides" : "module"}...</p>
            <p className="text-sm text-muted-foreground">
              {(selectedFormat === "PPT" || selectedFormat === "Article" || selectedFormat === "Document") && wantImages ? "Pictures are created right after the text." : "This usually takes under a minute."}
            </p>
          </div>
          <div className="w-full max-w-xs">
            <Progress value={undefined} className="h-2 animate-pulse" />
          </div>
          <Button variant="ghost" size="sm" onClick={handleCancel} className="gap-1 text-muted-foreground">
            <XCircle className="h-4 w-4" /> Cancel
          </Button>
        </div>
      </CardContent>
    </Card>
  );

  const renderImageProgress = () => {
    const { total, done, failed } = images.progress;
    const finished = done + failed;
    return (
      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ImageIcon className="h-5 w-5 text-primary animate-pulse" />
              <p className="font-medium">
                Creating images: {finished} of {total}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={images.cancel} className="gap-1 text-muted-foreground">
              <XCircle className="h-4 w-4" /> Stop
            </Button>
          </div>
          <Progress value={total ? (finished / total) * 100 : 0} className="h-2" />
          <p className="text-xs text-muted-foreground">
            Each picture appears in the preview below as soon as it is ready. You can regenerate any single one in the next step.
          </p>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-1">Generate Module</h2>
        <p className="text-sm text-muted-foreground">
          AI will create your {selectedFormat} content{selectedFormat === "PPT" && wantImages ? " with one image per slide" : (selectedFormat === "Article" || selectedFormat === "Document") && wantImages ? " with pictures" : ""}.
          {inputs?.includeQuiz && " • Quiz will be generated in the next step"}
          {inputs?.includeAssignments && " • Assignments will be generated in the next step"}
        </p>
      </div>

      {!isGenerating && !generatedOutput && (
        <Card className="bg-primary/5 border-primary/20">
          <CardContent className="p-6">
            <div className="text-center space-y-3">
              <Sparkles className="h-10 w-10 text-primary mx-auto" />
              <div>
                <p className="font-semibold text-lg">Ready to Generate</p>
                <p className="text-sm text-muted-foreground">
                  Format: {selectedFormat}
                  {selectedFormat === "PPT" && ` • ${inputs?.formatPreferences?.numberOfSlides || 10} slides`}
                  {selectedFormat === "Article" && ` • ${inputs?.formatPreferences?.readingLength || "Medium"} length`}
                </p>
              </div>
              <Button onClick={handleGenerate} size="lg" className="gap-2">
                <Sparkles className="h-4 w-4" />Generate Module
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {isGenerating && renderGeneratingUI()}
      {images.isRunning && renderImageProgress()}

      {generationError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="flex items-center justify-between">
            <span>{generationError}</span>
            <Button variant="outline" size="sm" onClick={handleGenerate}>
              <RefreshCw className="h-4 w-4 mr-1" /> Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {generatedOutput && !isGenerating && (
        <>
          {missingImages > 0 && !images.isRunning && (
            <Alert>
              <ImageIcon className="h-4 w-4" />
              <AlertDescription className="flex items-center justify-between gap-3">
                <span>
                  {missingImages} image{missingImages > 1 ? "s are" : " is"} still missing.
                  {images.lastError ? ` Last error: ${images.lastError}` : ""}
                </span>
                <Button variant="outline" size="sm" onClick={fillImages}>
                  <RefreshCw className="h-4 w-4 mr-1" /> Create missing images
                </Button>
              </AlertDescription>
            </Alert>
          )}

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Check className="h-5 w-5 text-green-500" />
                Preview: {generatedOutput.type}
              </CardTitle>
            </CardHeader>
            <CardContent>{renderPreview()}</CardContent>
          </Card>

          <div className="flex justify-between">
            <Button variant="outline" onClick={handleGenerate} disabled={isGenerating || images.isRunning}>
              <RefreshCw className="mr-2 h-4 w-4" /> Regenerate everything
            </Button>
            <Button onClick={handleContinue} size="lg" disabled={images.isRunning}>
              Continue to Edit & Review
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
