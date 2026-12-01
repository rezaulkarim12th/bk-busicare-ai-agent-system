import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = (origin: string) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-supabase-api-version, x-requested-with",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (body: Record<string, unknown>, status: number, origin: string) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(origin), "Content-Type": "application/json", "Cache-Control": "no-store" } });
const allowedPlatforms = new Set(["Facebook", "Instagram", "TikTok", "LinkedIn", "YouTube"]);
const maxBodyBytes = 12_000;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const readLimitedBody = async (req: Request): Promise<string | null> => {
  const reader = req.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBodyBytes) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(bytes);
};

Deno.serve(async (req: Request) => {
  const configuredOrigins = new Set([
    "https://localhost",
    "https://rezaulkarim12th.github.io",
    "https://busicarecom.wordpress.com",
    "https://bk-busicare.com",
    "https://go.bk-busicare.com",
    ...(Deno.env.get("APP_ALLOWED_ORIGINS") ?? "").split(",").map((value) => value.trim()).filter(Boolean),
  ]);
  // Capacitor Android serves the app from this exact HTTPS origin.
  configuredOrigins.add("https://localhost");
  const origin = req.headers.get("origin") ?? "";
  if (req.method === "OPTIONS") {
    if (!origin || !configuredOrigins.has(origin)) return new Response(null, { status: 403, headers: { "Vary": "Origin" } });
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin || "null");
  if (!origin || !configuredOrigins.has(origin)) return new Response(JSON.stringify({ error: "Origin not allowed" }), { status: 403, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

  const token = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(.+)$/i)?.[1];
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!token || !supabaseUrl || !supabaseAnonKey || !serviceRoleKey) return json({ error: "Server authentication is not configured" }, 503, origin);

  const supabase = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Invalid session" }, 401, origin);

  const declaredLength = Number(req.headers.get("content-length") ?? "0");
  if (declaredLength > maxBodyBytes) return json({ error: "Request too large" }, 413, origin);
  let rawBody: string | null;
  try { rawBody = await readLimitedBody(req); } catch { return json({ error: "Unable to read request body" }, 400, origin); }
  if (rawBody === null) return json({ error: "Request too large" }, 413, origin);
  let payload: unknown;
  try { payload = JSON.parse(rawBody); } catch { return json({ error: "Invalid JSON" }, 400, origin); }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return json({ error: "Invalid request" }, 400, origin);

  const input = payload as Record<string, unknown>;
  const workspaceId = typeof input.workspace_id === "string" ? input.workspace_id : "";
  if (!uuidPattern.test(workspaceId)) return json({ error: "A valid workspace_id is required" }, 400, origin);

  // Enforce workspace membership and role on the server; UI-only checks are not authorization.
  const { data: membership, error: membershipError } = await admin.from("workspace_members")
    .select("role").eq("workspace_id", workspaceId).eq("user_id", authData.user.id).maybeSingle();
  if (membershipError) {
    console.error("AI workspace authorization lookup failed", { code: membershipError.code });
    return json({ error: "Unable to verify workspace permissions" }, 503, origin);
  }
  if (!membership || !["owner", "admin", "member", "editor"].includes(membership.role)) {
    return json({ error: "Workspace membership with content-generation permission is required" }, 403, origin);
  }

  const topic = typeof input.topic === "string" ? input.topic.trim() : "";
  const platform = typeof input.platform === "string" ? input.platform : "";
  const audience = typeof input.audience === "string" ? input.audience.trim().slice(0, 240) : "General audience";
  const objective = typeof input.objective === "string" ? input.objective.trim().slice(0, 240) : "Useful, accurate engagement";
  const offer = typeof input.offer === "string" ? input.offer.trim().slice(0, 300) : "";
  if (!topic || topic.length > 500 || !allowedPlatforms.has(platform)) return json({ error: "Provide a topic (max 500 characters) and a supported platform" }, 400, origin);

  const geminiApiKey = Deno.env.get("GEMINI_API_KEY");
  const geminiModel = "gemini-3.5-flash-lite";
  const openaiApiKey = Deno.env.get("OPENAI_API_KEY");
  const openaiModel = Deno.env.get("OPENAI_MODEL") || "gpt-5-mini";
  if (!geminiApiKey && !openaiApiKey) return json({ code: "AI_PROVIDER_NOT_CONFIGURED", error: "No AI provider is configured." }, 503, origin);

  const { data: reservationId, error: quotaError } = await admin.rpc("reserve_ai_content_generation_v2", { target_actor: authData.user.id });
  if (quotaError) {
    console.error("AI quota reservation failed", { code: quotaError.code });
    return json({ code: "AI_USAGE_SERVICE_UNAVAILABLE", error: "Usage limit service temporarily unavailable. No AI draft was generated." }, 503, origin);
  }
  if (reservationId === null || reservationId === undefined) {
    return json({ code: "AI_USAGE_LIMIT_REACHED", error: "AI usage limit reached. Try again later." }, 429, origin);
  }
  const reservation = Number(reservationId);
  if (!Number.isSafeInteger(reservation) || reservation <= 0) {
    console.error("AI quota reservation returned an invalid identifier");
    return json({ code: "AI_USAGE_SERVICE_UNAVAILABLE", error: "Usage limit service temporarily unavailable. No AI draft was generated." }, 503, origin);
  }

  const prompt = [
    "Create one accurate, non-deceptive social media draft.",
    "Do not invent prices, guarantees, credentials, statistics, testimonials, or product claims.",
    "If essential facts are missing, use clear placeholders rather than guessing.",
    "Return a hook, concise body, one CTA, five relevant hashtags, and one alternate headline.",
    "Do not publish, message users, spend money, or invoke tools.",
    `Platform: ${platform}`, `Topic: ${topic}`, `Audience: ${audience}`, `Objective: ${objective}`,
    `Offer or verified facts: ${offer || "Not provided"}`,
  ].join("\n");

  let generationSucceeded = false;
  try {
    if (geminiApiKey) {
      try {
        const geminiResponse = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent`,
          {
            method: "POST",
            headers: { "x-goog-api-key": geminiApiKey, "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              generationConfig: { maxOutputTokens: 1200, temperature: 0.7 },
            }),
            signal: AbortSignal.timeout(25_000),
          },
        );
        const geminiResult = await geminiResponse.json().catch(() => ({}));
        if (geminiResponse.ok) {
          const candidates = Array.isArray(geminiResult.candidates) ? geminiResult.candidates : [];
          const generatedText = candidates.flatMap((candidate: Record<string, unknown>) => {
            const content = candidate.content && typeof candidate.content === "object" ? candidate.content as Record<string, unknown> : {};
            return Array.isArray(content.parts) ? content.parts : [];
          }).filter((part: Record<string, unknown>) => typeof part.text === "string")
            .map((part: Record<string, unknown>) => part.text as string).join("\n").trim();
          if (generatedText) {
            generationSucceeded = true;
            return json({ text: generatedText, provider: "gemini", published: false }, 200, origin);
          }
          console.error("Gemini returned no draft text");
        } else {
          const providerError = geminiResult && typeof geminiResult.error === "object" ? geminiResult.error as Record<string, unknown> : {}; console.error("Gemini request failed", { status: geminiResponse.status, code: providerError.status ?? null, requestId: geminiResponse.headers.get("x-goog-request-id") });
        }
      } catch (error) {
        console.error("Gemini request unavailable", error instanceof Error ? error.name : "unknown");
      }
    }

    if (openaiApiKey) {
      try {
        const openaiResponse = await fetch("https://api.openai.com/v1/responses", {
          method: "POST",
          headers: { "Authorization": `Bearer ${openaiApiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: openaiModel, input: prompt, max_output_tokens: 1200, store: false }),
          signal: AbortSignal.timeout(25_000),
        });
        const openaiResult = await openaiResponse.json().catch(() => ({}));
        if (openaiResponse.ok) {
          const output = Array.isArray(openaiResult.output) ? openaiResult.output : [];
          const generatedText = output.flatMap((item: Record<string, unknown>) => item.type === "message" && Array.isArray(item.content) ? item.content : [])
            .filter((item: Record<string, unknown>) => item.type === "output_text" && typeof item.text === "string")
            .map((item: Record<string, unknown>) => item.text as string).join("\n").trim();
          if (generatedText) {
            generationSucceeded = true;
            return json({ text: generatedText, provider: "openai", fallback_from: geminiApiKey ? "gemini" : null, published: false }, 200, origin);
          }
        }
        console.error("OpenAI backup request failed", { status: openaiResponse.status, requestId: openaiResponse.headers.get("x-request-id") });
      } catch (error) {
        console.error("OpenAI backup unavailable", error instanceof Error ? error.name : "unknown");
      }
    }

    return json({ code: "AI_PROVIDERS_UNAVAILABLE", error: "Gemini and OpenAI could not generate a draft. No draft was generated." }, 503, origin);
  } finally {
    if (!generationSucceeded) {
      const { error: releaseError } = await admin.rpc("release_ai_content_generation_reservation", {
        target_actor: authData.user.id,
        target_reservation_id: reservation,
      });
      if (releaseError) console.error("AI usage reservation release failed", { code: releaseError.code });
    }
  }
});
