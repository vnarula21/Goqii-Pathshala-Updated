import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { CheckCircle2, Play, RotateCcw, BookOpen, ChevronRight, RefreshCw } from "lucide-react";
import { addMonths, format } from "date-fns";
import { cn } from "@/lib/utils";
import { CourseCover } from "@/components/CourseCover";

interface LearnerCourseCardProps {
  id: string;
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  progress: number;
  isCompleted: boolean;
  score?: number;
  /** Retake interval set by the manager; null/undefined = no refresher. */
  refresherMonths?: number | null;
  completedAt?: string | null;
  onRefresher?: () => void;
}

export function LearnerCourseCard({
  id,
  title,
  description,
  thumbnailUrl,
  progress,
  isCompleted,
  score,
  refresherMonths,
  completedAt,
  onRefresher,
}: LearnerCourseCardProps) {
  const refresherDueAt =
    isCompleted && refresherMonths && completedAt ? addMonths(new Date(completedAt), refresherMonths) : null;
  const refresherDue = !!refresherDueAt && refresherDueAt.getTime() <= Date.now();
  const isInProgress = progress > 0 && !isCompleted;
  const isAvailable = progress === 0 && !isCompleted;

  const getButtonConfig = () => {
    if (isCompleted) {
      return {
        label: "Review",
        icon: RotateCcw,
        variant: "outline" as const,
      };
    }
    if (isInProgress) {
      return {
        label: "Continue",
        icon: Play,
        variant: "default" as const,
      };
    }
    return {
      label: "Start",
      icon: ChevronRight,
      variant: "default" as const,
    };
  };

  const buttonConfig = getButtonConfig();

  return (
    <Card className={cn(
      "group overflow-hidden transition-all duration-200 hover:shadow-md flex flex-col h-full",
      isCompleted && "border-[hsl(var(--success))]/30"
    )}>
      <Link to={`/courses/${id}`} className="flex flex-col h-full">
        <div className="relative aspect-video bg-muted overflow-hidden">
          <CourseCover title={title} src={thumbnailUrl} className="group-hover:scale-105 transition-transform duration-300" />
          {isCompleted && (
            <div className="absolute top-2 right-2 bg-[hsl(var(--success))] text-white rounded-full px-2 py-0.5 text-xs font-medium flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" /> Completed
            </div>
          )}
        </div>

        <div className="p-4 flex flex-col gap-2 flex-1">
          <h3 className="font-semibold leading-snug line-clamp-2 group-hover:text-primary transition-colors">{title}</h3>
          <p className="text-xs text-muted-foreground line-clamp-2">{description || ""}</p>

          <div className="mt-auto pt-2 space-y-2">
            {isInProgress && (
              <div>
                <Progress value={progress} className="h-1.5" />
                <p className="text-xs text-muted-foreground mt-1">{progress}% complete</p>
              </div>
            )}
            {isCompleted && score !== undefined && (
              <p className="text-xs font-semibold text-[hsl(var(--success))]">Score {score}%</p>
            )}

            <div className="flex items-center gap-2">
              <Button variant={buttonConfig.variant} size="sm" className="h-8 px-3 text-xs" onClick={(e) => e.stopPropagation()} asChild>
                <span><buttonConfig.icon className="h-3.5 w-3.5 mr-1" />{buttonConfig.label}</span>
              </Button>

              {/* Refresher: faded until it is due, then highlighted and clickable */}
              {refresherDueAt && (
                <Button
                  variant={refresherDue ? "default" : "outline"}
                  size="sm"
                  className={cn(
                    "h-8 px-2.5 text-xs",
                    refresherDue
                      ? "bg-amber-500 hover:bg-amber-600 text-white animate-pulse"
                      : "opacity-40 blur-[0.6px] cursor-not-allowed"
                  )}
                  aria-disabled={!refresherDue}
                  title={
                    refresherDue
                      ? "Time to retake this course"
                      : `No refresher needed yet - next one opens on ${format(refresherDueAt, "d MMM yyyy")}`
                  }
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (refresherDue) onRefresher?.();
                  }}
                >
                  <RefreshCw className="h-3 w-3 mr-1" />
                  Refresher
                </Button>
              )}
            </div>
          </div>
        </div>
      </Link>
    </Card>
  );
}
