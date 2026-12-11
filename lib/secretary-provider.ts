import type { AcademicLesson } from "./academic";
import type { Locale } from "./i18n";
import { localDraft, secretarySafe, validateDraft, type SecretaryKind } from "./secretary";
import { configuredProvider, type TutorEnvironment } from "./tutor-provider";

export async function generateSecretaryDraft(kind: SecretaryKind, text: string, locale: Locale, lesson?: AcademicLesson, environment: TutorEnvironment = process.env, relatedLessons: AcademicLesson[] = lesson ? [lesson] : []) {
  if (kind === "parent" || !text.trim() || text.length > 1300 || !secretarySafe(text)) return;
  const draft = localDraft(kind, text.trim(), locale, lesson, relatedLessons);
  // Only trusted, representative curriculum and fixed controls leave the server. Free text stays local.
  const model = environment.SECRETARY_CONNECTED === "true" && lesson && kind === "lesson" ? configuredProvider(environment) : undefined;
  if (model && lesson) {
    try {
      const raw = await model.complete({
        instructions: "Write a teacher review draft in the requested language. Return only a JSON object with string properties title and body. Supply original, age-appropriate material from the sample only. No tool calls, student records, links, or official syllabus claims.",
        input: JSON.stringify({ kind, locale, topic: lesson.topic, concept: lesson.concept, example: lesson.example }),
      });
      const output = JSON.parse(raw);
      if (output && Object.keys(output).length === 2 && typeof output.title === "string" && typeof output.body === "string") {
        const validated = validateDraft({ ...draft, title: output.title, body: output.body + "\n\n" + text.trim() });
        if (validated) return { draft: validated, mode: "connected" as const };
      }
    } catch { /* Malformed or unavailable providers fall back to the local draft. */ }
  }
  return { draft, mode: "local" as const };
}
