import { useState } from "react";
import { ShieldAlert, Send, Clock, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { requestExtraChance, AttemptStatus } from "@/hooks/useQuizAttempts";

/** Shown when a module has used all its attempts: the module and the whole course are blocked. */
export function QuizBlockedPanel({ courseId, status, moduleTitle, onChanged }: {
  courseId: string; status: AttemptStatus; moduleTitle?: string; onChanged?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const ask = async () => {
    setBusy(true);
    try {
      await requestExtraChance(courseId, status.module_id);
      toast.success("Request sent to your manager.");
      onChanged?.();
    } catch (e: any) {
      toast.error(e.message || "Could not send the request");
    } finally { setBusy(false); }
  };
  return (
    <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-5 text-left space-y-3">
      <div className="flex items-start gap-3">
        <ShieldAlert className="h-6 w-6 text-destructive shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">This course is blocked</p>
          <p className="text-sm text-muted-foreground">
            You used all {status.attempt_limit} attempts on {moduleTitle ? `"${moduleTitle}"` : "this module"} without reaching the passing score.
          </p>
        </div>
      </div>
      {status.extension_used ? (
        <p className="text-sm">You have already been given an extra chance, so no more attempts are available. Please speak to your manager.</p>
      ) : status.request_pending ? (
        <p className="text-sm flex items-center gap-2"><Clock className="h-4 w-4" />Your request is with your manager. You will be notified.</p>
      ) : (
        <Button onClick={ask} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}Request another chance
        </Button>
      )}
    </div>
  );
}
