import { ReactNode, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * Wraps a module viewer. If this learner has an unread "module updated" notice for the module,
 * asks them to restart; restarting remounts the viewer from the beginning.
 */
export default function ModuleUpdatedGate({ moduleId, title, children }: { moduleId: string; title: string; children: ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [restartKey, setRestartKey] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  const { data: notices = [] } = useQuery({
    queryKey: ["module-updated-notice", moduleId, user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("notifications")
        .select("id, metadata")
        .eq("user_id", user!.id)
        .eq("type", "module_updated")
        .eq("is_read", false);
      return (data || []).filter((n: any) => n.metadata?.module_id === moduleId);
    },
  });

  const restart = async () => {
    const ids = notices.map((n: any) => n.id);
    if (ids.length) await supabase.from("notifications").update({ is_read: true }).in("id", ids);
    queryClient.invalidateQueries({ queryKey: ["module-updated-notice", moduleId] });
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
    setRestartKey((k) => k + 1);
    setDismissed(true);
  };

  return (
    <>
      <Dialog open={notices.length > 0 && !dismissed}>
        <DialogContent onInteractOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()} className="[&>button]:hidden">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RefreshCw className="h-5 w-5 text-primary" /> This module has a new version
            </DialogTitle>
            <DialogDescription>
              "{title}" was recently updated. If you had already started it, please restart it from the beginning so you see the latest content.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={restart}>Restart module</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <div key={restartKey}>{children}</div>
    </>
  );
}
