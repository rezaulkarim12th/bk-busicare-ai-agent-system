import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { validateVideoRequest, type VideoRequest } from "./validation.ts";

const VIDEO_BUCKET = "video-outputs-private";
const MAX_BODY_BYTES = 90_000;
const MAX_VIDEO_BYTES = 180 * 1024 * 1024;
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
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });

async function readLimitedBody(req: Request): Promise<string | null> {
  const reader = req.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    total += part.value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(part.value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(bytes);
}

function getSecretKey(): string | null {
  const secretKeysRaw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (secretKeysRaw) {
    try {
      const keys = JSON.parse(secretKeysRaw);
      if (typeof keys.default === "string") return keys.default;
    } catch {
      return null;
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? null;
}

function getPublishableKey(): string | null {
  const publicKeysRaw = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  if (publicKeysRaw) {
    try {
      const keys = JSON.parse(publicKeysRaw);
      if (typeof keys.default === "string") return keys.default;
    } catch {
      return null;
    }
  }
  return Deno.env.get("SUPABASE_ANON_KEY") ?? null;
}

type GoogleServiceAccount = {
  client_email: string;
  private_key: string;
};
let googleTokenCache: { token: string; expiresAt: number } | null = null;

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

async function getGoogleAccessToken(): Promise<string> {
  if (googleTokenCache && googleTokenCache.expiresAt > Date.now() + 60_000) {
    return googleTokenCache.token;
  }

  const rawAccount = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON");
  if (!rawAccount) throw new Error("google_credentials_missing");
  let account: GoogleServiceAccount;
  try {
    account = JSON.parse(rawAccount);
  } catch {
    throw new Error("google_credentials_invalid");
  }
  if (typeof account.client_email !== "string" || typeof account.private_key !== "string") {
    throw new Error("google_credentials_invalid");
  }

  const tokenUri = "https://oauth2.googleapis.com/token";
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(new TextEncoder().encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const payload = base64Url(new TextEncoder().encode(JSON.stringify({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/cloud-platform",
    aud: tokenUri,
    iat: now,
    exp: now + 3600,
  })));
  const signingInput = header + "." + payload;
  const pem = account.private_key
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s/g, "");
  let binary: string;
  try {
    binary = atob(pem);
  } catch {
    throw new Error("google_private_key_invalid");
  }
  const keyBytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    keyBytes,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    new TextEncoder().encode(signingInput),
  ));
  const assertion = signingInput + "." + base64Url(signature);
  const response = await fetch(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || typeof result.access_token !== "string") {
    console.error("Google OAuth token exchange failed", { status: response.status });
    throw new Error("google_auth_failed");
  }
  const lifetime = typeof result.expires_in === "number" ? result.expires_in : 3600;
  googleTokenCache = {
    token: result.access_token,
    expiresAt: Date.now() + lifetime * 1000,
  };
  return result.access_token;
}

function requiredGoogleConfig() {
  const projectId = Deno.env.get("GOOGLE_CLOUD_PROJECT_ID");
  const outputBucket = Deno.env.get("GOOGLE_CLOUD_OUTPUT_BUCKET");
  const account = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON");
  if (!projectId || !outputBucket || !account) return null;
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId)) return null;
  if (!/^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/.test(outputBucket)) return null;
  return { projectId, outputBucket };
}

function safeProviderErrorCode(error: unknown): string {
  if (error instanceof Error && /^[a-z0-9_]{3,60}$/.test(error.message)) {
    return error.message;
  }
  return "provider_request_failed";
}

async function startGoogleGeneration(
  request: VideoRequest,
  jobId: string,
  config: { projectId: string; outputBucket: string },
  accessToken: string,
): Promise<string> {
  const outputUri = "gs://" + config.outputBucket + "/bk-busicare-one/" +
    request.workspaceId + "/" + jobId + "/";

  let url: string;
  let body: Record<string, unknown>;
  if (request.provider === "google_gemini") {
    url = "https://aiplatform.googleapis.com/v1beta1/projects/" +
      config.projectId + "/locations/global/interactions";
    body = {
      model: request.model,
      background: true,
      input: [{ type: "text", text: request.prompt }],
      response_format: [{
        type: "video",
        delivery: "uri",
        gcs_uri: outputUri,
        aspect_ratio: request.aspectRatio,
        resolution: request.resolution,
        duration: request.durationSeconds + "s",
      }],
      generation_config: { video_config: { task: "text_to_video" } },
    };
  } else {
    url = "https://us-central1-aiplatform.googleapis.com/v1/projects/" +
      config.projectId + "/locations/us-central1/publishers/google/models/" +
      request.model + ":predictLongRunning";
    body = {
      instances: [{ prompt: request.prompt }],
      parameters: {
        aspectRatio: request.aspectRatio,
        durationSeconds: request.durationSeconds,
        storageUri: outputUri,
        sampleCount: 1,
        resolution: request.resolution,
        personGeneration: "allow_adult",
      },
    };
  }

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Google video submission failed", {
      provider: request.provider,
      status: response.status,
    });
    throw new Error("google_submission_rejected");
  }
  const taskId = request.provider === "google_gemini" ? result.id : result.name;
  if (typeof taskId !== "string" || taskId.length < 6 || taskId.length > 2048) {
    throw new Error("google_task_id_missing");
  }
  return taskId;
}

async function pollGoogleGeneration(
  job: Record<string, unknown>,
  config: { projectId: string; outputBucket: string },
  accessToken: string,
): Promise<{ status: "processing" | "failed" | "succeeded"; gcsUri?: string }> {
  const provider = job.provider;
  const model = job.model;
  const taskId = job.provider_task_id;
  if (typeof model !== "string" || typeof taskId !== "string") {
    throw new Error("provider_task_missing");
  }

  let response: Response;
  if (provider === "google_gemini") {
    const url = "https://aiplatform.googleapis.com/v1beta1/projects/" +
      config.projectId + "/locations/global/interactions/" + encodeURIComponent(taskId);
    response = await fetch(url, {
      headers: { Authorization: "Bearer " + accessToken },
      signal: AbortSignal.timeout(25_000),
    });
  } else if (provider === "google_veo") {
    const url = "https://us-central1-aiplatform.googleapis.com/v1/projects/" +
      config.projectId + "/locations/us-central1/publishers/google/models/" +
      model + ":fetchPredictOperation";
    response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + accessToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ operationName: taskId }),
      signal: AbortSignal.timeout(25_000),
    });
  } else {
    throw new Error("provider_not_supported");
  }

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Google video status request failed", {
      provider,
      status: response.status,
    });
    throw new Error("google_status_failed");
  }

  if (provider === "google_gemini") {
    if (result.status === "failed" || result.error) {
      return { status: "failed" };
    }
    if (result.status !== "completed") return { status: "processing" };
    const steps = Array.isArray(result.steps) ? result.steps : [];
    for (const step of steps) {
      if (!step || typeof step !== "object") continue;
      const content = Array.isArray((step as Record<string, unknown>).content)
        ? (step as Record<string, unknown>).content as Record<string, unknown>[]
        : [];
      const video = content.find((item) =>
        item && item.type === "video" && typeof item.uri === "string"
      );
      if (video && typeof video.uri === "string") {
        return { status: "succeeded", gcsUri: video.uri };
      }
    }
    throw new Error("google_output_missing");
  }

  if (result.error) return { status: "failed" };
  if (result.done !== true) return { status: "processing" };
  const videos = result.response && Array.isArray(result.response.videos)
    ? result.response.videos as Record<string, unknown>[]
    : [];
  const uri = videos.find((item) => typeof item.gcsUri === "string")?.gcsUri;
  if (typeof uri !== "string") throw new Error("google_output_missing");
  return { status: "succeeded", gcsUri: uri };
}

async function copyGoogleOutputToPrivateStorage(
  gcsUri: string,
  outputBucket: string,
  outputPath: string,
  admin: SupabaseClient<any, "public", "public", any, any>,
  accessToken: string,
): Promise<string> {
  const prefix = "gs://" + outputBucket + "/";
  if (!gcsUri.startsWith(prefix)) throw new Error("google_output_bucket_mismatch");
  const objectName = gcsUri.slice(prefix.length);
  if (!objectName || objectName.includes("..")) throw new Error("google_output_path_invalid");

  const downloadUrl = "https://storage.googleapis.com/storage/v1/b/" +
    outputBucket + "/o/" + encodeURIComponent(objectName) + "?alt=media";
  const response = await fetch(downloadUrl, {
    headers: { Authorization: "Bearer " + accessToken },
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    console.error("Google video download failed", { status: response.status });
    throw new Error("google_output_download_failed");
  }
  const declaredLength = Number(response.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_VIDEO_BYTES) throw new Error("video_output_too_large");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_VIDEO_BYTES) {
    throw new Error("video_output_size_invalid");
  }

  const { error } = await admin.storage.from(VIDEO_BUCKET).upload(
    outputPath,
    new Blob([bytes], { type: "video/mp4" }),
    { contentType: "video/mp4", cacheControl: "3600", upsert: true },
  );
  if (error) {
    console.error("Private video upload failed", { message: error.message });
    throw new Error("private_storage_upload_failed");
  }
  return outputPath;
}

async function makeSignedOutputUrl(
  admin: SupabaseClient<any, "public", "public", any, any>,
  path: string,
): Promise<string> {
  const { data, error } = await admin.storage.from(VIDEO_BUCKET).createSignedUrl(path, 600);
  if (error || !data?.signedUrl) throw new Error("signed_output_url_failed");
  return data.signedUrl;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  if (req.method === "OPTIONS") {
    if (origin && !allowedOrigins.has(origin)) {
      return new Response(null, { status: 403, headers: { Vary: "Origin" } });
    }
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405, origin);
  if (origin && !allowedOrigins.has(origin)) return respond({ error: "Origin not allowed" }, 403, origin);

  const token = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(.+)$/i)?.[1];
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = getPublishableKey();
  const secretKey = getSecretKey();
  if (!token || !supabaseUrl || !publishableKey || !secretKey) {
    return respond({ error: "Server authentication is not configured." }, 503, origin);
  }

  const userClient = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user) return respond({ error: "Invalid session." }, 401, origin);

  const rawLength = Number(req.headers.get("content-length") ?? "0");
  if (rawLength > MAX_BODY_BYTES) return respond({ error: "Request too large." }, 413, origin);
  let rawBody: string | null;
  try {
    rawBody = await readLimitedBody(req);
  } catch {
    return respond({ error: "Unable to read request body." }, 400, origin);
  }
  if (rawBody === null) return respond({ error: "Request too large." }, 413, origin);

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return respond({ error: "Invalid JSON." }, 400, origin);
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return respond({ error: "A JSON object is required." }, 400, origin);
  }
  const input = payload as Record<string, unknown>;
  const action = input.action;
  if (action === "readiness") {
    const config = requiredGoogleConfig();
    const { data: bucket, error: bucketError } = await admin.storage.getBucket(VIDEO_BUCKET);
    const privateStorageReady = !bucketError && bucket?.public === false;
    const googleCredentialsConfigured = config !== null;
    const generationEnabled = Deno.env.get("VIDEO_GENERATION_ENABLED") === "true";
    return respond({
      live_enabled: generationEnabled && googleCredentialsConfigured && privateStorageReady,
      generation_enabled: generationEnabled,
      google_credentials_configured: googleCredentialsConfigured,
      private_storage_ready: privateStorageReady,
      supported_routes: ["google_gemini", "google_veo"],
      message: generationEnabled && googleCredentialsConfigured && privateStorageReady
        ? "Server configuration is present. Provider entitlement, IAM permissions and charges still require an authorized smoke test."
        : "Live generation remains disabled until Google server credentials, private storage and the explicit server feature flag are configured.",
    }, 200, origin);
  }

  const workspaceId = input.workspace_id;
  if (action !== "create" && action !== "status") {
    return respond({ error: "Action must be readiness, create or status." }, 400, origin);
  }
  if (typeof workspaceId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workspaceId)) {
    return respond({ error: "A valid workspace ID is required." }, 400, origin);
  }

  const { data: membership, error: membershipError } = await admin
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", authData.user.id)
    .maybeSingle();
  if (membershipError) {
    console.error("Video workspace membership lookup failed", { code: membershipError.code });
    return respond({ error: "Unable to verify workspace access." }, 503, origin);
  }
  if (!membership) return respond({ error: "Workspace membership is required." }, 403, origin);

  if (action === "create") {
    const validation = validateVideoRequest(payload);
    if (!validation.ok) {
      return respond({ error: validation.error, code: validation.code }, 400, origin);
    }
    if (!["owner", "admin", "editor"].includes(membership.role)) {
      return respond({ error: "Workspace owner, admin or editor permission is required." }, 403, origin);
    }
    if (!validation.value.paidGenerationAcknowledged) {
      return respond({ error: "A paid-generation cost acknowledgement is required.", code: "cost_ack_required" }, 400, origin);
    }
    if (Deno.env.get("VIDEO_GENERATION_ENABLED") !== "true") {
      return respond({
        error: "Live video generation is disabled until an authorized project account holder enables provider billing and server configuration.",
        code: "video_generation_disabled",
      }, 503, origin);
    }
    const config = requiredGoogleConfig();
    if (!config) {
      return respond({
        error: "Google service-account credentials, project ID and GCS output bucket are not configured on the server.",
        code: "google_server_config_missing",
      }, 503, origin);
    }

    const request = validation.value;
    const { data: existing, error: existingError } = await admin
      .from("video_generation_jobs")
      .select("id,status,provider,model,provider_task_id,output_object_path,created_at")
      .eq("workspace_id", request.workspaceId)
      .eq("created_by", authData.user.id)
      .eq("idempotency_key", request.idempotencyKey)
      .maybeSingle();
    if (existingError) {
      console.error("Video idempotency lookup failed", { code: existingError.code });
      return respond({ error: "Video job service is unavailable." }, 503, origin);
    }
    if (existing) {
      return respond({
        job: {
          id: existing.id,
          status: existing.status,
          provider: existing.provider,
          model: existing.model,
          created_at: existing.created_at,
          reused: true,
        },
      }, 200, origin);
    }

    const { data: job, error: insertError } = await admin
      .from("video_generation_jobs")
      .insert({
        workspace_id: request.workspaceId,
        created_by: authData.user.id,
        provider: request.provider,
        model: request.model,
        status: "queued",
        request: {
          prompt: request.prompt,
          mode: request.mode,
          duration_seconds: request.durationSeconds,
          aspect_ratio: request.aspectRatio,
          resolution: request.resolution,
        },
        idempotency_key: request.idempotencyKey,
      })
      .select("id,status,provider,model,created_at")
      .single();
    if (insertError || !job) {
      if (insertError?.code === "23505") {
        const { data: duplicate } = await admin
          .from("video_generation_jobs")
          .select("id,status,provider,model,created_at")
          .eq("workspace_id", request.workspaceId)
          .eq("created_by", authData.user.id)
          .eq("idempotency_key", request.idempotencyKey)
          .maybeSingle();
        if (duplicate) return respond({ job: { ...duplicate, reused: true } }, 200, origin);
      }
      console.error("Video job insert failed", { code: insertError?.code });
      return respond({ error: "Unable to create the video job." }, 503, origin);
    }

    try {
      const accessToken = await getGoogleAccessToken();
      const taskId = await startGoogleGeneration(request, job.id, config, accessToken);
      const { error: updateError } = await admin
        .from("video_generation_jobs")
        .update({ status: "submitted", provider_task_id: taskId, updated_at: new Date().toISOString() })
        .eq("id", job.id);
      if (updateError) throw new Error("video_job_update_failed");
      return respond({
        job: {
          id: job.id,
          status: "submitted",
          provider: request.provider,
          model: request.model,
          created_at: job.created_at,
        },
      }, 202, origin);
    } catch (error) {
      const errorCode = safeProviderErrorCode(error);
      await admin.from("video_generation_jobs").update({
        status: "failed",
        error_code: errorCode,
        error_message: "The provider request could not be submitted. No output file was created.",
        updated_at: new Date().toISOString(),
      }).eq("id", job.id);
      console.error("Video generation submission stopped", { code: errorCode });
      return respond({
        error: "The video provider could not accept the request.",
        code: errorCode,
        job_id: job.id,
      }, 502, origin);
    }
  }

  const jobId = input.job_id;
  if (typeof jobId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(jobId)) {
    return respond({ error: "A valid video job ID is required." }, 400, origin);
  }
  const { data: job, error: jobError } = await admin
    .from("video_generation_jobs")
    .select("id,workspace_id,created_by,provider,model,status,provider_task_id,output_object_path,error_code")
    .eq("id", jobId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (jobError) {
    console.error("Video job lookup failed", { code: jobError.code });
    return respond({ error: "Unable to read video job status." }, 503, origin);
  }
  if (!job) return respond({ error: "Video job was not found." }, 404, origin);
  if (job.status === "succeeded" && typeof job.output_object_path === "string") {
    try {
      const outputUrl = await makeSignedOutputUrl(admin, job.output_object_path);
      return respond({ job: { id: job.id, status: job.status, model: job.model }, output_url: outputUrl }, 200, origin);
    } catch (error) {
      console.error("Signed video URL creation failed", { code: safeProviderErrorCode(error) });
      return respond({ error: "Video is complete but its private download link could not be created." }, 503, origin);
    }
  }
  if (job.status === "failed" || job.status === "cancelled") {
    return respond({ job: { id: job.id, status: job.status, model: job.model, error_code: job.error_code } }, 200, origin);
  }
  if (!job.provider_task_id) {
    return respond({ job: { id: job.id, status: job.status, model: job.model } }, 200, origin);
  }
  const config = requiredGoogleConfig();
  if (!config) {
    return respond({ error: "Google provider credentials or output bucket are not configured.", code: "google_server_config_missing" }, 503, origin);
  }

  try {
    const accessToken = await getGoogleAccessToken();
    const result = await pollGoogleGeneration(job, config, accessToken);
    if (result.status === "processing") {
      await admin.from("video_generation_jobs").update({
        status: "processing",
        updated_at: new Date().toISOString(),
      }).eq("id", job.id);
      return respond({ job: { id: job.id, status: "processing", model: job.model } }, 200, origin);
    }
    if (result.status === "failed") {
      await admin.from("video_generation_jobs").update({
        status: "failed",
        error_code: "provider_generation_failed",
        error_message: "The provider could not complete this video job.",
        updated_at: new Date().toISOString(),
      }).eq("id", job.id);
      return respond({ job: { id: job.id, status: "failed", model: job.model, error_code: "provider_generation_failed" } }, 200, origin);
    }

    if (!result.gcsUri) throw new Error("google_output_missing");
    const outputPath = workspaceId + "/" + job.id + ".mp4";
    await copyGoogleOutputToPrivateStorage(result.gcsUri, config.outputBucket, outputPath, admin, accessToken);
    const { error: completeError } = await admin.from("video_generation_jobs")
      .update({
        status: "succeeded",
        output_object_path: outputPath,
        error_code: null,
        error_message: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id);
    if (completeError) throw new Error("video_job_complete_update_failed");
    const outputUrl = await makeSignedOutputUrl(admin, outputPath);
    return respond({ job: { id: job.id, status: "succeeded", model: job.model }, output_url: outputUrl }, 200, origin);
  } catch (error) {
    const errorCode = safeProviderErrorCode(error);
    console.error("Video job status could not be completed", { code: errorCode });
    return respond({ error: "Video job status or output transfer is temporarily unavailable.", code: errorCode }, 503, origin);
  }
});
