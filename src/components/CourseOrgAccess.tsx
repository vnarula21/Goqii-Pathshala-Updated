import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

/** Admin only: which organisations may see a private course on their noticeboard. */
export function CourseOrgAccess({ courseId }: { courseId: string }) {
  const qc = useQueryClient();
  const { data: orgs = [] } = useQuery({
    queryKey: ["orgs-for-access"],
    queryFn: async () => {
      const { data } = await supabase.from("organizations").select("id, name").eq("is_active", true).order("name");
      return data || [];
    },
  });
  const { data: allowed = [] } = useQuery({
    queryKey: ["course-org-access", courseId],
    queryFn: async () => {
      const { data } = await (supabase as any).from("course_org_access").select("organization_id").eq("course_id", courseId);
      return ((data || []) as { organization_id: string }[]).map((r) => r.organization_id);
    },
  });

  const toggle = async (orgId: string, on: boolean) => {
    const q = (supabase as any).from("course_org_access");
    const { error } = on
      ? await q.insert({ course_id: courseId, organization_id: orgId })
      : await q.delete().eq("course_id", courseId).eq("organization_id", orgId);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["course-org-access", courseId] });
  };

  return (
    <div className="rounded-lg border p-3 space-y-2">
      <p className="text-sm font-medium">Organisations that can see this course</p>
      <p className="text-xs text-muted-foreground">
        Learners in these organisations see it on their noticeboard and can ask HR for access. Learners already assigned always see it.
      </p>
      {orgs.map((o: any) => (
        <div key={o.id} className="flex items-center gap-2">
          <Checkbox id={`org-${o.id}`} checked={allowed.includes(o.id)} onCheckedChange={(v) => toggle(o.id, !!v)} />
          <Label htmlFor={`org-${o.id}`} className="text-sm font-normal">{o.name}</Label>
        </div>
      ))}
    </div>
  );
}
