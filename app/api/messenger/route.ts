import { getSchoolIdentity } from "@/lib/school-auth";
import { communityError, communityResponse } from "@/lib/community-http";
import { checkCommunityText } from "@/lib/community";
import type { Format } from "@/lib/messenger";

const invalid = () => communityResponse({ error: "Invalid messenger request." }, 400);
async function parse(request: Request) {
  if (!request.body || !/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) return;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.length;
      if (size > 1450000) { await reader.cancel(); return; }
      chunks.push(chunk.value);
    }
    const { op, args } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (typeof op !== "string" || !args || typeof args !== "object" || Array.isArray(args) ||
      Object.keys(args).length > 8 || Object.values(args).some(v => v !== null && !["boolean","string"].includes(typeof v)) ||
      (["send","edit"].includes(op) && (typeof args.body !== "string" || checkCommunityText(args.body)))) return;
    return { op, args };
  } catch { return; }
  finally { reader.releaseLock(); }
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
    (origin && origin !== (process.env.SCHOOL_APP_ORIGIN || new URL(request.url).origin)))
    return communityResponse({ error: "Use the school workspace." }, 403);
  const identity = await getSchoolIdentity(true);
  if (identity.status !== "authenticated") return communityResponse({ error: "School sign-in required." }, 401);
  const input = await parse(request);
  if (!input) return invalid();
  const { data, error } = await identity.client.rpc("messenger", input);
  if (error) return communityError(error.code);
  if (input.op !== "download") return communityResponse(data);
  const format: Format = data.format;
  return new Response(Buffer.from(data.data, "base64"), { headers: {
    "Content-Disposition": `attachment; filename="school-file.${format}"`,
    "Content-Type": "application/octet-stream", "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox",
  } });
}
