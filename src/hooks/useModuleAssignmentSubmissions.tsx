import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

export type ModuleAssignmentStatus = "not_submitted" | "submitted" | "graded" | "needs_revision";

export interface SubmittedFile {
  name: string;
  url: string;
}

export interface ModuleAssignmentSubmission {
  id: string;
  module_assignment_id: string;
  module_id: string;
  course_id: string;
  user_id: string;
  status: ModuleAssignmentStatus;
  submitted_files: SubmittedFile[];
  response_text: string | null;
  score: number | null;
  max_score: number;
  manager_comments: string | null;
  submitted_at: string | null;
  graded_at: string | null;
}

/** All of the current learner's module-assignment submissions (optionally filtered). */
export function useMyModuleAssignmentSubmissions(opts?: { moduleId?: string; courseId?: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ["my-module-assignment-submissions", opts?.moduleId ?? null, opts?.courseId ?? null],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return [] as ModuleAssignmentSubmission[];

      let q = supabase
        .from("module_assignment_submissions" as any)
        .select("*")
        .eq("user_id", userData.user.id);

      if (opts?.moduleId) q = q.eq("module_id", opts.moduleId);
      if (opts?.courseId) q = q.eq("course_id", opts.courseId);

      const { data, error } = await q;
      if (error) throw error;
      return (data || []).map((s: any) => ({
        ...s,
        submitted_files: (s.submitted_files || []) as SubmittedFile[],
      })) as ModuleAssignmentSubmission[];
    },
  });

  return { submissions: data ?? [], isLoading };
}

/** Pending module-assignment items across all the learner's assigned courses. */
export function usePendingModuleAssignments() {
  const { data, isLoading } = useQuery({
    queryKey: ["pending-module-assignments"],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return [];

      const { data: courseAssignments } = await supabase
        .from("course_assignments")
        .select("course_id")
        .eq("user_id", userData.user.id);

      const courseIds = (courseAssignments || []).map((ca) => ca.course_id);
      if (courseIds.length === 0) return [];

      const { data: courseModules } = await supabase
        .from("course_modules")
        .select("course_id, module_id, course:courses(id,title), module:modules(id,title)")
        .in("course_id", courseIds);

      const moduleIds = Array.from(new Set((courseModules || []).map((cm: any) => cm.module_id)));
      if (moduleIds.length === 0) return [];

      const { data: assignments } = await supabase
        .from("module_assignments" as any)
        .select("id, module_id, title, goal, instructions, expected_output")
        .in("module_id", moduleIds);

      const { data: subs } = await supabase
        .from("module_assignment_submissions" as any)
        .select("module_assignment_id, course_id, status, score, max_score, manager_comments, submitted_files")
        .eq("user_id", userData.user.id);

      // Build a row per (assignment, course) pairing — same module can be in many courses
      const items: any[] = [];
      for (const cm of courseModules || []) {
        const cmAny = cm as any;
        const moduleAssignments = (assignments || []).filter((a: any) => a.module_id === cmAny.module_id);
        for (const a of moduleAssignments) {
          const sub: any = (subs || []).find(
            (s: any) => s.module_assignment_id === (a as any).id && s.course_id === cmAny.course_id
          );
          items.push({
            id: `${(a as any).id}:${cmAny.course_id}`,
            kind: "module_assignment" as const,
            moduleAssignmentId: (a as any).id,
            moduleId: cmAny.module_id,
            courseId: cmAny.course_id,
            courseName: cmAny.course?.title || "Course",
            moduleName: cmAny.module?.title || "Module",
            title: (a as any).title || "Assignment",
            description: (a as any).goal || (a as any).instructions || null,
            status: ((sub?.status as ModuleAssignmentStatus) || "not_submitted") as ModuleAssignmentStatus,
            score: sub?.score ?? null,
            maxScore: sub?.max_score ?? 100,
            managerComments: sub?.manager_comments ?? null,
            submittedFiles: (Array.isArray(sub?.submitted_files) ? sub.submitted_files : []) as SubmittedFile[],
          });
        }
      }
      return items;
    },
  });

  return { pendingModuleAssignments: data ?? [], isLoading };
}

/** Submit / resubmit a module assignment. */
export function useSubmitModuleAssignment() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      moduleAssignmentId,
      moduleId,
      courseId,
      responseText,
      files,
    }: {
      moduleAssignmentId: string;
      moduleId: string;
      courseId: string;
      responseText?: string;
      files?: SubmittedFile[];
    }) => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error("Not authenticated");

      const { data: existing } = await supabase
        .from("module_assignment_submissions" as any)
        .select("id")
        .eq("module_assignment_id", moduleAssignmentId)
        .eq("course_id", courseId)
        .eq("user_id", userData.user.id)
        .maybeSingle();

      if ((existing as any)?.id) {
        const { error } = await supabase
          .from("module_assignment_submissions" as any)
          .update({
            response_text: responseText ?? null,
            submitted_files: JSON.parse(JSON.stringify(files || [])),
            status: "submitted" as const,
            submitted_at: new Date().toISOString(),
          })
          .eq("id", (existing as any).id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("module_assignment_submissions" as any)
          .insert([{
            module_assignment_id: moduleAssignmentId,
            module_id: moduleId,
            course_id: courseId,
            user_id: userData.user.id,
            response_text: responseText ?? null,
            submitted_files: JSON.parse(JSON.stringify(files || [])),
            status: "submitted" as const,
            submitted_at: new Date().toISOString(),
          }]);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-module-assignment-submissions"] });
      queryClient.invalidateQueries({ queryKey: ["pending-module-assignments"] });
      toast({ title: "Assignment submitted" });
    },
    onError: (e: any) => {
      toast({ title: "Failed to submit", description: e.message, variant: "destructive" });
    },
  });
}

/** For managers/admins: module-assignment submissions from learners of their organisation (RLS scopes it). */
export function useAllModuleSubmissions() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: submissions, isLoading } = useQuery({
    queryKey: ["all-module-submissions"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("module_assignment_submissions" as any)
        .select("*")
        .in("status", ["submitted", "graded", "needs_revision"])
        .order("submitted_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      const rows = (data || []) as any[];
      if (rows.length === 0) return [];
      const uniq = (k: string) => [...new Set(rows.map((r) => r[k]))] as string[];
      const [{ data: profs }, { data: courses }, { data: assigns }] = await Promise.all([
        supabase.from("profiles").select("id, full_name, email").in("id", uniq("user_id")),
        supabase.from("courses").select("id, title").in("id", uniq("course_id")),
        supabase.from("module_assignments" as any).select("id, title, module_name, description:goal").in("id", uniq("module_assignment_id")),
      ]);
      const pm = new Map((profs || []).map((p: any) => [p.id, p]));
      const cm = new Map((courses || []).map((c: any) => [c.id, c]));
      const am = new Map(((assigns || []) as any[]).map((a) => [a.id, a]));
      // Shaped like a course-assessment submission so the same review screen can be used.
      return rows.map((s) => {
        const a: any = am.get(s.module_assignment_id);
        return {
          ...s,
          kind: "module" as const,
          assessment_id: s.module_assignment_id,
          submitted_files: (Array.isArray(s.submitted_files) ? s.submitted_files : []) as SubmittedFile[],
          max_score: s.max_score ?? 100,
          user: pm.get(s.user_id),
          course: cm.get(s.course_id),
          assessment: { id: s.module_assignment_id, title: a ? `${a.module_name ? a.module_name + " — " : ""}${a.title}` : "Module assignment", description: a?.description, max_score: s.max_score ?? 100 },
        };
      });
    },
  });

  const pendingSubmissions = (submissions || []).filter((s: any) => s.status === "submitted");

  const gradeSubmission = useMutation({
    mutationFn: async ({ submissionId, score, comments, status = "graded" }: {
      submissionId: string; score: number; comments?: string; status?: "graded" | "needs_revision";
    }) => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not authenticated");
      const row: any = (submissions || []).find((s: any) => s.id === submissionId);
      const { error } = await supabase
        .from("module_assignment_submissions" as any)
        .update({ score, manager_comments: comments ?? null, status, graded_at: new Date().toISOString(), graded_by: u.user.id })
        .eq("id", submissionId);
      if (error) throw error;
      if (row) {
        const title = row.assessment?.title || "Assignment";
        await supabase.from("notifications").insert({
          user_id: row.user_id,
          type: "assignment_graded",
          title: status === "needs_revision" ? "Assignment Needs Revision" : "Assignment Graded",
          message: status === "needs_revision"
            ? `Your assignment "${title}" needs revision. Please review the feedback and resubmit.`
            : `Your assignment "${title}" has been graded. Score: ${score}/${row.max_score}`,
          metadata: { submission_id: submissionId, course_id: row.course_id, module_id: row.module_id, score, max_score: row.max_score, status, kind: "module" },
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-module-submissions"] });
      toast({ title: "Submission graded successfully" });
    },
    onError: (e: any) => toast({ title: "Failed to grade", description: e.message, variant: "destructive" }),
  });

  return { submissions: submissions || [], pendingSubmissions, isLoading, gradeSubmission };
}
