export const allowedPlatforms = new Set([
  "Facebook",
  "Instagram",
  "TikTok",
  "LinkedIn",
  "YouTube",
]);

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type AssistantInput = {
  workspaceId: string;
  topic: string;
  platform: string;
  audience: string;
  objective: string;
  offer: string;
};

export type AssistantInputResult =
  | { ok: true; value: AssistantInput }
  | { ok: false; error: string };

export function parseAssistantInput(payload: unknown): AssistantInputResult {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, error: "Invalid request" };
  }
  const input = payload as Record<string, unknown>;
  const workspaceId = typeof input.workspace_id === "string" ? input.workspace_id : "";
  const topic = typeof input.topic === "string" ? input.topic.trim() : "";
  const platform = typeof input.platform === "string" ? input.platform : "";
  if (!uuidPattern.test(workspaceId)) {
    return { ok: false, error: "A valid workspace_id is required" };
  }
  if (!topic || topic.length > 500 || !allowedPlatforms.has(platform)) {
    return { ok: false, error: "Provide a topic (max 500 characters) and a supported platform" };
  }
  return {
    ok: true,
    value: {
      workspaceId,
      topic,
      platform,
      audience: typeof input.audience === "string" ? input.audience.trim().slice(0, 240) : "General audience",
      objective: typeof input.objective === "string" ? input.objective.trim().slice(0, 240) : "Useful, accurate engagement",
      offer: typeof input.offer === "string" ? input.offer.trim().slice(0, 300) : "",
    },
  };
}