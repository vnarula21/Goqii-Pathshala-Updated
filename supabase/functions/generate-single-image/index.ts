import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CF_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const GEMINI_IMAGE_MODEL = "gemini-2.5-flash-image";

class ImageProviderError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

/** Cloudflare Workers AI - FLUX.1 schnell. Free daily allowance. Returns base64 (JPEG). */
async function cloudflareImage(accountId: string, token: string, prompt: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 50_000);
  try {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${CF_MODEL}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({ prompt, steps: 6 }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new ImageProviderError(`Cloudflare image error [${res.status}]: ${t.slice(0, 200)}`, res.status);
    }
    const data = await res.json();
    const img = data?.result?.image;
    if (!img) throw new ImageProviderError("Cloudflare returned no image");
    return img;
  } catch (e) {
    if (e instanceof ImageProviderError) throw e;
    const aborted = e instanceof Error && e.name === "AbortError";
    throw new ImageProviderError(aborted ? "Cloudflare image timed out" : `Cloudflare image failed: ${e instanceof Error ? e.message : e}`);
  } finally {
    clearTimeout(timer);
  }
}

/** Gemini image model - used only as a fallback. Returns base64 (PNG). */
async function geminiImage(apiKey: string, prompt: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 50_000);
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_IMAGE_MODEL}:generateContent?key=${apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new ImageProviderError(`Gemini image error [${res.status}]: ${t.slice(0, 200)}`, res.status);
    }
    const data = await res.json();
    const part = (data.candidates?.[0]?.content?.parts || []).find((p: any) => p.inlineData?.data);
    if (!part) throw new ImageProviderError("Gemini returned no image");
    return part.inlineData.data;
  } catch (e) {
    if (e instanceof ImageProviderError) throw e;
    const aborted = e instanceof Error && e.name === "AbortError";
    throw new ImageProviderError(aborted ? "Gemini image timed out" : `Gemini image failed: ${e instanceof Error ? e.message : e}`);
  } finally {
    clearTimeout(timer);
  }
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const allowedRoles = ["sme", "sme_expert", "manager", "admin"] as const;
    let hasAccess = false;
    for (const role of allowedRoles) {
      const { data } = await adminClient.rpc("has_role", { _user_id: authData.user.id, _role: role });
      if (data) {
        hasAccess = true;
        break;
      }
    }
    if (!hasAccess) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { prompt, context } = await req.json();
    if (!prompt || typeof prompt !== "string") {
      return new Response(JSON.stringify({ error: "Missing prompt" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const CF_ACCOUNT_ID = Deno.env.get("CF_ACCOUNT_ID");
    const CF_API_TOKEN = Deno.env.get("CF_API_TOKEN");
    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!(CF_ACCOUNT_ID && CF_API_TOKEN) && !GEMINI_API_KEY) {
      return new Response(
        JSON.stringify({ error: "Image generation is not configured. Add CF_ACCOUNT_ID and CF_API_TOKEN as Supabase secrets." }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const cleanPrompt = prompt.replace(/\s+/g, " ").trim().slice(0, 600);
    const fullPrompt = `Clean, modern flat vector illustration for a corporate training slide${context ? ` titled "${String(context).slice(0, 120)}"` : ""}. Soft professional colour palette, simple shapes, plenty of empty space, centered subject. STRICT RULES: the picture contains NO text of any kind: no letters, words, numbers, labels, captions, signs, banners, posters, charts, graphs, diagrams, screens with writing, documents, books with writing, logos or watermarks. Show only people, objects, nature or simple abstract shapes with blank, unmarked surfaces. Subject: ${cleanPrompt}`;

    let base64Data = "";
    let ext = "jpg";
    let contentType = "image/jpeg";
    let provider = "";
    const errors: string[] = [];

    if (CF_ACCOUNT_ID && CF_API_TOKEN) {
      try {
        base64Data = await cloudflareImage(CF_ACCOUNT_ID, CF_API_TOKEN, fullPrompt);
        provider = "cloudflare";
      } catch (e) {
        console.error("Cloudflare image failed:", e);
        errors.push(e instanceof Error ? e.message : String(e));
      }
    }
    if (!base64Data && GEMINI_API_KEY) {
      try {
        base64Data = await geminiImage(GEMINI_API_KEY, fullPrompt);
        provider = "gemini";
        ext = "png";
        contentType = "image/png";
      } catch (e) {
        console.error("Gemini image failed:", e);
        errors.push(e instanceof Error ? e.message : String(e));
      }
    }
    if (!base64Data) {
      return new Response(
        JSON.stringify({ error: `Could not generate the image. ${errors.join(" | ")}`.slice(0, 500) }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const imageBytes = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));
    const fileName = `forge-on-demand/${authData.user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

    const { error: uploadError } = await adminClient.storage
      .from("module-files")
      .upload(fileName, imageBytes, { contentType, upsert: true });
    if (uploadError) {
      console.error("Upload error:", uploadError);
      return new Response(JSON.stringify({ error: "Failed to store image" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: urlData } = adminClient.storage.from("module-files").getPublicUrl(fileName);
    return new Response(JSON.stringify({ imageUrl: urlData.publicUrl, provider }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("generate-single-image error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
