import { supabase } from "@/integrations/supabase/client";
import { generateSlideImage } from "@/hooks/useSlideImages";

/** Prompt for a cover picture: simple scene, no writing (image generators cannot spell). */
export function thumbnailPrompt(title: string, description?: string | null) {
  const about = (description || "").replace(/\s+/g, " ").trim().slice(0, 160);
  return `Cover illustration for a workplace training ${about ? "about" : "titled"} "${title}"${about ? `: ${about}` : ""}. One simple, friendly scene with people or objects that conveys the topic.`;
}

export async function generateThumbnail(title: string, description?: string | null): Promise<string> {
  return generateSlideImage(thumbnailPrompt(title, description), title);
}

/** Uploads a picture the user chose and returns its public URL. */
export async function uploadThumbnail(file: File): Promise<string> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("Not signed in");
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) throw new Error("Use a PNG, JPG or WebP picture");
  if (file.size > 3 * 1024 * 1024) throw new Error("Picture must be under 3 MB");
  const ext = file.type.split("/")[1].replace("jpeg", "jpg");
  const path = `${u.user.id}/thumbnails/${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from("module-files").upload(path, file, { contentType: file.type, upsert: true });
  if (error) throw error;
  return supabase.storage.from("module-files").getPublicUrl(path).data.publicUrl;
}

/** Best effort: makes a picture for a saved module that has none. Never throws. */
export async function autoThumbnailForModule(moduleId: string, title: string, description?: string | null) {
  try {
    const url = await generateThumbnail(title, description);
    await supabase.from("modules").update({ thumbnail_url: url }).eq("id", moduleId);
  } catch (e) {
    console.warn("Auto thumbnail skipped:", e);
  }
}
