import { useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/useUserRole";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ThumbnailPicker } from "@/components/ThumbnailPicker";

/** Lets the module's owner or an SME expert change the module's cover picture. */
export default function ModuleThumbnailPanel({ module, isOwner, onSaved }: { module: any; isOwner: boolean; onSaved?: () => void }) {
  const { role } = useUserRole();
  const [open, setOpen] = useState(false);
  const [thumb, setThumb] = useState<string | null>(module.thumbnail_url || null);
  const [saving, setSaving] = useState(false);

  if (!(isOwner || role === "sme_expert")) return null;

  const save = async () => {
    setSaving(true);
    const { error } = await supabase.from("modules").update({ thumbnail_url: thumb }).eq("id", module.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Thumbnail saved");
    setOpen(false);
    onSaved?.();
  };

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <ImageIcon className="h-3.5 w-3.5 mr-1" /> Thumbnail
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Module thumbnail</DialogTitle></DialogHeader>
          <ThumbnailPicker value={thumb} onChange={setThumb} title={module.title} description={module.description} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
