import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";
import { toast } from "sonner";

export interface TeamMember {
  id: string;
  full_name: string | null;
  email: string;
  role: "sme" | "sme_expert";
  is_active: boolean;
  module_count: number;
  created_at: string;
}

/** For managers: whether their organisation may create its own content, and the module designers / SME experts it created. */
export function useTeam() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: canCreateContent = false, isLoading: entLoading } = useQuery({
    queryKey: ["my-org-can-create-content", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("my_org_can_create_content");
      if (error) throw error;
      return !!data;
    },
  });

  const { data: team = [], isLoading: teamLoading } = useQuery({
    queryKey: ["team-members", user?.id],
    enabled: !!user && canCreateContent,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("get_team_members");
      if (error) throw error;
      return ((data || []) as any[]).map((r) => ({ ...r, module_count: Number(r.module_count) })) as TeamMember[];
    },
  });

  const toggleTeamActive = useMutation({
    mutationFn: async ({ userId, isActive }: { userId: string; isActive: boolean }) => {
      const { error } = await (supabase as any).rpc("set_team_member_active", { p_user: userId, p_active: isActive });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["team-members"] });
      toast.success("Team member updated");
    },
    onError: (e: any) => toast.error("Could not update: " + e.message),
  });

  return { canCreateContent, entLoading, team, teamLoading, toggleTeamActive };
}
