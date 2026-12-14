import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

const OPTIONS = [
  { value: "none", label: "No refresher" },
  { value: "3", label: "Every 3 months" },
  { value: "6", label: "Every 6 months" },
  { value: "12", label: "Every 12 months" },
  { value: "24", label: "Every 24 months" },
  { value: "custom", label: "Custom (months)" },
];

interface Row {
  id: string;
  user_id: string;
  refresher_months: number | null;
  name: string;
  email: string;
  completed: boolean;
}

const toChoice = (m: number | null) => (m == null ? "none" : [3, 6, 12, 24].includes(m) ? String(m) : "custom");

/** Lets a manager change or clear the refresher frequency on assignments that already exist. */
export default function ManageRefresherDialog({ courseId, courseTitle }: { courseId: string; courseTitle: string }) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [choice, setChoice] = useState("12");
  const [custom, setCustom] = useState("18");
  const [saving, setSaving] = useState(false);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["refresher-rows", courseId],
    enabled: open,
    queryFn: async (): Promise<Row[]> => {
      const { data: assigns, error } = await supabase
        .from("course_assignments")
        .select("id, user_id, refresher_months")
        .eq("course_id", courseId);
      if (error) throw error;
      const ids = (assigns || []).map((a) => a.user_id);
      if (!ids.length) return [];
      const [{ data: profs }, { data: prog }] = await Promise.all([
        supabase.from("profiles").select("id, full_name, email").in("id", ids),
        supabase.from("course_progress").select("user_id, is_completed").eq("course_id", courseId).in("user_id", ids),
      ]);
      const pm = new Map((profs || []).map((p: any) => [p.id, p]));
      const cm = new Map((prog || []).map((p: any) => [p.user_id, !!p.is_completed]));
      return (assigns || [])
        .map((a: any) => ({
          id: a.id,
          user_id: a.user_id,
          refresher_months: a.refresher_months,
          name: pm.get(a.user_id)?.full_name || pm.get(a.user_id)?.email || "Learner",
          email: pm.get(a.user_id)?.email || "",
          completed: cm.get(a.user_id) || false,
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
  });

  useEffect(() => {
    if (open) setSelected(new Set());
  }, [open]);

  const months = (): number | null | "invalid" => {
    if (choice === "none") return null;
    const n = choice === "custom" ? parseInt(custom, 10) : parseInt(choice, 10);
    return Number.isFinite(n) && n >= 1 && n <= 60 ? n : "invalid";
  };

  const apply = async (ids: string[]) => {
    const m = months();
    if (m === "invalid") {
      toast.error("Enter a number of months between 1 and 60");
      return;
    }
    if (ids.length === 0) {
      toast.error("Select at least one learner");
      return;
    }
    setSaving(true);
    try {
      // Reset the notification stamp so a changed schedule can notify again when it comes due.
      const { error } = await supabase
        .from("course_assignments")
        .update({ refresher_months: m, refresher_notified_at: null })
        .in("id", ids);
      if (error) throw error;
      toast.success(m == null ? "Refresher removed" : `Refresher set to every ${m} month${m > 1 ? "s" : ""}`);
      await queryClient.invalidateQueries({ queryKey: ["refresher-rows", courseId] });
      queryClient.invalidateQueries({ queryKey: ["learner-dashboard"] });
    } catch (e: any) {
      toast.error(e?.message || "Could not update the refresher");
    } finally {
      setSaving(false);
    }
  };

  const allSelected = rows.length > 0 && selected.size === rows.length;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <RefreshCw className="h-3.5 w-3.5 mr-1" /> Refresher
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Refresher for "{courseTitle}"</DialogTitle>
          <DialogDescription>
            Change how often learners repeat this course. The refresher button unlocks for a learner that many months after they completed it, and they get an email and a notification.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2 border rounded-lg p-3 bg-muted/30">
          <Select value={choice} onValueChange={setChoice}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              {OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {choice === "custom" && (
            <Input type="number" min={1} max={60} value={custom} onChange={(e) => setCustom(e.target.value)} className="w-24" />
          )}
          <Button size="sm" disabled={saving || selected.size === 0} onClick={() => apply(rows.filter((r) => selected.has(r.id)).map((r) => r.id))}>
            {saving && <Loader2 className="h-4 w-4 mr-1 animate-spin" />} Apply to selected ({selected.size})
          </Button>
          <Button size="sm" variant="outline" disabled={saving || rows.length === 0} onClick={() => apply(rows.map((r) => r.id))}>
            Apply to all {rows.length}
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto border rounded-lg">
          {isLoading ? (
            <div className="p-6 text-center text-sm text-muted-foreground">Loading learners...</div>
          ) : rows.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">No learners assigned.</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground sticky top-0">
                <tr>
                  <th className="p-2 w-8">
                    <Checkbox
                      checked={allSelected}
                      onCheckedChange={(v) => setSelected(v ? new Set(rows.map((r) => r.id)) : new Set())}
                      aria-label="Select all"
                    />
                  </th>
                  <th className="p-2">Learner</th>
                  <th className="p-2">Status</th>
                  <th className="p-2">Refresher now</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className="p-2">
                      <Checkbox
                        checked={selected.has(r.id)}
                        onCheckedChange={(v) => {
                          const next = new Set(selected);
                          if (v) next.add(r.id);
                          else next.delete(r.id);
                          setSelected(next);
                        }}
                      />
                    </td>
                    <td className="p-2">
                      <div className="font-medium">{r.name}</div>
                      <div className="text-xs text-muted-foreground">{r.email}</div>
                    </td>
                    <td className="p-2 text-xs">{r.completed ? "Completed" : "Not completed"}</td>
                    <td className="p-2 text-xs">
                      {OPTIONS.find((o) => o.value === toChoice(r.refresher_months))?.label.replace("Custom (months)", `Every ${r.refresher_months} months`)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
