import { getLesson, grades, subjects, type Grade, type Subject } from "./catalog";

export type TutorRequest = { grade: Grade; subject: Subject; question: string };
export type TutorReply = { mode: "demo" | "ai"; reply: string };
export interface TutorProvider { answer(request: TutorRequest): Promise<TutorReply> }

export function parseTutorRequest(input: unknown): TutorRequest | undefined {
  if (typeof input !== "object" || input === null) return;
  const { grade, subject, question } = input as Partial<TutorRequest>;
  if (grade === undefined || !grades.includes(grade) || subject === undefined || !subjects.includes(subject) ||
    typeof question !== "string" || !question.trim() || question.length > 1000) return;
  return { grade, subject, question: question.trim() };
}

const demo: TutorProvider = {
  async answer({ grade, subject, question }) {
    const lesson = getLesson(grade, subject);
    let reply = `Here’s the key idea for ${lesson.title}: ${lesson.concept}`;
    if (/example|उदाहरण/i.test(question)) reply = lesson.example;
    else if (/hint|help|संकेत|मदत/i.test(question)) reply = `Hint: ${lesson.concept} Try applying that to this question: ${lesson.question}`;
    return { mode: "demo", reply };
  },
};

type TutorEnvironment = Record<string, string | undefined>;

export function getTutor(environment: TutorEnvironment = process.env): TutorProvider {
  const { TUTOR_PROVIDER, TUTOR_BASE_URL, TUTOR_MODEL, TUTOR_API_KEY } = environment;
  if (TUTOR_PROVIDER !== "openai-compatible" || !TUTOR_BASE_URL || !TUTOR_MODEL) return demo;
  return {
    async answer({ grade, subject, question }) {
      const lesson = getLesson(grade, subject);
      const response = await fetch(`${TUTOR_BASE_URL.replace(/\/+$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(TUTOR_API_KEY ? { Authorization: `Bearer ${TUTOR_API_KEY}` } : {}) },
        signal: AbortSignal.timeout(12_000),
        body: JSON.stringify({
          model: TUTOR_MODEL,
          max_tokens: 350,
          messages: [
            { role: "system", content: `You are a Maharashtra State Board study tutor. Keep explanations brief and age-appropriate. Give hints and worked examples. Class ${grade}, ${subject}: ${lesson.title}. ${lesson.concept}` },
            { role: "user", content: question },
          ],
        }),
      });
      if (!response.ok) throw new Error("Tutor provider failed");
      const data = await response.json();
      const reply: unknown = data.choices?.[0]?.message?.content;
      if (typeof reply !== "string" || !reply.trim()) throw new Error("Tutor provider returned an empty reply");
      return { mode: "ai", reply: reply.trim() };
    },
  };
}
