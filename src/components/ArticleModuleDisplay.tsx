import { useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Clock, BookOpen } from "lucide-react";
import { ModuleTimer, useModuleTimeTracking } from "./gamification/ModuleTimer";
import { useFullscreen } from "@/hooks/useFullscreen";
import FullscreenButton from "@/components/FullscreenButton";
import { resolveTheme } from "@/lib/slideSpec";

interface ArticleSection {
  title?: string;
  heading?: string;
  subheading?: string;
  content: string;
  imageUrl?: string;
  imageSuggestion?: string;
  callout?: { type: string; content: string };
}

interface ArticleModuleDisplayProps {
  module: {
    title: string;
    description?: string;
    heroImageUrl?: string;
    heroImageSuggestion?: string;
    sections?: ArticleSection[];
    introduction?: string;
    conclusion?: string;
    logoUrl?: string;
    theme?: any;
    summary?: string;
    readingTimeMinutes?: number;
  };
  savedModuleId?: string;
  timeLimitMinutes?: number;
  onModuleComplete?: () => void;
}

const SERIF = 'Georgia, "Iowan Old Style", "Times New Roman", serif';

/** Paragraphs: blank lines split paragraphs, so long text reads like a letter, not a wall. */
function Paragraphs({ text, className = "" }: { text: string; className?: string }) {
  return (
    <>
      {text
        .split(/\n{2,}|\r\n\r\n/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <p key={i} className={className}>
            {p}
          </p>
        ))}
    </>
  );
}

export default function ArticleModuleDisplay({ module, savedModuleId, timeLimitMinutes, onModuleComplete }: ArticleModuleDisplayProps) {
  const [scrollProgress, setScrollProgress] = useState(0);
  const { isTimeUp, handleTimeUp, hasTimeLimit } = useModuleTimeTracking(savedModuleId, timeLimitMinutes);
  const containerRef = useRef<HTMLDivElement>(null);
  const { isFullscreen, toggleFullscreen } = useFullscreen(containerRef as React.RefObject<HTMLElement>);

  const sections = module.sections || [];
  const theme = resolveTheme(module.theme);
  const intro = module.introduction || module.description;
  const closing = module.conclusion || module.summary;

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const max = el.scrollHeight - el.clientHeight;
    const pct = max > 0 ? (el.scrollTop / max) * 100 : 100;
    setScrollProgress(Math.min(100, Math.max(0, pct)));
    if (pct >= 95 && onModuleComplete) onModuleComplete();
  };

  const renderCallout = (callout: { type: string; content: string }) => (
    <div className="mt-4 border-l-4 pl-4 py-2 text-sm italic text-muted-foreground" style={{ borderColor: theme.accent }}>
      <span className="not-italic font-semibold capitalize" style={{ color: theme.accent }}>{callout.type}: </span>
      {callout.content}
    </div>
  );

  if (sections.length === 0) {
    return (
      <div className="text-center py-16">
        <BookOpen className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
        <h2 className="text-xl font-semibold mb-2">{module.title}</h2>
        <p className="text-muted-foreground">No article content available.</p>
      </div>
    );
  }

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

      {/* Slim reading bar */}
      <div className="max-w-3xl mx-auto w-full flex items-center gap-3 pb-2">
        <Progress value={scrollProgress} className="h-1 flex-1" />
        {module.readingTimeMinutes && <Badge variant="secondary" className="text-xs">~{module.readingTimeMinutes} min read</Badge>}
        {hasTimeLimit && timeLimitMinutes && (
          <Badge variant="outline" className="gap-1 text-xs"><Clock className="h-3 w-3" />{timeLimitMinutes} min</Badge>
        )}
        <FullscreenButton isFullscreen={isFullscreen} onToggle={toggleFullscreen} size="icon" />
      </div>

      {/* The letter */}
      <div className={`overflow-y-auto ${isFullscreen ? "flex-1" : "max-h-[75vh]"} rounded-lg bg-muted/40 px-2 py-6 sm:px-6`} onScroll={handleScroll}>
        <article className="mx-auto max-w-[680px] bg-card text-card-foreground shadow-sm border rounded-sm px-6 py-8 sm:px-12 sm:py-12" style={{ fontFamily: SERIF }}>
          {/* Masthead */}
          <header className="text-center">
            {module.logoUrl && <img src={module.logoUrl} alt="" className="h-9 mx-auto mb-4 object-contain" />}
            <div className="h-1 w-16 mx-auto mb-4 rounded" style={{ background: theme.accent }} />
            <p className="text-[11px] uppercase tracking-[0.25em] text-muted-foreground mb-3">Article</p>
            <h1 className="text-3xl sm:text-4xl font-bold leading-tight" style={{ color: theme.accentDark }}>{module.title}</h1>
            <div className="mt-6 border-t border-b py-2 text-xs text-muted-foreground tracking-wide flex justify-center gap-4">
              <span>{sections.length} parts</span>
              {module.readingTimeMinutes ? <span>{module.readingTimeMinutes} min read</span> : null}
            </div>
          </header>

          {module.heroImageUrl && (
            <figure className="mt-8">
              <img src={module.heroImageUrl} alt={module.title} className="block mx-auto w-auto h-auto max-w-full max-h-80 rounded-sm" />
            </figure>
          )}

          {intro && (
            <div className="mt-8 space-y-4 text-lg leading-8 text-foreground/90">
              <Paragraphs text={intro} className="first:first-letter:text-5xl first:first-letter:font-bold first:first-letter:float-left first:first-letter:mr-2 first:first-letter:leading-none" />
            </div>
          )}

          {sections.map((section, index) => {
            const heading = section.heading || section.title;
            const imageRight = index % 2 === 0;
            return (
              <section key={index} className="mt-10 pt-8 border-t">
                {heading && (
                  <h2 className="text-xl sm:text-2xl font-bold leading-snug" style={{ color: theme.accent }}>
                    {heading}
                  </h2>
                )}
                {section.subheading && <p className="mt-1 text-sm italic text-muted-foreground">{section.subheading}</p>}

                <div className="mt-4 overflow-hidden text-[17px] leading-8 text-foreground/90 space-y-4">
                  {section.imageUrl && (
                    <img
                      src={section.imageUrl}
                      alt={heading || ""}
                      className={`w-full sm:w-52 h-auto rounded-sm mb-3 ${imageRight ? "sm:float-right sm:ml-6" : "sm:float-left sm:mr-6"}`}
                    />
                  )}
                  <Paragraphs text={section.content} />
                </div>
                {section.callout && renderCallout(section.callout)}
              </section>
            );
          })}

          {closing && (
            <footer className="mt-12 rounded-sm p-6" style={{ background: theme.accentSoft, borderTop: `3px solid ${theme.accent}` }}>
              <p className="text-[11px] uppercase tracking-[0.25em] mb-2" style={{ color: theme.accentDark }}>In short</p>
              <div className="space-y-3 leading-7 text-foreground/90">
                <Paragraphs text={closing} />
              </div>
            </footer>
          )}
        </article>
      </div>
    </div>
  );
}
