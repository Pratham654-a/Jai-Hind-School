import { getTutor, liveTutorAvailable, parseTutorRequest, tutorSafety } from "@/lib/tutor";

let liveWindowStart = 0;
let liveRequests = 0;
const limit = 32_000;

async function readPayload(request: Request): Promise<unknown> {
  if (!request.body || Number(request.headers.get("content-length")) > limit) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let raw = "";
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(raw + decoder.decode());
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); return null; }
      raw += decoder.decode(value, { stream: true });
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  const payload = parseTutorRequest(await readPayload(request));
  if (!payload) return Response.json({ error: "Choose a class and subject and enter a question of up to 1,000 characters." }, { status: 400 });
  const guidance = tutorSafety(payload.question, payload.locale);
  if (guidance) return Response.json(guidance);
  const live = payload.live && liveTutorAvailable();
  if (live) {
    const now = Date.now();
    if (now - liveWindowStart > 60_000) { liveWindowStart = now; liveRequests = 0; }
    if (liveRequests >= 12) return Response.json({ error: "Live tutor request limit reached. The built-in demo is available." }, { status: 429 });
    liveRequests++;
  }
  try {
    return Response.json(await getTutor(live ? process.env : {}).answer(payload));
  } catch {
    return Response.json({ error: "The configured tutor is temporarily unavailable." }, { status: 502 });
  }
}
