import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://localhost",
  "https://rezaulkarim12th.github.io",
  "https://busicarecom.wordpress.com",
  "https://bk-busicare.com",
  "https://go.bk-busicare.com",
  ...(Deno.env.get("APP_ALLOWED_ORIGINS") ?? "").split(",").map((v) => v.trim()).filter(Boolean),
]);
const headers = (origin: string) => ({
  ...(origin && allowedOrigins.has(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const respond = (body: Record<string, unknown>, status: number, origin: string) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers(origin), "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  if (req.method === "OPTIONS") {
    if (origin && !allowedOrigins.has(origin)) return new Response(null, { status: 403 });
    return new Response(null, { status: 204, headers: headers(origin) });
  }
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405, origin);
  if (origin && !allowedOrigins.has(origin)) return respond({ error: "Origin not allowed" }, 403, origin);

  const token = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(.+)$/i)?.[1];
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const openaiKey = Deno.env.get("OPENAI_API_KEY");
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (!token || !url || !anon || !service || (!openaiKey && !geminiKey)) {
    return respond({ error: "AI service configuration is incomplete. Configure server-side AI provider credentials." }, 503, origin);
  }

  const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: auth, error: authError } = await client.auth.getUser(token);
  if (authError || !auth.user) return respond({ error: "Invalid session" }, 401, origin);

  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return respond({ error: "Invalid JSON" }, 400, origin); }
  const workspaceId = typeof input.workspace_id === "string" ? input.workspace_id : "";
  const message = typeof input.message === "string" ? input.message.trim() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workspaceId)) {
    return respond({ error: "A valid workspace_id is required" }, 400, origin);
  }
  if (!message || message.length > 2000) return respond({ error: "Message must contain 1–2000 characters" }, 400, origin);

  const { data: membership, error: membershipError } = await admin.from("workspace_members")
    .select("role").eq("workspace_id", workspaceId).eq("user_id", auth.user.id).maybeSingle();
  if (membershipError) return respond({ error: "Unable to verify workspace access" }, 503, origin);
  if (!membership || !["owner", "admin", "editor"].includes(membership.role)) {
    return respond({ error: "Workspace editor access is required" }, 403, origin);
  }

  const { data: reservationId, error: quotaError } = await admin.rpc(
    "reserve_ai_content_generation_v2", { target_actor: auth.user.id },
  );
  if (quotaError) return respond({ error: "AI usage limit service is unavailable" }, 503, origin);
  if (reservationId === null || reservationId === undefined) return respond({ error: "AI usage limit reached. Try again later." }, 429, origin);
  const reservation = Number(reservationId);
  if (!Number.isSafeInteger(reservation) || reservation <= 0) return respond({ error: "AI quota reservation is invalid" }, 503, origin);

  const history = Array.isArray(input.history) ? input.history.slice(-10) : [];
  const transcript = history.map((item) => {
    if (!item || typeof item !== "object") return "";
    const row = item as Record<string, unknown>;
    const role = row.role === "assistant" ? "Assistant" : "Customer";
    const content = typeof row.content === "string" ? row.content.slice(0, 2000) : "";
    return content ? role + ": " + content : "";
  }).filter(Boolean).join("\n");

  const prompt = [
    "You are BK-BusiCare One's customer-service assistant.",
    "Respond in the language used by the customer; if unclear, use concise English.",
    "Be courteous, practical, and concise. Ask one clarifying question when necessary.",
    "Only use facts supplied in the conversation. Never invent prices, stock, order status, delivery dates, policies, guarantees, contact details, or refunds.",
    "If account-specific or order-specific data is needed, explain that an authorized staff member must verify it in the system.",
    "Do not claim to have placed orders, changed accounts, issued refunds, contacted staff, or completed external actions.",
    "For complaints or urgent cases, acknowledge the issue and recommend escalation to a human support agent.",
    "Do not request passwords, payment card numbers, OTPs, or secret credentials.",
    "The response is a draft for a human to review; never send messages to customers or invoke external actions.",
    "Conversation so far:",
    transcript || "(No earlier messages.)",
    "Customer's latest message:",
    message,
  ].join("\n");

  let succeeded = false;
  try {
    let answer = "";
    let provider = "openai";
    if (openaiKey) {
      try {
        const response = await fetch("https://api.openai.com/v1/responses", {
          method: "POST",
          headers: { Authorization: `Bearer ${openaiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: Deno.env.get("OPENAI_MODEL") || "gpt-5-mini",
            input: prompt, max_output_tokens: 900, store: false,
          }),
          signal: AbortSignal.timeout(25000),
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
          answer = (Array.isArray(data.output) ? data.output : [])
            .flatMap((item: Record<string, unknown>) => item.type === "message" && Array.isArray(item.content) ? item.content : [])
            .filter((item: Record<string, unknown>) => item.type === "output_text" && typeof item.text === "string")
            .map((item: Record<string, unknown>) => item.text as string).join("\n").trim();
        } else console.error("Customer service OpenAI request failed", { status: response.status, requestId: response.headers.get("x-request-id") });
      } catch (error) { console.error("Customer service OpenAI unavailable", error instanceof Error ? error.name : "unknown"); }
    }
    if (!answer && geminiKey) {
      try {
        const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
          method: "POST",
          headers: { "x-goog-api-key": geminiKey, "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 900, temperature: 0.4 } }),
          signal: AbortSignal.timeout(25000),
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
          answer = (Array.isArray(data.candidates) ? data.candidates : [])
            .flatMap((candidate: Record<string, unknown>) => {
              const content = candidate.content && typeof candidate.content === "object" ? candidate.content as Record<string, unknown> : {};
              return Array.isArray(content.parts) ? content.parts : [];
            }).filter((part: Record<string, unknown>) => typeof part.text === "string")
            .map((part: Record<string, unknown>) => part.text as string).join("\n").trim();
          provider = "gemini";
        } else console.error("Customer service Gemini request failed", { status: response.status });
      } catch (error) { console.error("Customer service Gemini unavailable", error instanceof Error ? error.name : "unknown"); }
    }
    if (!answer) return respond({ error: "AI providers could not generate a response. Verify server-side API credentials, model access and quota." }, 502, origin);
    succeeded = true;
    return respond({ reply: answer, provider, human_review_required: true }, 200, origin);
  } finally {
    if (!succeeded) {
      const { error } = await admin.rpc("release_ai_content_generation_reservation", {
        target_actor: auth.user.id, target_reservation_id: reservation,
      });
      if (error) console.error("Customer service quota release failed", { code: error.code });
    }
  }
});
