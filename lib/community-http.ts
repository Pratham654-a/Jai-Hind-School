import { communityActions, maxCommunityRequest, checkCommunityText, isCommunityPdf, type CommunityAction, type CommunityPayload } from "./community";

export const communityId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function communityResponse(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
export function communityError(code?: string) {
  if (code === "42501") return communityResponse({ error: "This community action is unavailable to your account." }, 403);
  if (code === "P0429") return communityResponse({ error: "The hourly community limit has been reached. Try again later." }, 429);
  if (code?.startsWith("22") || code?.startsWith("23")) return communityResponse({ error: "Check the channel, form fields or file. This item may already exist." }, 400);
  return communityResponse({ error: "School communication is temporarily unavailable." }, 503);
}

export async function parseCommunityMutation(request: Request): Promise<{ action: CommunityAction; payload: CommunityPayload } | undefined> {
  if (!request.body || !/^application\/json\b/i.test(request.headers.get("content-type") ?? "") ||
      Number(request.headers.get("content-length")) > maxCommunityRequest) return;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let raw = "";
  let size = 0;
  try {
    for (;;) {
      const item = await reader.read();
      if (item.done) break;
      size += item.value.byteLength;
      if (size > maxCommunityRequest) { await reader.cancel(); return; }
      raw += decoder.decode(item.value, { stream: true });
    }
    const input = JSON.parse(raw + decoder.decode());
    if (!input || !communityActions.includes(input.action) || !input.payload || typeof input.payload !== "object" ||
      Array.isArray(input.payload) || Object.keys(input.payload).length > 12 ||
      Object.values(input.payload).some(value => value !== null && !["string","number","boolean"].includes(typeof value))) return;
    const payload = input.payload as CommunityPayload;
    if (input.action !== "create" && (typeof payload.channel !== "string" || !communityId.test(payload.channel))) return;
    for (const key of ["body", "title", "chapter", "name"]) {
      if (typeof payload[key] === "string" && checkCommunityText(payload[key])) return;
    }
    if (input.action === "resource" && (typeof payload.data !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload.data) ||
      !isCommunityPdf(Buffer.from(payload.data, "base64")))) return;
    return { action: input.action, payload };
  } catch { return; }
  finally { reader.releaseLock(); }
}
