export type VideoProvider = "google_gemini" | "google_veo";
export type VideoRequest = {
  workspaceId: string;
  provider: VideoProvider;
  model: string;
  prompt: string;
  mode: "Text-to-Video";
  durationSeconds: number;
  aspectRatio: "16:9" | "9:16";
  resolution: string;
  idempotencyKey: string;
  paidGenerationAcknowledged: boolean;
};

export type ValidationResult =
  | { ok: true; value: VideoRequest }
  | { ok: false; error: string; code: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function validateVideoRequest(input: unknown): ValidationResult {
  if (!isRecord(input)) {
    return { ok: false, code: "invalid_body", error: "A JSON object is required." };
  }

  const workspaceId = input.workspace_id;
  const provider = input.provider;
  const model = input.model;
  const prompt = input.prompt;
  const mode = input.mode ?? "Text-to-Video";
  const rawDurationSeconds = input.duration_seconds ?? 10;
  if (typeof rawDurationSeconds !== "number" || !Number.isInteger(rawDurationSeconds)) {
    return { ok: false, code: "invalid_duration", error: "Video duration must be a whole number of seconds." };
  }
  const durationSeconds = rawDurationSeconds;
  const aspectRatio = input.aspect_ratio ?? "9:16";
  const resolution = input.resolution ?? "720p";
  const idempotencyKey = input.idempotency_key;
  const paidGenerationAcknowledged = input.paid_generation_acknowledged === true;

  if (typeof workspaceId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workspaceId)) {
    return { ok: false, code: "invalid_workspace", error: "A valid workspace ID is required." };
  }
  if (provider !== "google_gemini" && provider !== "google_veo") {
    return { ok: false, code: "provider_not_supported", error: "This server currently supports Google Gemini Omni and Google Veo only." };
  }
  if (typeof model !== "string") {
    return { ok: false, code: "invalid_model", error: "A supported provider model is required." };
  }
  if (typeof prompt !== "string" || prompt.trim().length < 8 || prompt.length > 8000) {
    return { ok: false, code: "invalid_prompt", error: "The prompt must contain 8–8000 characters." };
  }
  if (mode !== "Text-to-Video") {
    return { ok: false, code: "mode_not_supported", error: "Live generation currently supports Text-to-Video only. Other workflows remain available in local planning mode." };
  }
  if (aspectRatio !== "16:9" && aspectRatio !== "9:16") {
    return { ok: false, code: "invalid_aspect_ratio", error: "Aspect ratio must be 16:9 or 9:16." };
  }
  if (typeof resolution !== "string") {
    return { ok: false, code: "invalid_resolution", error: "A supported video resolution is required." };
  }
  if (typeof idempotencyKey !== "string" ||
      idempotencyKey.length < 8 || idempotencyKey.length > 128 ||
      !/^[A-Za-z0-9._:-]+$/.test(idempotencyKey)) {
    return { ok: false, code: "invalid_idempotency_key", error: "A unique idempotency key of 8–128 safe characters is required." };
  }

  if (provider === "google_gemini") {
    if (model !== "gemini-omni-1.2-flash") {
      return { ok: false, code: "invalid_model", error: "The selected Gemini model is not supported by this generation route." };
    }
    if (durationSeconds < 3 || durationSeconds > 15) {
      return { ok: false, code: "invalid_duration", error: "Gemini Omni 1.2 supports 3–15 second clips." };
    }
    if (!["360p", "720p", "1080p", "4k"].includes(resolution)) {
      return { ok: false, code: "invalid_resolution", error: "Gemini Omni 1.2 supports 360p, 720p, 1080p or 4K." };
    }
  } else {
    if (!["veo-3.1-generate-001", "veo-3.1-fast-generate-001"].includes(model)) {
      return { ok: false, code: "invalid_model", error: "The selected Veo model is not supported by this generation route." };
    }
    if (![4, 6, 8].includes(durationSeconds)) {
      return { ok: false, code: "invalid_duration", error: "Veo 3.1 supports 4, 6 or 8 second clips." };
    }
    if (!["720p", "1080p"].includes(resolution)) {
      return { ok: false, code: "invalid_resolution", error: "This Veo route supports 720p or 1080p output." };
    }
  }

  return {
    ok: true,
    value: {
      workspaceId,
      provider,
      model,
      prompt: prompt.trim(),
      mode: "Text-to-Video",
      durationSeconds,
      aspectRatio,
      resolution,
      idempotencyKey,
      paidGenerationAcknowledged,
    },
  };
}
