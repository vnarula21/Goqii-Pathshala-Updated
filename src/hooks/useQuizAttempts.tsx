import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface AttemptStatus {
  module_id: string;
  attempts: number;
  attempt_limit: number;
  passed: boolean;
  blocked: boolean;
  extension_used: boolean;
  request_pending: boolean;
}

/** The signed-in learner's attempt counts for every module of a course (3 per module, one extra set of 3 from a manager). */
export function useMyAttemptStatus(courseId?: string) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["attempt-status", courseId],
    enabled: !!courseId,
    queryFn: async (): Promise<AttemptStatus[]> => {
      const { data, error } = await (supabase as any).rpc("get_my_attempt_status", { p_course_id: courseId });
      if (error) throw error;
      return (data || []) as AttemptStatus[];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["attempt-status", courseId] });
  const blockedModules = (query.data || []).filter((s) => s.blocked);
  return { ...query, statuses: query.data || [], blockedModules, courseBlocked: blockedModules.length > 0, refresh };
}

export async function recordQuizAttempt(courseId: string, moduleId: string, score: number) {
  const { data, error } = await (supabase as any).rpc("record_quiz_attempt", { p_course_id: courseId, p_module_id: moduleId, p_score: Math.round(score) });
  if (error) throw error;
  return data as { attempts: number; attempt_limit: number; passed: boolean; blocked: boolean };
}

export async function requestExtraChance(courseId: string, moduleId: string) {
  const { error } = await (supabase as any).rpc("request_extra_chance", { p_course_id: courseId, p_module_id: moduleId });
  if (error) throw error;
}
