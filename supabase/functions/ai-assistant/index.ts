import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { parseAssistantInput } from "./validation.ts";

const maxBodyBytes = 12_000;
const allowedOrigins = new Set([
  "https://localhost",
  "https://rezaulkarim12th.github.io",
  "https://busicarecom.wordpress.com",
  "https://bk-busicare.com",
  "https://go.bk-busicare.com",
  ...(Deno.env.get("APP_ALLOWED_ORIGINS") ?? "")
    .split(",").map((value) => value.trim()).filter(Boolean),
]);

const corsHeaders = (origin: string) => ({
  ...(origin && allowedOrigins.has(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const respond = (body: Record<string, unknown>, status = 200, origin = "") =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const readLimitedBody = async (req: Request): Promise<string | null> => {
  const reader = req.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBodyBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
};

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  if (req.method === "OPTIONS") {
    if (origin && !allowedOrigins.has(origin)) {
      return new Response(null, { status: 403, headers: { "Vary": "Origin" } });
    }
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405, origin);
  if (origin && !allowedOrigins.has(origin)) return respond({ error: "Origin not allowed" }, 403);

  const token = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(.+)$/i)?.[1];
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const openaiKey = Deno.env.get("OPENAI_API_KEY");
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  const model = Deno.env.get("OPENAI_MODEL") || "gpt-5-mini";
  if (!token || !supabaseUrl || !supabaseAnonKey || !serviceRoleKey || (!openaiKey && !geminiKey)) {
    return respond({ error: "Server authentication or AI configuration is incomplete" }, 503, origin);
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user) return respond({ error: "Invalid session" }, 401, origin);

  const declaredLength = Number(req.headers.get("content-length") ?? "0");
  if (declaredLength > maxBodyBytes) return respond({ error: "Request too large" }, 413, origin);
  let rawBody: string | null;
  try {
    rawBody = await readLimitedBody(req);
  } catch {
    return respond({ error: "Unable to read request body" }, 400, origin);
  }
  if (rawBody === null) return respond({ error: "Request too large" }, 413, origin);

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return respond({ error: "Invalid JSON" }, 400, origin);
  }
  const parsedInput = parseAssistantInput(payload);
  if (!parsedInput.ok) return respond({ error: parsedInput.error }, 400, origin);
  const { workspaceId, topic, platform, audience, objective, offer } = parsedInput.value;

  const { data: membership, error: membershipError } = await admin
    .from("workspace_members").select("role")
    .eq("workspace_id", workspaceId).eq("user_id", authData.user.id).maybeSingle();
  if (membershipError) {
    console.error("AI workspace authorization lookup failed", { code: membershipError.code });
    return respond({ error: "Unable to verify workspace permissions" }, 503, origin);
  }
  if (!membership || !["owner", "admin", "editor"].includes(membership.role)) {
    return respond({ error: "Workspace membership with content-generation permission is required" }, 403, origin);
  }

  const { data: reservationId, error: quotaError } = await admin.rpc(
    "reserve_ai_content_generation_v2", { target_actor: authData.user.id },
  );
  if (quotaError) {
    console.error("AI quota reservation failed", { code: quotaError.code });
    return respond({ error: "Usage limit service temporarily unavailable" }, 503, origin);
  }
  if (reservationId === null || reservationId === undefined) {
    return respond({ error: "AI usage limit reached. Try again later." }, 429, origin);
  }
  const reservation = Number(reservationId);
  if (!Number.isSafeInteger(reservation) || reservation <= 0) {
    console.error("AI quota reservation returned an invalid identifier");
    return respond({ error: "Usage limit service temporarily unavailable" }, 503, origin);
  }

  const prompt = [
    "Create one accurate, non-deceptive social media draft for BK-BusiCare One.",
    "Return plain text only. Do not use Markdown, asterisks, bold markers, code fences, or decorative formatting.",
    "Use these exact section labels on separate lines: HEADLINE, HOOK, BODY, CALL TO ACTION, HASHTAGS, ALTERNATE HEADLINE.",
    "Keep the draft clear, professional, platform-specific, and easy to copy on a mobile phone.",
    "Do not invent prices, guarantees, credentials, statistics, testimonials, contact details, or product claims.",
    "If essential facts are missing, omit the claim instead of guessing or inserting bracketed placeholders.",
    "For the call to action, direct readers to https://busicarecom.wordpress.com. Do not invent a different URL.",
    "Return one hook, a concise body, one CTA, five relevant hashtags, and one alternate headline.",
    "Do not publish, message users, spend money, or invoke tools.",
    `Platform: ${platform}`,
    `Topic: ${topic}`,
    `Audience: ${audience || "General audience"}`,
    `Objective: ${objective || "Useful, accurate engagement"}`,
    `Offer or verified facts: ${offer || "Not provided"}`,
  ].join("\n");

  let generationSucceeded = false;
  try {
    let reply = "";

    if (openaiKey) {
      try {
        const upstream = await fetch("https://api.openai.com/v1/responses", {
          method: "POST",
          headers: { Authorization: `Bearer ${openaiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model, input: prompt, max_output_tokens: 1200, store: false }),
          signal: AbortSignal.timeout(25_000),
        });
        const result = await upstream.json().catch(() => ({}));
        if (upstream.ok) {
          const output = Array.isArray(result.output) ? result.output : [];
          reply = output
            .flatMap((item: Record<string, unknown>) =>
              item.type === "message" && Array.isArray(item.content) ? item.content : [])
            .filter((item: Record<string, unknown>) =>
              item.type === "output_text" && typeof item.text === "string")
            .map((item: Record<string, unknown>) => item.text as string)
            .join("\n").trim();
        } else {
          console.error("OpenAI request failed", {
            status: upstream.status, requestId: upstream.headers.get("x-request-id"),
          });
        }
      } catch (error) {
        console.error("OpenAI request unavailable", error instanceof Error ? error.name : "unknown");
      }
    }

    // If OpenAI credentials are rejected or the provider is unavailable,
    // use the Gemini secret already configured for this project as fallback.
    let provider = "openai";
    if (!reply && geminiKey) {
      try {
        const geminiResponse = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
          {
            method: "POST",
            headers: { "x-goog-api-key": geminiKey, "Content-Type": "application/json" },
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
          reply = candidates.flatMap((candidate: Record<string, unknown>) => {
            const content = candidate.content && typeof candidate.content === "object"
              ? candidate.content as Record<string, unknown> : {};
            return Array.isArray(content.parts) ? content.parts : [];
          }).filter((part: Record<string, unknown>) => typeof part.text === "string")
            .map((part: Record<string, unknown>) => part.text as string).join("\n").trim();
          provider = "gemini";
        } else {
          const providerError = geminiResult && typeof geminiResult.error === "object"
            ? geminiResult.error as Record<string, unknown> : {};
          console.error("Gemini request failed", {
            status: geminiResponse.status,
            code: typeof providerError.status === "string" ? providerError.status : "unknown",
          });
        }
      } catch (error) {
        console.error("Gemini request unavailable", error instanceof Error ? error.name : "unknown");
      }
    }

    if (!reply) return respond({
      error: "AI providers could not generate a response. Check server-side API keys, model access and provider quota.",
    }, 502, origin);
    generationSucceeded = true;
    return respond({ reply, provider, published: false }, 200, origin);
  } catch (error) {
    console.error("AI request unavailable", error instanceof Error ? error.name : "unknown");
    return respond({ error: "AI service temporarily unavailable. No draft was generated." }, 503, origin);
  } finally {
    if (!generationSucceeded) {
      const { error: releaseError } = await admin.rpc(
        "release_ai_content_generation_reservation",
        { target_actor: authData.user.id, target_reservation_id: reservation },
      );
      if (releaseError) console.error("AI usage reservation release failed", { code: releaseError.code });
    }
  }
});