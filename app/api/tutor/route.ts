import { getTutor, liveTutorAvailable, parseTutorRequest } from "@/lib/tutor";
import { getSchoolIdentity } from "@/lib/school-auth";
import { runTutor } from "@/lib/tutor-service";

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
  const origin = request.headers.get("origin");
  const expectedOrigin = process.env.SCHOOL_APP_ORIGIN || new URL(request.url).origin;
  if (payload.live && (request.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== expectedOrigin))) {
    return Response.json({ error: "Use the school workspace to send a live request." }, { status: 403 });
  }
  return runTutor({
    payload,
    demo: getTutor({}),
    live: liveTutorAvailable() ? getTutor() : undefined,
    async authorize() {
      const identity = await getSchoolIdentity(true);
      if (identity.status === "unavailable") return "unavailable";
      if (identity.status !== "authenticated") return "unauthenticated";
      if (payload.academic) {
        const scope = await identity.client.rpc("can_use_academic_tutor", {
          p_grade: payload.grade, p_stream: payload.academic.stream, p_subject: payload.subject,
        });
        if (scope.error) return "unavailable";
        if (!scope.data) return "forbidden";
      } else if (identity.profile.role === "student") {
        const enrollment = await identity.client.from("academic_enrollments").select("combination_id")
          .eq("student_id", identity.profile.id).maybeSingle();
        if (enrollment.error) return "unavailable";
        if (enrollment.data) return "forbidden";
      }
      const reservation = await identity.client.rpc("reserve_school_tutor_request");
      if (reservation.error) return "unavailable";
      return reservation.data === true ? "granted" : "limited";
    },
    log(outcome) {
      console.info(JSON.stringify({ event: "school-tutor", outcome }));
    },
  });
}
