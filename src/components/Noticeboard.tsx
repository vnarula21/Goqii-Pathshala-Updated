import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Globe, Lock, Play, Send, Check, BookOpen } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CourseCover } from "@/components/CourseCover";

interface BoardCourse {
  id: string;
  title: string;
  description: string | null;
  thumbnail_url: string | null;
  visibility: string;
  is_assigned: boolean;
  request_status: string | null;
  module_count: number;
  created_at: string;
}

export function useNoticeboard() {
  return useQuery({
    queryKey: ["noticeboard"],
    queryFn: async (): Promise<BoardCourse[]> => {
      const { data, error } = await (supabase as any).rpc("get_noticeboard_courses");
      if (error) throw error;
      return (data || []) as BoardCourse[];
    },
  });
}

/** Asks the learner's HR (the managers of their organisation) for access to a course. */
export function useRequestAccess() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return async (courseId: string) => {
    if (!user) return;
    const { data: orgs } = await supabase.from("user_organizations").select("organization_id").eq("user_id", user.id).limit(1);
    const { error } = await (supabase as any).from("course_access_requests").insert({
      course_id: courseId,
      user_id: user.id,
      organization_id: orgs?.[0]?.organization_id ?? null,
    });
    if (error) {
      if (error.code === "23505") return toast.info("You have already asked for this course.");
      return toast.error(error.message || "Could not send your request");
    }
    toast.success("Request sent to HR. You will be notified when the course is assigned.");
    qc.invalidateQueries({ queryKey: ["noticeboard"] });
  };
}

export function AccessAction({ course, size = "default" }: { course: BoardCourse; size?: "default" | "sm" }) {
  const request = useRequestAccess();
  if (course.is_assigned) {
    return (
      <Button asChild size={size}>
        <Link to={`/courses/${course.id}`}><Play className="h-4 w-4 mr-1.5" />Open course</Link>
      </Button>
    );
  }
  if (course.request_status === "pending") {
    return (
      <Button size={size} variant="secondary" disabled>
        <Check className="h-4 w-4 mr-1.5" />Request sent
      </Button>
    );
  }
  return (
    <Button size={size} variant="outline" onClick={() => request(course.id)}>
      <Send className="h-4 w-4 mr-1.5" />{course.request_status === "rejected" ? "Request again" : "Request access"}
    </Button>
  );
}

/** Moving "what's new" board of courses the learner's organisation may see. */
export function Noticeboard() {
  const { data: courses = [] } = useNoticeboard();
  const [index, setIndex] = useState(0);
  const SLIDE_MS = 5000;
  const slides = courses.slice(0, 8);

  // Auto-advance. Depending on `index` restarts the countdown after any manual click too.
  useEffect(() => {
    if (slides.length < 2) return;
    const t = window.setTimeout(() => setIndex((i) => (i + 1) % slides.length), SLIDE_MS);
    return () => window.clearTimeout(t);
  }, [index, slides.length]);

  useEffect(() => {
    if (index >= slides.length) setIndex(0);
  }, [slides.length, index]);

  if (slides.length === 0) return null;
  const go = (d: number) => setIndex((i) => (i + d + slides.length) % slides.length);

  return (
    <section
      className="relative rounded-2xl overflow-hidden border bg-card shadow-sm"
      aria-roledescription="carousel"
      aria-label="What's new"
    >
      <div className="flex transition-transform duration-700 ease-out" style={{ transform: `translateX(-${index * 100}%)` }}>
        {slides.map((c) => (
          <article key={c.id} className="min-w-full grid md:grid-cols-[1.1fr_1fr]" aria-hidden={slides[index]?.id !== c.id}>
            <div className="p-6 sm:p-10 pb-16 sm:pb-16 flex flex-col justify-center gap-3 order-2 md:order-1">
              <div className="flex items-center gap-2">
                <Badge className="bg-primary/10 text-primary hover:bg-primary/10 border-0">What's new</Badge>
                <Badge variant="outline" className="gap-1 text-xs">
                  {c.visibility === "public" ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                  {c.visibility === "public" ? "Open to all" : "Your organisation"}
                </Badge>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold leading-tight line-clamp-2">{c.title}</h2>
              <p className="text-muted-foreground line-clamp-3">{c.description || "A new course is available in the knowledge base."}</p>
              <div className="flex items-center gap-3 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1"><BookOpen className="h-4 w-4" />{c.module_count} module{c.module_count === 1 ? "" : "s"}</span>
              </div>
              <div className="pt-2"><AccessAction course={c} /></div>
            </div>
            <div className="relative h-48 sm:h-56 md:h-[300px] order-1 md:order-2 bg-muted overflow-hidden">
              <CourseCover title={c.title} src={c.thumbnail_url} />
            </div>
          </article>
        ))}
      </div>

      {slides.length > 1 && (
        <div key={index} className="absolute bottom-0 left-0 h-1 bg-primary/70 noticeboard-progress" style={{ animationDuration: `${SLIDE_MS}ms` }} />
      )}

      {slides.length > 1 && (
        <div className="absolute bottom-4 left-6 sm:left-10 flex items-center gap-3">
          <button onClick={() => go(-1)} aria-label="Previous" className="h-8 w-8 rounded-full bg-card shadow-sm border flex items-center justify-center hover:bg-muted">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button onClick={() => go(1)} aria-label="Next" className="h-8 w-8 rounded-full bg-card shadow-sm border flex items-center justify-center hover:bg-muted">
            <ChevronRight className="h-4 w-4" />
          </button>
          <div className="flex gap-1.5 ml-1">
            {slides.map((s, i) => (
              <button key={s.id} onClick={() => setIndex(i)} aria-label={`Slide ${i + 1}`} className={`h-2 rounded-full transition-all ${i === index ? "w-6 bg-primary" : "w-2 bg-foreground/25"}`} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/** Grid of courses the learner can see but is not assigned to yet. */
export function ExploreCourses() {
  const { data: courses = [] } = useNoticeboard();
  const more = courses.filter((c) => !c.is_assigned);
  if (more.length === 0) return null;
  return (
    <section>
      <h2 className="text-xl font-bold mb-1">Explore more courses</h2>
      <p className="text-sm text-muted-foreground mb-4">Not assigned to you yet. Ask HR for access to any of them.</p>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {more.map((c) => (
          <div key={c.id} className="rounded-xl border bg-card overflow-hidden flex flex-col hover:shadow-md transition-shadow">
            <div className="relative aspect-video bg-muted overflow-hidden"><CourseCover title={c.title} src={c.thumbnail_url} /></div>
            <div className="p-4 flex flex-col gap-2 flex-1">
              <h3 className="font-semibold leading-snug line-clamp-2">{c.title}</h3>
              <p className="text-xs text-muted-foreground line-clamp-2 flex-1">{c.description || ""}</p>
              <AccessAction course={c} size="sm" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
