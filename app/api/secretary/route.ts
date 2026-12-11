import { generateSecretaryDraft } from "@/lib/secretary-provider";
import { communityError, communityId, communityResponse } from "@/lib/community-http";
import { getSchoolIdentity } from "@/lib/school-auth";
import { detectSecretaryKind, matchSecretaryLesson, secretaryKinds, secretaryLessons, secretarySafe, validateDraft, type SecretaryKind } from "@/lib/secretary";

async function boundedJson(request: Request): Promise<Record<string, unknown> | undefined> {
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "") || !request.body) return;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  try {
    for (;;) {
      const item = await reader.read();
      if (item.done) break;
      size += item.value.byteLength;
      if (size > 16_384) { await reader.cancel(); return; }
      text += decoder.decode(item.value, { stream: true });
    }
    const value: unknown = JSON.parse(text + decoder.decode());
    if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch { return; }
  finally { reader.releaseLock(); }
}

const uuid = (input: unknown) => typeof input === "string" && communityId.test(input) ? input : undefined;
const invalid = () => communityResponse({ error: "Review the action fields and remove personal details, links or unsafe instructions." }, 400);
const forbidden = () => communityResponse({ error: "This action is outside your assigned role or classroom." }, 403);

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      (origin && origin !== (process.env.SCHOOL_APP_ORIGIN || new URL(request.url).origin))) return forbidden();
  const identity = await getSchoolIdentity(true);
  if (identity.status !== "authenticated") return communityResponse({ error: "School sign-in required." }, 401);
  const { client, profile } = identity;
  const input = await boundedJson(request);
  if (!input) return invalid();
  if (input.operation === "submit") {
    if (profile.role !== "student") return forbidden();
    const assignment = uuid(input.assignment);
    if (!assignment || typeof input.response !== "string" || !input.response.trim() || input.response.length > 3000 || !secretarySafe(input.response)) return invalid();
    const { error } = await client.rpc("secretary_submit", { p_assignment: assignment, p_response: input.response });
    return error ? communityError(error.code) : communityResponse({ ok: true });
  }
  if (profile.role !== "teacher") return forbidden();
  const room = uuid(input.room);
  const id = uuid(input.id);
  if (input.operation === "reject") {
    if (!id) return invalid();
    const { error } = await client.rpc("secretary_action", { p_operation: "reject", p_id: id });
    return error ? communityError(error.code) : communityResponse({ ok: true });
  }
  if (!room) return invalid();
  if (input.operation === "evidence") {
    const student = uuid(input.student);
    if (!student || (input.period !== "weekly" && input.period !== "monthly")) return invalid();
    const { data, error } = await client.rpc("secretary_evidence", { p_room: room, p_student: student, p_period: input.period });
    return error ? communityError(error.code) : communityResponse(data);
  }
  const subject = typeof input.subject === "string" && input.subject.length <= 55 ? input.subject : "";
  const combination = uuid(input.combination) ?? "";
  if (input.operation === "generate") {
    const instruction = input.instruction;
    if (typeof instruction !== "string" || !instruction.trim() || instruction.length > 1300 || !secretarySafe(instruction)) return invalid();
    const kind = input.kind === "auto" ? detectSecretaryKind(instruction) : input.kind as SecretaryKind;
    if (!secretaryKinds.includes(kind) || kind === "parent") return invalid();
    const { error } = await client.rpc("secretary_reserve", { p_room: room, p_combination: combination || null, p_subject: subject });
    if (error) return communityError(error.code);
    const [{ data: classroom }, { data: offering }] = await Promise.all([
      client.from("classrooms").select("grade").eq("id", room).single(),
      combination ? client.from("academic_combinations").select("stream").eq("id", combination).single() : { data: null },
    ]);
    const availableLessons = classroom ? secretaryLessons(classroom.grade, offering?.stream ?? "General", subject) ?? [] : [];
    const lesson = availableLessons.find(item => item.id === input.lesson) ?? matchSecretaryLesson(instruction, availableLessons);
    const locale = input.locale === "mr" || input.locale === "hi" ? input.locale : "en";
    const result = await generateSecretaryDraft(kind, instruction, locale, lesson, process.env, availableLessons);
    return result ? communityResponse({ ...result, kind }) : invalid();
  }
  if (input.operation !== "propose" && input.operation !== "approve") return invalid();
  const draft = validateDraft(input.draft);
  if (!draft || (input.grade !== undefined && input.grade !== "" && (typeof input.grade !== "string" || !/^(?:\d{1,2}|100)$/.test(input.grade))) ||
      (input.operation === "approve" && !id) ||
      (input.operation === "propose" && !secretaryKinds.includes(input.kind as SecretaryKind))) return invalid();
  const payload = { ...draft, subject, combination, channel: uuid(input.channel) ?? "", student: uuid(input.student) ?? "",
    assignment: uuid(input.assignment) ?? "", grade: typeof input.grade === "string" && /^(?:\d{1,2}|100)$/.test(input.grade) ? input.grade : "",
    period: input.period === "monthly" ? "monthly" : "weekly" };
  const { data, error } = await client.rpc("secretary_action", { p_operation: input.operation, p_id: id ?? null,
    p_kind: input.operation === "propose" ? input.kind : null, p_room: room, p_payload: payload });
  return error ? communityError(error.code) : communityResponse({ id: data });
}
