import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, UserCheck, UserX, Inbox } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface Req {
  id: string; course_id: string; user_id: string; status: string; created_at: string; handled_at: string | null; reject_reason: string | null;
  learner: string; email: string; course: string;
}

export function usePendingRequestCount() {
  const { data } = useQuery({
    queryKey: ["access-requests-count"],
    queryFn: async () => {
      const [a, b] = await Promise.all([
        (supabase as any).from("course_access_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
        (supabase as any).from("chance_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
      ]);
      const c = await (supabase as any).from("module_share_requests").select("id", { count: "exact", head: true }).eq("status", "pending");
      return ((a.count as number) || 0) + ((b.count as number) || 0) + ((c.count as number) || 0);
    },
  });
  return data || 0;
}

/** Manager view: learners asking for a course they don't have, with a one-step way to give access. */
export function AccessRequestsPanel() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [target, setTarget] = useState<Req | null>(null);
  const [due, setDue] = useState("");
  const [saving, setSaving] = useState(false);
  const [rejecting, setRejecting] = useState<Req | null>(null);
  const [reason, setReason] = useState("");

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["access-requests"],
    queryFn: async () => {
      const { data: reqs, error } = await (supabase as any)
        .from("course_access_requests").select("*").order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      const list = (reqs || []) as any[];
      if (!list.length) return [] as Req[];
      const [{ data: profs }, { data: courses }] = await Promise.all([
        supabase.from("profiles").select("id, full_name, email").in("id", [...new Set(list.map((r) => r.user_id))]),
        supabase.from("courses").select("id, title").in("id", [...new Set(list.map((r) => r.course_id))]),
      ]);
      const pm = new Map((profs || []).map((p: any) => [p.id, p]));
      const cm = new Map((courses || []).map((c: any) => [c.id, c.title]));
      return list.map((r) => ({
        ...r,
        learner: (pm.get(r.user_id) as any)?.full_name || (pm.get(r.user_id) as any)?.email || "Learner",
        email: (pm.get(r.user_id) as any)?.email || "",
        course: (cm.get(r.course_id) as string) || "Course",
      })) as Req[];
    },
  });

  const { data: shares = [] } = useQuery({
    queryKey: ["share-requests"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("module_share_requests").select("*").eq("status", "pending").order("created_at", { ascending: false });
      if (error) throw error;
      const list = (data || []) as any[];
      if (!list.length) return [] as any[];
      const { data: mods } = await supabase.from("modules").select("id, title").in("id", list.map((r) => r.module_id));
      const mm = new Map((mods || []).map((m: any) => [m.id, m.title]));
      return list.map((r) => ({ ...r, title: (mm.get(r.module_id) as string) || "Module" }));
    },
  });

  const respondShare = async (id: string, approve: boolean) => {
    const { error } = await (supabase as any).rpc("respond_module_share", { p_request: id, p_approve: approve });
    if (error) { toast.error(error.message); return; }
    toast.success(approve ? "Shared. A copy was added to the platform library; yours stays private." : "Declined");
    qc.invalidateQueries({ queryKey: ["share-requests"] });
    qc.invalidateQueries({ queryKey: ["access-requests-count"] });
  };

  const { data: chances = [] } = useQuery({
    queryKey: ["chance-requests"],
    queryFn: async () => {
      const { data: reqs, error } = await (supabase as any).from("chance_requests").select("*").order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      const list = (reqs || []) as any[];
      if (!list.length) return [] as any[];
      const [{ data: profs }, { data: courses }, { data: mods }] = await Promise.all([
        supabase.from("profiles").select("id, full_name, email").in("id", [...new Set(list.map((r) => r.user_id))]),
        supabase.from("courses").select("id, title").in("id", [...new Set(list.map((r) => r.course_id))]),
        supabase.from("modules").select("id, title").in("id", [...new Set(list.map((r) => r.module_id))]),
      ]);
      const pm = new Map((profs || []).map((p: any) => [p.id, p]));
      const cm = new Map((courses || []).map((c: any) => [c.id, c.title]));
      const mm = new Map((mods || []).map((m: any) => [m.id, m.title]));
      return list.map((r) => ({ ...r, learner: (pm.get(r.user_id) as any)?.full_name || (pm.get(r.user_id) as any)?.email || "Learner", course: cm.get(r.course_id) || "Course", module: mm.get(r.module_id) || "Module" }));
    },
  });
  const pendingChances = chances.filter((c: any) => c.status === "pending");
  const [granting, setGranting] = useState<string | null>(null);
  const grantChance = async (id: string) => {
    setGranting(id);
    const { error } = await (supabase as any).rpc("grant_extra_chance", { p_request_id: id });
    setGranting(null);
    if (error) return toast.error(/duplicate|unique/i.test(error.message) ? "This learner has already been given their one extra chance." : error.message);
    toast.success("Another chance given. The learner has been told it is their last chance.");
    ["chance-requests", "access-requests-count", "notifications", "learner-progress"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  };

  const pending = rows.filter((r) => r.status === "pending");
  const handled = rows.filter((r) => r.status !== "pending").slice(0, 15);

  const give = async () => {
    if (!target) return;
    setSaving(true);
    // The database tags this assignment "on request" and closes the request + notifies the learner.
    const { error } = await supabase.from("course_assignments").upsert(
      [{ course_id: target.course_id, user_id: target.user_id, assigned_by: user?.id, due_date: due ? new Date(due).toISOString() : null }],
      { onConflict: "course_id,user_id", ignoreDuplicates: true }
    );
    setSaving(false);
    if (error) return toast.error("Could not give access: " + error.message);
    toast.success(`${target.learner} now has "${target.course}"`);
    setTarget(null); setDue("");
    refresh();
  };

  const refresh = () =>
    ["access-requests", "access-requests-count", "course-assignments", "course-progress-summary", "notifications"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

  const reject = async () => {
    if (!rejecting) return;
    if (!reason.trim()) return toast.error("Please write a reason for the learner");
    setSaving(true);
    const { error } = await (supabase as any).rpc("reject_access_request", { p_request_id: rejecting.id, p_reason: reason });
    setSaving(false);
    if (error) return toast.error(error.message || "Could not reject the request");
    toast.success(`${rejecting.learner} has been told. They can send the request again.`);
    setRejecting(null); setReason("");
    refresh();
  };

  if (isLoading) return <div className="py-12 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;

  return (
    <div className="space-y-6">
      {shares.length > 0 && (
        <div>
          <h3 className="font-semibold mb-1">Requests to share a module ({shares.length})</h3>
          <p className="text-sm text-muted-foreground mb-3">
            The platform team asked to add one of your modules to the shared library. If you agree, only a copy is shared. Your own module stays private to your organisation.
          </p>
          <div className="space-y-2">
            {shares.map((r: any) => (
              <Card key={r.id}>
                <CardContent className="py-3 flex items-center gap-4 flex-wrap">
                  <div className="flex-1 min-w-[220px]">
                    <p className="font-medium">{r.title}</p>
                    <p className="text-sm text-muted-foreground">Requested as {r.visibility} access · {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => respondShare(r.id, false)}>Decline</Button>
                    <Button size="sm" onClick={() => respondShare(r.id, true)}>Approve</Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      <div>
        <h3 className="font-semibold mb-1">Waiting for you ({pending.length})</h3>
        <p className="text-sm text-muted-foreground mb-3">
          These learners asked for a course that isn't assigned to them. Giving access assigns it to that learner only, not to everyone.
        </p>
        {pending.length === 0 ? (
          <Card><CardContent className="py-10 text-center text-muted-foreground"><Inbox className="h-8 w-8 mx-auto mb-2 opacity-50" />No pending requests</CardContent></Card>
        ) : (
          <div className="space-y-2">
            {pending.map((r) => (
              <Card key={r.id}>
                <CardContent className="py-3 flex items-center gap-4 flex-wrap">
                  <div className="flex-1 min-w-[220px]">
                    <p className="font-medium">{r.learner} <span className="text-muted-foreground font-normal text-sm">{r.email}</span></p>
                    <p className="text-sm">wants <span className="font-medium">{r.course}</span> · <span className="text-muted-foreground">{formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</span></p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => { setRejecting(r); setReason(""); }}><UserX className="h-4 w-4 mr-1.5" />Reject</Button>
                    <Button size="sm" onClick={() => { setTarget(r); setDue(""); }}><UserCheck className="h-4 w-4 mr-1.5" />Give access</Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div>
        <h3 className="font-semibold mb-1">Extra chance requests ({pendingChances.length})</h3>
        <p className="text-sm text-muted-foreground mb-3">
          These learners used all 3 attempts on a module, so their course is blocked. You can give each learner one extra set of 3 attempts, once.
        </p>
        {pendingChances.length === 0 ? (
          <Card><CardContent className="py-6 text-center text-muted-foreground text-sm">No requests for another chance</CardContent></Card>
        ) : (
          <div className="space-y-2">
            {pendingChances.map((c: any) => (
              <Card key={c.id}>
                <CardContent className="py-3 flex items-center gap-4 flex-wrap">
                  <div className="flex-1 min-w-[220px]">
                    <p className="font-medium">{c.learner}</p>
                    <p className="text-sm">blocked on <span className="font-medium">{c.module}</span> in {c.course} · <span className="text-muted-foreground">{formatDistanceToNow(new Date(c.created_at), { addSuffix: true })}</span></p>
                  </div>
                  <Button size="sm" onClick={() => grantChance(c.id)} disabled={granting === c.id}>
                    {granting === c.id && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}Give another chance
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {handled.length > 0 && (
        <div>
          <h3 className="font-semibold mb-3">Recently handled</h3>
          <div className="space-y-2">
            {handled.map((r) => (
              <Card key={r.id}>
                <CardContent className="py-3 flex items-center gap-3 flex-wrap text-sm">
                  <span className="font-medium">{r.learner}</span><span className="text-muted-foreground">→</span><span>{r.course}</span>
                  {r.status === "rejected" && r.reject_reason && <span className="text-muted-foreground italic">"{r.reject_reason}"</span>}
                  <Badge variant={r.status === "rejected" ? "outline" : "secondary"} className="ml-auto">
                    {r.status === "rejected" ? "Rejected" : "Access given"}{r.handled_at ? ` · ${formatDistanceToNow(new Date(r.handled_at), { addSuffix: true })}` : ""}
                  </Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      <Dialog open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reject request</DialogTitle>
            <DialogDescription>{rejecting?.learner} will get this reason as a notification and can send the request again.</DialogDescription>
          </DialogHeader>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required), e.g. Please finish your current course first" rows={3} maxLength={300} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejecting(null)}>Cancel</Button>
            <Button variant="destructive" onClick={reject} disabled={saving || !reason.trim()}>{saving && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}Reject and notify</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Give access</DialogTitle>
            <DialogDescription>Assign "{target?.course}" to {target?.learner} only. They will be notified.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-sm font-medium">Due date (optional)</label>
            <Input type="date" value={due} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDue(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTarget(null)}>Cancel</Button>
            <Button onClick={give} disabled={saving}>{saving && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}Give access</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
