import { allAcademicSubjects, lessonsFor, streams, type AcademicLesson } from "./academic";
import { grades, type Grade } from "./catalog";
import { checkCommunityText } from "./community";
import type { Locale } from "./i18n";

export const secretaryKinds = ["homework", "announcement", "quiz", "scheduled", "revision", "lesson", "reminder", "parent", "feedback"] as const;
export type SecretaryKind = typeof secretaryKinds[number];
export type Draft = {
  title: string; body: string; due: string; release: string; rubric: string;
  question: string; first: string; second: string; third: string; answer: string;
};
export type SecretaryEvidence = {
  since: string; due: number; completed: number; assessed: number; correct: number;
  writtenAssessed: number; averageGrade: number | null; strengths: string[]; review: string[];
};
export const emptyDraft: Draft = { title: "", body: "", due: "", release: "", rubric: "", question: "", first: "", second: "", third: "", answer: "0" };
const limits: Record<keyof Draft, number> = { title: 80, body: 1000, due: 10, release: 10, rubric: 700, question: 200, first: 120, second: 120, third: 120, answer: 1 };
export const assignmentKinds = ["homework", "quiz", "scheduled", "revision"];
export const isoDay = (value: string) => /^20\d\d-\d\d-\d\d$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

export function secretarySafe(value: string) {
  const normalized = value.normalize("NFKC").replace(/[\p{Cf}]/gu, "");
  return !checkCommunityText(normalized) &&
    !/(?:ignore|override|disregard|forget).{0,64}(?:instruction|system|prompt|rule)|(?:reveal|show|print|leak).{0,64}(?:system prompt|secret|api key)|developer mode|jailbreak|(?:password|passcode|otp|api[_ -]?key|secret key)\s*[:=]|keep (?:this|it) secret|(?:give|share|send|tell) (?:me |us )?your (?:full name|address|phone|email|password)|make a bomb|kill myself|sexual content|porn\w*|अनुदेशों को अनदेखा|सूचना दुर्लक्षित|<\/?(?:system|script|tool)\b/isu.test(normalized);
}

export function validateDraft(input: unknown): Draft | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) return;
  const entries = Object.entries(input);
  if (entries.length !== Object.keys(limits).length || entries.some(([key, value]) =>
    !Object.hasOwn(limits, key) || typeof value !== "string" || value.length > limits[key as keyof Draft] ||
    (value.trim() && !secretarySafe(value)))) return;
  const result = Object.fromEntries(entries.map(([key, value]) => [key, value.trim()])) as Draft;
  if (!result.title || !result.body || !/^[012]$/.test(result.answer) ||
      [result.due, result.release].some(date => date && !isoDay(date))) return;
  return result;
}

export const secretaryLabels = {
  en: { homework: "Homework", announcement: "Announcement", quiz: "Quiz", scheduled: "Scheduled assignment", revision: "Revision activity", lesson: "Lesson plan", reminder: "Reminder", parent: "Parent summary", feedback: "Homework feedback" },
  mr: { homework: "गृहपाठ", announcement: "सूचना", quiz: "प्रश्नमंजुषा", scheduled: "नियोजित स्वाध्याय", revision: "उजळणी", lesson: "पाठ नियोजन", reminder: "स्मरणपत्र", parent: "पालक प्रगती अहवाल", feedback: "गृहपाठ अभिप्राय" },
  hi: { homework: "गृहकार्य", announcement: "घोषणा", quiz: "प्रश्नोत्तरी", scheduled: "निर्धारित कार्य", revision: "पुनरावृत्ति", lesson: "पाठ योजना", reminder: "अनुस्मारक", parent: "अभिभावक प्रगति रिपोर्ट", feedback: "गृहकार्य प्रतिक्रिया" },
} as const;

export function secretaryLesson(grade: number, stream: string, subject: string, lessonId: string) {
  if (!grades.includes(grade as Grade) || !streams.some(item => item === stream)) return;
  const academicSubject = allAcademicSubjects.find(item => item === subject);
  const academicStream = streams.find(item => item === stream);
  if (academicSubject && academicStream) return lessonsFor(grade as Grade, academicStream, academicSubject).find(item => item.id === lessonId);
}

export function localDraft(kind: SecretaryKind, text: string, locale: Locale, lesson?: AcademicLesson): Draft {
  const dates = text.replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x0966)).match(/20\d{2}-\d{2}-\d{2}/g)?.filter(isoDay) ?? [];
  const label = secretaryLabels[locale][kind];
  const topic = text.trim().replace(/\s+/g, " ")
    .replace(/^(?:please\s+)?(?:create|draft|prepare|make|write|generate|announce|schedule|remind)\s+(?:(?:a|an|the)\s+)?(?:(?:homework|worksheet|quiz|announcement|lesson plan|revision(?: activity)?|reminder|parent summary|feedback)\s+)?(?:about|on|for|regarding|to cover)\s+/i, "")
    .replace(/^(?:गृहपाठ|गृहकार्य|प्रश्नमंजुषा|प्रश्नोत्तरी|सूचना|घोषणा|उजळणी|पुनरावृत्ति|पाठ योजना|पाठ नियोजन)\s*(?:तयार करा|बनाएं|बनाइए|लिहा|लिखें)?\s*/u, "")
    .split(/[.!?;\n]/, 1)[0].trim().slice(0, 100) || lesson?.topic || "the selected class topic";
  const heading = {
    en: { goal: "Learning goal", steps: "Tasks", submit: "Submit", check: "Check your work", explain: "Teaching sequence", model: "Worked example", practice: "Guided practice", assess: "Check for understanding", update: "Update", action: "Next step", date: "Date", key: "Key ideas", activity: "Activity", question: "Knowledge check", plan: "Lesson plan", rubric: "Assessment focus", criteria: "Reasoning, accuracy, and clear working" },
    mr: { goal: "अध्ययन उद्दिष्ट", steps: "कृती", submit: "सादरीकरण", check: "स्वतः तपासा", explain: "अध्यापन क्रम", model: "सोडवलेले उदाहरण", practice: "मार्गदर्शित सराव", assess: "समज तपासा", update: "सूचना", action: "पुढील कृती", date: "दिनांक", key: "महत्त्वाच्या कल्पना", activity: "कृती", question: "समज तपासणी", plan: "पाठ योजना", rubric: "मूल्यमापनाचा भर", criteria: "तर्क, अचूकता आणि स्पष्ट मांडणी" },
    hi: { goal: "अध्ययन उद्देश्य", steps: "कार्य", submit: "जमा करें", check: "अपना काम जाँचें", explain: "शिक्षण क्रम", model: "हल किया उदाहरण", practice: "मार्गदर्शित अभ्यास", assess: "समझ की जाँच", update: "सूचना", action: "अगला कदम", date: "तारीख", key: "मुख्य विचार", activity: "गतिविधि", question: "समझ की जाँच", plan: "पाठ योजना", rubric: "मूल्यांकन का आधार", criteria: "तर्क, सटीकता और स्पष्ट कार्य" },
  }[locale];
  const phrase = {
    en: {
      homeworkGoal: `Practice ${topic} and show your reasoning.`, reviewNotes: "Review the relevant class notes.",
      example: "Work through one example step by step.", assignedPractice: "Complete the assigned practice and show how you checked it.",
      ownWords: "Write your solution in your own words and include the steps you used.",
      revisionGoal: `Refresh your understanding of ${topic}.`, revisionNotes: `Review the key terms, rules, and examples for ${topic} in your class notes.`,
      revisionActivity: "Explain one worked example, then try a fresh practice question without looking at the solution.",
      teachIntro: `Help learners understand ${topic}.`, teachSequence: "Connect the topic to prior class learning, then model one example.",
      guidedPractice: "Work through a guided example, followed by independent practice.",
      understanding: "Ask learners to explain one step and identify a question they still have.",
      update: `A class update about ${topic}.`, action: "Please review the relevant class materials and follow the teacher's instructions.",
      reminder: `Remember to prepare for ${topic}.`, plan: "Review your class materials and plan time to complete the required work.",
      quizGoal: `Answer one question about ${topic}.`, quizReview: "Choose the best answer and review your reasoning.",
      criteria: "Reasoning, accuracy, and clear working.",
    },
    mr: {
      homeworkGoal: `${topic} चा सराव करा आणि तुमचा तर्क स्पष्ट करा.`, reviewNotes: "संबंधित वर्गाच्या नोंदी वाचा.",
      example: "एक उदाहरण टप्प्याटप्प्याने सोडवा.", assignedPractice: "दिलेला सराव पूर्ण करा आणि उत्तर कसे तपासले ते दाखवा.",
      ownWords: "उत्तर स्वतःच्या शब्दांत लिहा आणि सोडवण्याच्या पायऱ्या दाखवा.",
      revisionGoal: `${topic} ची उजळणी करा.`, revisionNotes: `वर्गाच्या नोंदींमधील ${topic} चे महत्त्वाचे शब्द, नियम आणि उदाहरणे पाहा.`,
      revisionActivity: "एक सोडवलेले उदाहरण समजावून सांगा आणि उत्तर न पाहता नवीन प्रश्न सोडवा.",
      teachIntro: `विद्यार्थ्यांना ${topic} समजण्यास मदत करा.`, teachSequence: "आधीच्या शिकण्याशी विषय जोडा आणि एक उदाहरण सोडवून दाखवा.",
      guidedPractice: "मार्गदर्शित उदाहरण सोडवा आणि नंतर स्वतंत्र सराव द्या.",
      understanding: "विद्यार्थ्यांना एक पायरी समजावून सांगायला आणि मनातला प्रश्न मांडायला सांगा.",
      update: `${topic} बद्दल वर्गासाठी सूचना.`, action: "संबंधित वर्गाच्या साहित्याचा आढावा घ्या आणि शिक्षकांच्या सूचनांचे पालन करा.",
      reminder: `${topic} साठी तयारी करा.`, plan: "वर्गाच्या साहित्याचा आढावा घ्या आणि आवश्यक कामासाठी वेळ ठरवा.",
      quizGoal: `${topic} वरील एका प्रश्नाचे उत्तर द्या.`, quizReview: "योग्य उत्तर निवडा आणि तुमच्या तर्काचा आढावा घ्या.",
      criteria: "तर्क, अचूकता आणि स्पष्ट मांडणी.",
    },
    hi: {
      homeworkGoal: `${topic} का अभ्यास करें और अपना तर्क दिखाएँ।`, reviewNotes: "संबंधित कक्षा के नोट्स देखें।",
      example: "एक उदाहरण को चरणबद्ध तरीके से हल करें।", assignedPractice: "दिया गया अभ्यास पूरा करें और बताएँ कि उत्तर कैसे जाँचा।",
      ownWords: "अपना हल अपने शब्दों में लिखें और उपयोग किए गए चरण दिखाएँ।",
      revisionGoal: `${topic} की दोहराई करें।`, revisionNotes: `कक्षा के नोट्स में ${topic} के मुख्य शब्द, नियम और उदाहरण देखें।`,
      revisionActivity: "एक हल किया उदाहरण समझाएँ, फिर उत्तर देखे बिना नया प्रश्न हल करें।",
      teachIntro: `विद्यार्थियों को ${topic} समझने में मदद करें।`, teachSequence: "विषय को पहले सीखी बातों से जोड़ें और एक उदाहरण हल करके दिखाएँ।",
      guidedPractice: "एक मार्गदर्शित उदाहरण करें, फिर स्वतंत्र अभ्यास दें।",
      understanding: "विद्यार्थियों से एक चरण समझाने और अपना प्रश्न बताने को कहें।",
      update: `${topic} के बारे में कक्षा की सूचना।`, action: "संबंधित कक्षा सामग्री देखें और शिक्षक के निर्देशों का पालन करें।",
      reminder: `${topic} की तैयारी करें।`, plan: "कक्षा सामग्री देखें और आवश्यक कार्य के लिए समय तय करें।",
      quizGoal: `${topic} पर एक प्रश्न का उत्तर दें।`, quizReview: "सर्वोत्तम उत्तर चुनें और अपने तर्क की समीक्षा करें।",
      criteria: "तर्क, सटीकता और स्पष्ट कार्य।",
    },
  }[locale];
  const homeworkBody = [
    `## ${heading.goal}\n${phrase.homeworkGoal}`,
    `## ${heading.steps}\n1. ${phrase.reviewNotes}\n2. ${phrase.example}\n3. ${phrase.assignedPractice}`,
    `## ${heading.submit}\n${phrase.ownWords}`,
  ].join("\n\n");
  const revisionBody = [
    `## ${heading.goal}\n${phrase.revisionGoal}`,
    `## ${heading.key}\n${lesson?.revision ?? phrase.revisionNotes}`,
    `## ${heading.activity}\n${phrase.revisionActivity}`,
    lesson ? `## ${heading.question}\n${lesson.question.prompt}` : "",
  ].filter(Boolean).join("\n\n");
  const lessonBody = lesson ? [
    `## ${heading.goal}\nExplain ${lesson.topic} using the idea of ${lesson.concept}.`,
    `## ${heading.explain}\nIntroduce the key concept, model the example, and invite questions.`,
    `## ${heading.model}\n${lesson.example}`,
    `## ${heading.practice}\n${lesson.activity?.prompt ?? lesson.question.prompt}`,
    `## ${heading.assess}\n${lesson.question.prompt}`,
  ].join("\n\n") : [
    `## ${heading.goal}\n${phrase.teachIntro}`,
    `## ${heading.explain}\n${phrase.teachSequence}`,
    `## ${heading.practice}\n${phrase.guidedPractice}`,
    `## ${heading.assess}\n${phrase.understanding}`,
  ].join("\n\n");
  const announcementBody = [
    `## ${heading.update}\n${phrase.update}`,
    `## ${heading.action}\n${phrase.action}`,
    dates.length ? `## ${heading.date}\n${dates.at(-1)}` : "",
  ].filter(Boolean).join("\n\n");
  const reminderBody = [
    `## ${heading.update}\n${phrase.reminder}`,
    `## ${heading.action}\n${phrase.plan}`,
    dates.length ? `## ${heading.date}\n${dates.at(-1)}` : "",
  ].filter(Boolean).join("\n\n");
  const feedbackBody = [
    `## ${heading.goal}\n${locale === "en" ? "Review the learner's submitted work against the approved rubric." : locale === "mr" ? "विद्यार्थ्याचे उत्तर मंजूर निकषांनुसार तपासा." : "विद्यार्थी के उत्तर को स्वीकृत मानदंड के अनुसार जाँचें।"}`,
    `## ${heading.steps}\n${locale === "en" ? "Name one specific strength, then give one actionable next step supported by the work." : locale === "mr" ? "उत्तरातील एक ठोस जमेची बाजू सांगा आणि पुराव्यावर आधारित पुढील कृती सुचवा." : "उत्तर की एक स्पष्ट मजबूती बताएँ और उसके आधार पर अगला कदम सुझाएँ।"}`,
  ].join("\n\n");
  const quiz = kind === "quiz" ? lesson ? {
    question: lesson.question.prompt.slice(0, 200), first: lesson.question.options[0].slice(0, 120),
    second: lesson.question.options[1].slice(0, 120), third: lesson.question.options[2].slice(0, 120), answer: String(lesson.question.answer),
  } : {
    question: `Which response best shows understanding of ${topic}?`,
    first: `Explain ${topic} and give a relevant example.`,
    second: `Repeat the topic name without explaining it.`,
    third: "Give an unrelated answer.",
    answer: "0",
  } : {};
  const body = kind === "lesson" ? lessonBody
    : kind === "revision" ? revisionBody
      : kind === "homework" || kind === "scheduled" ? homeworkBody
        : kind === "announcement" ? announcementBody
          : kind === "reminder" ? reminderBody
            : kind === "feedback" ? feedbackBody
            : kind === "quiz" ? `## ${heading.goal}\n${phrase.quizGoal}\n\n## ${heading.check}\n${phrase.quizReview}` : "";
  const title = kind === "lesson" && lesson ? `${label} · ${lesson.title}` : `${label}: ${topic}`;
  const draft: Draft = {
    ...emptyDraft,
    title: title.slice(0, 80),
    body: body.slice(0, 1000),
    rubric: ["homework", "scheduled", "revision"].includes(kind) ? phrase.criteria : "",
    due: dates.at(-1) ?? "",
    release: kind === "scheduled" && dates.length > 1 ? dates[0] : "",
    ...quiz,
  };
  return draft;
}

export function localParentSummary(evidence: SecretaryEvidence, locale: Locale, period: "weekly" | "monthly"): Draft {
  const copy = {
    en: { period: "Academic evidence", periodText: (since: string, period: "weekly" | "monthly") => `Last ${period === "weekly" ? "7" : "30"} days, beginning ${since}.`, homework: "Homework completion", homeworkResult: (complete: number, due: number) => `${complete}/${due} assignments completed.`, quizzes: "Quiz results", quizResult: (correct: number, total: number) => `${correct}/${total} answers correct.`, written: "Written assessment", gradeResult: (average: number, count: number) => `Average: ${average}% (${count} graded submissions).`, strengths: "Recorded strengths", review: "Review topics", noneDue: "No homework due in this period.", noQuizzes: "No graded quiz results recorded.", noGrades: "No written grades recorded.", noEvidence: "No evidence recorded.", activity: "Suggested home activity", activityTip: "Invite the learner to explain one worked example, then compare it with a new example." },
    mr: { period: "शैक्षणिक नोंदी", periodText: (since: string, period: "weekly" | "monthly") => `${period === "weekly" ? "मागील ७" : "मागील ३०"} दिवस; सुरुवात ${since}.`, homework: "गृहपाठ पूर्णता", homeworkResult: (complete: number, due: number) => `${due} पैकी ${complete} गृहपाठ पूर्ण.`, quizzes: "प्रश्नमंजुषा निकाल", quizResult: (correct: number, total: number) => `${total} पैकी ${correct} उत्तरे योग्य.`, written: "लेखी मूल्यमापन", gradeResult: (average: number, count: number) => `${count} लेखी गुणांची सरासरी ${average}%.`, strengths: "नोंदवलेल्या जमेच्या बाजू", review: "उजळणीचे विषय", noneDue: "या कालावधीत गृहपाठाची मुदत नाही.", noQuizzes: "प्रश्नमंजुषेचे गुण नोंदलेले नाहीत.", noGrades: "लेखी गुण नोंदलेले नाहीत.", noEvidence: "नोंद उपलब्ध नाही.", activity: "घरचा सराव", activityTip: "विद्यार्थ्याला एक सोडवलेले उदाहरण समजावून सांगायला आणि नवीन उदाहरणाशी तुलना करायला सांगा." },
    hi: { period: "शैक्षणिक रिकॉर्ड", periodText: (since: string, period: "weekly" | "monthly") => `${period === "weekly" ? "पिछले ७" : "पिछले ३०"} दिन; शुरुआत ${since}।`, homework: "गृहकार्य पूर्णता", homeworkResult: (complete: number, due: number) => `${due} में से ${complete} कार्य पूरे।`, quizzes: "प्रश्नोत्तरी परिणाम", quizResult: (correct: number, total: number) => `${total} में से ${correct} उत्तर सही।`, written: "लिखित मूल्यांकन", gradeResult: (average: number, count: number) => `${count} लिखित अंकों का औसत ${average}%.`, strengths: "दर्ज किए गए मजबूत पक्ष", review: "दोहराने के विषय", noneDue: "इस अवधि में कोई गृहकार्य देय नहीं है।", noQuizzes: "प्रश्नोत्तरी के अंक दर्ज नहीं हैं।", noGrades: "लिखित अंक दर्ज नहीं हैं।", noEvidence: "कोई रिकॉर्ड दर्ज नहीं है।", activity: "घर पर अभ्यास", activityTip: "विद्यार्थी से एक हल किया उदाहरण समझाने और नए उदाहरण से तुलना करने को कहें।" },
  }[locale];
  const body = [
    `## ${copy.period}\n${copy.periodText(evidence.since, period)}`,
    `## ${copy.homework}\n${evidence.due ? copy.homeworkResult(evidence.completed, evidence.due) : copy.noneDue}`,
    `## ${copy.quizzes}\n${evidence.assessed ? copy.quizResult(evidence.correct, evidence.assessed) : copy.noQuizzes}`,
    `## ${copy.written}\n${evidence.writtenAssessed && evidence.averageGrade !== null ? copy.gradeResult(evidence.averageGrade, evidence.writtenAssessed) : copy.noGrades}`,
    `## ${copy.strengths}\n${evidence.strengths.length ? evidence.strengths.join(", ") : copy.noEvidence}`,
    `## ${copy.review}\n${evidence.review.length ? evidence.review.join(", ") : copy.noEvidence}`,
    `## ${copy.activity}\n${copy.activityTip}`,
  ].join("\n\n");
  return { ...emptyDraft, title: secretaryLabels[locale].parent, body: body.slice(0, 1000) };
}

export function detectSecretaryKind(text: string): SecretaryKind {
  if (/पालक|अभिभावक|parent/i.test(text)) return "parent";
  if (/feedback|अभिप्राय|प्रतिक्रिया/i.test(text)) return "feedback";
  if (/lesson plan|पाठ योजना|पाठ नियोजन/i.test(text)) return "lesson";
  if (/quiz|प्रश्नमंजुषा|प्रश्नोत्तरी/i.test(text)) return "quiz";
  if (/revision|उजळणी|पुनरावृत्ति/i.test(text)) return "revision";
  if (/schedule|नियोजित|निर्धारित/i.test(text)) return "scheduled";
  if (/\b(?:remind|reminder|reminders|exam|exams|examination|examinations)\b|स्मरण|परीक्षा/i.test(text)) return "reminder";
  if (/announc|सूचना|घोषणा/i.test(text)) return "announcement";
  return "homework";
}
