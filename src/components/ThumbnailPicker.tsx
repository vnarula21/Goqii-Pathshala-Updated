import { useRef, useState } from "react";
import { Loader2, Sparkles, Upload, X, ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { generateThumbnail, uploadThumbnail } from "@/lib/thumbnails";

interface Props {
  value?: string | null;
  onChange: (url: string | null) => void;
  title: string;
  description?: string | null;
}

/** Cover picture for a course or module: make one with AI, upload your own, or remove it. */
export function ThumbnailPicker({ value, onChange, title, description }: Props) {
  const [busy, setBusy] = useState<"ai" | "upload" | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const makeAi = async () => {
    if (!title.trim()) return toast.error("Enter a title first");
    setBusy("ai");
    try {
      onChange(await generateThumbnail(title.trim(), description));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create the picture");
    } finally {
      setBusy(null);
    }
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    setBusy("upload");
    try {
      onChange(await uploadThumbnail(file));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="space-y-2">
      <div className="aspect-video w-full max-w-sm rounded-lg border bg-muted overflow-hidden flex items-center justify-center">
        {value ? (
          <img src={value} alt="Thumbnail" className="w-full h-full object-contain" />
        ) : (
          <div className="text-center text-muted-foreground text-xs p-4">
            <ImageIcon className="h-8 w-8 mx-auto mb-1 opacity-50" />
            No picture yet. A picture is created automatically when you save, or make one now.
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={makeAi} disabled={!!busy}>
          {busy === "ai" ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Sparkles className="h-4 w-4 mr-1" />}
          {value ? "Create a new AI picture" : "Create AI picture"}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={!!busy}>
          {busy === "upload" ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Upload className="h-4 w-4 mr-1" />}
          Upload
        </Button>
        {value && (
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)} disabled={!!busy}>
            <X className="h-4 w-4 mr-1" /> Remove
          </Button>
        )}
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      </div>
    </div>
  );
}
