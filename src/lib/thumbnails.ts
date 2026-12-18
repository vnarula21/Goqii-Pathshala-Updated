import { supabase } from "@/integrations/supabase/client";
import { generateSlideImage } from "@/hooks/useSlideImages";

/** Prompt for a cover picture: simple scene, no writing (image generators cannot spell). */
export function thumbnailPrompt(title: string, description?: string | null) {
  const about = (description || "").replace(/\s+/g, " ").trim().slice(0, 160);
  return `Cover illustration for a workplace training ${about ? "about" : "titled"} "${title}"${about ? `: ${about}` : ""}. One simple, friendly scene with people or objects that conveys the topic.`;
}

/** AI pictures come out large and often square: trim to a 1280x720 (16:9) JPEG like a normal cover. */
async function toCover(blob: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const W = 1280, H = 720;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const scale = Math.max(W / bmp.width, H / bmp.height);
  const w = bmp.width * scale, h = bmp.height * scale;
  ctx.drawImage(bmp, (W - w) / 2, (H - h) / 2, w, h);
  return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Could not process picture"))), "image/jpeg", 0.88));
}

async function storeCover(blob: Blob): Promise<string> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("Not signed in");
  const cover = await toCover(blob);
  const path = `${u.user.id}/thumbnails/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from("module-files").upload(path, cover, { contentType: "image/jpeg", upsert: true });
  if (error) throw error;
  return supabase.storage.from("module-files").getPublicUrl(path).data.publicUrl;
}

export async function generateThumbnail(title: string, description?: string | null): Promise<string> {
  const raw = await generateSlideImage(thumbnailPrompt(title, description), title);
  try {
    const r = await fetch(raw);
    if (!r.ok) throw new Error("fetch failed");
    return await storeCover(await r.blob());
  } catch (e) {
    console.warn("Could not resize generated cover, using original:", e);
    return raw;
  }
}

/** Uploads a picture the user chose, exactly as it is. Returns its public URL. */
export async function uploadThumbnail(file: File): Promise<string> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("Not signed in");
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) throw new Error("Use a PNG, JPG or WebP picture");
  if (file.size > 5 * 1024 * 1024) throw new Error("Picture must be under 5 MB");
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
