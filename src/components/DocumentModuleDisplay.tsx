import { useRef, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Clock, FileText, CheckCircle, Lightbulb } from "lucide-react";
import { ModuleTimer, useModuleTimeTracking } from "./gamification/ModuleTimer";
import { useFullscreen } from "@/hooks/useFullscreen";
import FullscreenButton from "@/components/FullscreenButton";
import { resolveTheme } from "@/lib/slideSpec";

interface DocumentSection {
  title?: string;
  sectionTitle?: string;
  content: string;
  bulletPoints?: string[];
  definitions?: any[];
  recapBox?: string;
  imageUrl?: string;
  imageSuggestion?: string;
}

interface Definition {
  term: string;
  definition: string;
}

interface DocumentModuleDisplayProps {
  module: {
    title: string;
    description?: string;
    logoUrl?: string;
    theme?: any;
    sections?: DocumentSection[];
    definitions?: Definition[];
    learning_objectives?: string[];
    key_points?: string[];
    recap?: string;
    summary?: string;
    content_summary?: { overview?: string; keyTakeaways?: string[] };
  };
  savedModuleId?: string;
  timeLimitMinutes?: number;
  onModuleComplete?: () => void;
}

const paragraphs = (text: string) =>
  (text || "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

/** "Term: meaning" strings (or {term, definition} objects) -> a bold term and its meaning. */
function splitDefinition(d: any): { term: string; meaning: string } {
  if (d && typeof d === "object") return { term: d.term || "", meaning: d.definition || "" };
  const s = String(d || "");
  const m = s.match(/^([^:\u2013\u2014-]{1,60})\s*[:\u2013\u2014-]\s*(.+)$/s);
  return m ? { term: m[1].trim(), meaning: m[2].trim() } : { term: "", meaning: s };
}

export default function DocumentModuleDisplay({ module, savedModuleId, timeLimitMinutes, onModuleComplete }: DocumentModuleDisplayProps) {
  const [scrollProgress, setScrollProgress] = useState(0);
  const { isTimeUp, handleTimeUp, hasTimeLimit } = useModuleTimeTracking(savedModuleId, timeLimitMinutes);
  const containerRef = useRef<HTMLDivElement>(null);
  const { isFullscreen, toggleFullscreen } = useFullscreen(containerRef as React.RefObject<HTMLElement>);

  const sections = module.sections || [];
  const definitions = module.definitions || [];
  const learningObjectives = module.learning_objectives || [];
  const keyPoints = module.key_points || module.content_summary?.keyTakeaways || [];
  const theme = resolveTheme(module.theme);
  const intro = module.description || module.content_summary?.overview;
  const closing = module.recap || module.summary;

  // With pictures: a textbook lesson. Without: a clean PDF-style page.
  const isTextbook = sections.some((s) => !!s.imageUrl);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const max = el.scrollHeight - el.clientHeight;
    const pct = max > 0 ? (el.scrollTop / max) * 100 : 100;
    setScrollProgress(Math.min(100, Math.max(0, pct)));
    if (pct >= 95 && onModuleComplete) onModuleComplete();
  };

  if (sections.length === 0 && definitions.length === 0 && !module.content_summary?.overview) {
    return (
      <div className="text-center py-16">
        <FileText className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
        <h2 className="text-xl font-semibold mb-2">{module.title}</h2>
        <p className="text-muted-foreground">No document content available.</p>
      </div>
    );
  }

  const renderDefs = (defs: any[]) => (
    <ul className="space-y-1.5">
      {defs.map((d, i) => {
        const { term, meaning } = splitDefinition(d);
        return (
          <li key={i} className="text-sm leading-relaxed">
            {term && <span className="font-semibold">{term}: </span>}
            {meaning}
          </li>
        );
      })}
    </ul>
  );

  /* ---------------- Textbook lesson (has pictures) ---------------- */
  const renderTextbook = () => (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-lg overflow-hidden border bg-card shadow-sm">
        <div className="px-6 py-5 flex items-center justify-between gap-4" style={{ background: `linear-gradient(135deg, ${theme.accentDark}, ${theme.accent})`, color: "#fff" }}>
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-widest opacity-80">Lesson</p>
            <h1 className="text-2xl font-bold leading-tight">{module.title}</h1>
          </div>
          {module.logoUrl && (
            <div className="bg-white rounded-md p-1.5 shrink-0">
              <img src={module.logoUrl} alt="" className="h-9 max-w-[110px] object-contain" />
            </div>
          )}
        </div>
        {(intro || learningObjectives.length > 0) && (
          <div className="p-6 grid gap-4 md:grid-cols-2" style={{ background: theme.accentSoft }}>
            {intro && <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{intro}</p>}
            {learningObjectives.length > 0 && (
              <div>
                <p className="text-sm font-semibold flex items-center gap-2 mb-2" style={{ color: theme.accentDark }}>
                  <Lightbulb className="h-4 w-4" /> What you will learn
                </p>
                <ul className="space-y-1">
                  {learningObjectives.map((o, i) => (
                    <li key={i} className="text-sm flex gap-2"><CheckCircle className="h-4 w-4 mt-0.5 shrink-0 text-green-600" />{o}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {definitions.length > 0 && (
        <div className="rounded-lg border bg-card p-5">
          <p className="font-semibold mb-3" style={{ color: theme.accent }}>Key terms</p>
          {renderDefs(definitions)}
        </div>
      )}

      {sections.map((section, index) => {
        const heading = section.sectionTitle || section.title;
        return (
          <section key={index} className="rounded-lg border bg-card shadow-sm overflow-hidden">
            <div className="px-6 pt-5">
              <p className="text-xs uppercase tracking-widest text-muted-foreground">Section {index + 1}</p>
              <h2 className="text-xl font-bold mt-1" style={{ color: theme.accent }}>{heading}</h2>
            </div>
            <div className={`p-6 grid gap-6 ${section.imageUrl ? "md:grid-cols-[1fr_240px]" : ""}`}>
              <div className="space-y-3 text-[15px] leading-7 text-foreground/90">
                {paragraphs(section.content).map((p, i) => <p key={i}>{p}</p>)}
                {section.bulletPoints && section.bulletPoints.length > 0 && (
                  <ul className="list-disc ml-5 space-y-1">{section.bulletPoints.map((b, i) => <li key={i}>{b}</li>)}</ul>
                )}
              </div>
              {section.imageUrl && (
                <img src={section.imageUrl} alt={heading || ""} className="w-full h-44 md:h-48 object-cover rounded-md self-start" />
              )}
            </div>
            {((section.definitions?.length || 0) > 0 || section.recapBox) && (
              <div className="px-6 pb-6 grid gap-4 md:grid-cols-2">
                {section.definitions && section.definitions.length > 0 && (
                  <div className="rounded-md p-4" style={{ background: theme.accentSoft }}>
                    <p className="text-sm font-semibold mb-2" style={{ color: theme.accentDark }}>Key terms</p>
                    {renderDefs(section.definitions)}
                  </div>
                )}
                {section.recapBox && (
                  <div className="rounded-md border border-green-200 bg-green-50 dark:bg-green-950/20 dark:border-green-800 p-4">
                    <p className="text-sm font-semibold flex items-center gap-2 text-green-800 dark:text-green-300 mb-1"><CheckCircle className="h-4 w-4" /> Remember</p>
                    <p className="text-sm text-green-800/90 dark:text-green-300">{section.recapBox}</p>
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );

  /* ---------------- PDF-style page (no pictures) ---------------- */
  const renderPdfPage = () => (
    <div
      className="mx-auto max-w-[794px] bg-white text-neutral-900 shadow-md border border-neutral-200 px-8 py-10 sm:px-14 sm:py-14"
      style={{ fontFamily: 'Arial, "Helvetica Neue", Helvetica, sans-serif' }}
    >
      <header className="pb-4 mb-6 flex items-start justify-between gap-4" style={{ borderBottom: `2px solid ${theme.accent}` }}>
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold leading-tight" style={{ color: theme.accentDark }}>{module.title}</h1>
          {intro && <p className="mt-2 text-sm text-neutral-600 leading-relaxed whitespace-pre-wrap">{intro}</p>}
        </div>
        {module.logoUrl && <img src={module.logoUrl} alt="" className="h-10 max-w-[120px] object-contain shrink-0" />}
      </header>

      {learningObjectives.length > 0 && (
        <div className="mb-6">
          <h2 className="text-sm font-bold uppercase tracking-wide mb-2" style={{ color: theme.accent }}>Learning objectives</h2>
          <ul className="list-disc ml-5 text-sm space-y-1">{learningObjectives.map((o, i) => <li key={i}>{o}</li>)}</ul>
        </div>
      )}

      {definitions.length > 0 && (
        <div className="mb-6">
          <h2 className="text-sm font-bold uppercase tracking-wide mb-2" style={{ color: theme.accent }}>Key terms</h2>
          {renderDefs(definitions)}
        </div>
      )}

      {sections.map((section, index) => {
        const heading = section.sectionTitle || section.title;
        return (
          <section key={index} className="mb-7">
            <h2 className="text-lg font-bold mb-2" style={{ color: theme.accentDark }}>
              {index + 1}. {heading}
            </h2>
            <div className="space-y-3 text-[14.5px] leading-7 text-justify">
              {paragraphs(section.content).map((p, i) => <p key={i}>{p}</p>)}
              {section.bulletPoints && section.bulletPoints.length > 0 && (
                <ul className="list-disc ml-6 text-left space-y-1">{section.bulletPoints.map((b, i) => <li key={i}>{b}</li>)}</ul>
              )}
            </div>
            {section.definitions && section.definitions.length > 0 && (
              <div className="mt-3 pl-4 border-l-2 border-neutral-300">
                <p className="text-xs font-bold uppercase tracking-wide text-neutral-500 mb-1">Key terms</p>
                {renderDefs(section.definitions)}
              </div>
            )}
            {section.recapBox && (
              <div className="mt-3 p-3 text-sm bg-neutral-100" style={{ borderLeft: `4px solid ${theme.accent}` }}>
                <span className="font-bold">Key takeaway: </span>{section.recapBox}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );

  const tail = (keyPoints.length > 0 || closing) && (
    <div className={`${isTextbook ? "mx-auto max-w-4xl mt-6" : "mx-auto max-w-[794px] mt-6"} space-y-4`}>
      {keyPoints.length > 0 && (
        <div className="rounded-lg border bg-amber-50 dark:bg-amber-950/20 border-amber-200 p-5">
          <p className="font-semibold text-amber-800 dark:text-amber-200 mb-2">Key takeaways</p>
          <ul className="space-y-1.5">{keyPoints.map((p, i) => <li key={i} className="text-sm text-amber-900 dark:text-amber-100">→ {p}</li>)}</ul>
        </div>
      )}
      {closing && (
        <div className="rounded-lg border bg-card p-5">
          <p className="font-semibold mb-1" style={{ color: theme.accent }}>Summary</p>
          <p className="text-sm text-muted-foreground whitespace-pre-wrap">{closing}</p>
        </div>
      )}
    </div>
  );

  return (
    <div ref={containerRef} className={`w-full ${isFullscreen ? "bg-muted/40 p-4 flex flex-col h-screen overflow-hidden" : ""}`}>
      {hasTimeLimit && timeLimitMinutes && !isFullscreen && (
        <div className="mb-4">
          <ModuleTimer timeLimitMinutes={timeLimitMinutes} onTimeUp={handleTimeUp} showPauseButton={true} />
        </div>
      )}

      {isTimeUp && (
        <Card className="fixed inset-0 z-50 flex items-center justify-center bg-background/95">
          <div className="text-center p-8">
            <Clock className="w-20 h-20 mx-auto text-destructive mb-6" />
            <h2 className="text-3xl font-bold mb-4">Time's Up!</h2>
            <p className="text-lg text-muted-foreground mb-6">The time limit for this module has expired.</p>
          </div>
        </Card>
      )}

      <div className="max-w-4xl mx-auto w-full flex items-center gap-3 pb-2">
        <Progress value={scrollProgress} className="h-1 flex-1" />
        {hasTimeLimit && timeLimitMinutes && (
          <Badge variant="outline" className="gap-1 text-xs"><Clock className="h-3 w-3" />{timeLimitMinutes} min</Badge>
        )}
        <FullscreenButton isFullscreen={isFullscreen} onToggle={toggleFullscreen} size="icon" />
      </div>

      <div className={`overflow-y-auto rounded-lg px-2 py-6 sm:px-6 ${isTextbook ? "bg-muted/30" : "bg-neutral-200/70 dark:bg-neutral-800/60"} ${isFullscreen ? "flex-1" : "max-h-[75vh]"}`} onScroll={handleScroll}>
        {isTextbook ? renderTextbook() : renderPdfPage()}
        {tail}
      </div>
    </div>
  );
}
