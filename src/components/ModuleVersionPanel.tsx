import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, Clock, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/useUserRole";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import ModuleThumbnailPanel from "@/components/ModuleThumbnailPanel";

/** Shown to the module's owner / SME expert: replace with a new version, or see version status. */
export default function ModuleVersionPanel({ module, isOwner }: { module: any; isOwner: boolean }) {
  const navigate = useNavigate();
  const { role } = useUserRole();
  const canManage = isOwner || role === "sme_expert" || role === "admin";

  const { data: replacement } = useQuery({
    queryKey: ["module-replacement", module.id],
    enabled: canManage,
    queryFn: async (): Promise<any> => {
      const { data } = await (supabase as any)
        .from("modules")
        .select("id, title, approval_status, version_number")
        .eq("replaces_module_id", module.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data;
    },
  });

  const superseded = !!module.superseded_by_module_id;
  const pending = replacement && replacement.approval_status !== "approved" && replacement.approval_status !== "rejected";

  if (!canManage && !superseded) return null;

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <ModuleThumbnailPanel module={module} isOwner={isOwner} />
      {module.version_number > 1 && <Badge variant="outline">Version {module.version_number}</Badge>}
      {superseded && (
        <>
          <Badge variant="secondary">Replaced by a newer version</Badge>
          <Button variant="link" size="sm" className="px-1" onClick={() => navigate(`/library/${module.superseded_by_module_id}`)}>
            Open newer version <ArrowRight className="h-3 w-3 ml-1" />
          </Button>
        </>
      )}
      {!superseded && pending && (
        <>
          <Badge variant="outline" className="border-amber-400 text-amber-700">
            <Clock className="h-3 w-3 mr-1" /> New version awaiting approval ({replacement!.approval_status.replace(/_/g, " ")})
          </Badge>
          <Button variant="link" size="sm" className="px-1" onClick={() => navigate(`/library/${replacement!.id}`)}>
            View it
          </Button>
        </>
      )}
      {!superseded && !pending && canManage && module.approval_status === "approved" && (
        <Button variant="outline" size="sm" onClick={() => navigate(`/create?replaces=${module.id}`)}>
          <RefreshCw className="h-3.5 w-3.5 mr-1" /> Replace with new version
        </Button>
      )}
    </div>
  );
}
