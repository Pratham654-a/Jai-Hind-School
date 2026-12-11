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
  return secretaryLessons(grade, stream, subject)?.find(item => item.id === lessonId);
}

export function secretaryLessons(grade: number, stream: string, subject: string) {
  if (!grades.includes(grade as Grade) || !streams.some(item => item === stream)) return;
  const academicSubject = allAcademicSubjects.find(item => item === subject);
  const academicStream = streams.find(item => item === stream);
  if (academicSubject && academicStream) return lessonsFor(grade as Grade, academicStream, academicSubject);
}

export function matchSecretaryLesson(text: string, lessons: AcademicLesson[]) {
  const normalize = (value: string) => value.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const instruction = normalize(text);
  return lessons.find(lesson => [lesson.topic, lesson.title, lesson.chapter]
    .some(label => label.length > 3 && instruction.includes(normalize(label))));
}

const monthNumbers = new Map<string, number>([
  ["january", 1], ["jan", 1], ["जनवरी", 1], ["जानेवारी", 1],
  ["february", 2], ["feb", 2], ["फरवरी", 2], ["फ़रवरी", 2], ["फेब्रुवारी", 2],
  ["march", 3], ["mar", 3], ["मार्च", 3],
  ["april", 4], ["apr", 4], ["अप्रैल", 4], ["एप्रिल", 4],
  ["may", 5], ["मई", 5], ["मे", 5],
  ["june", 6], ["jun", 6], ["जून", 6],
  ["july", 7], ["jul", 7], ["जुलाई", 7], ["जुलै", 7],
  ["august", 8], ["aug", 8], ["अगस्त", 8], ["ऑगस्ट", 8],
  ["september", 9], ["sep", 9], ["सितंबर", 9], ["सप्टेंबर", 9],
  ["october", 10], ["oct", 10], ["अक्टूबर", 10], ["ऑक्टोबर", 10],
  ["november", 11], ["nov", 11], ["नवंबर", 11], ["नोव्हेंबर", 11],
  ["december", 12], ["dec", 12], ["दिसंबर", 12], ["दिसम्बर", 12], ["डिसेंबर", 12],
]);
const monthPattern = [...monthNumbers.keys()].sort((a, b) => b.length - a.length).join("|");
const normalizeDateDigits = (text: string) => text.replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x0966));

function parsedDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  const value = date.toISOString().slice(0, 10);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day && isoDay(value)
    ? value : undefined;
}

function secretaryDateMatches(text: string) {
  const normalized = normalizeDateDigits(text);
  const matches: { index: number; value: string }[] = [];
  const add = (index: number, year: number, month: number, day: number) => {
    const value = parsedDate(year, month, day);
    if (value) matches.push({ index, value });
  };
  for (const match of normalized.matchAll(/(?<![\d])((?:20)\d{2})-(\d{1,2})-(\d{1,2})(?![\d])/g)) {
    add(match.index, Number(match[1]), Number(match[2]), Number(match[3]));
  }
  for (const match of normalized.matchAll(/(?<![\d])(\d{1,2})[./-](\d{1,2})[./-]((?:20)\d{2})(?![\d])/g)) {
    add(match.index, Number(match[3]), Number(match[2]), Number(match[1]));
  }
  const monthFirst = new RegExp(`(?<![\\p{L}\\d])(${monthPattern})\\s+(\\d{1,2}),?\\s+(20\\d{2})(?![\\p{L}\\d])`, "giu");
  for (const match of normalized.matchAll(monthFirst)) {
    add(match.index, Number(match[3]), monthNumbers.get(match[1].toLocaleLowerCase())!, Number(match[2]));
  }
  const dayFirst = new RegExp(`(?<![\\p{L}\\d])(\\d{1,2})\\s+(${monthPattern})[,.]?\\s+(20\\d{2})(?![\\p{L}\\d])`, "giu");
  for (const match of normalized.matchAll(dayFirst)) {
    add(match.index, Number(match[3]), monthNumbers.get(match[2].toLocaleLowerCase())!, Number(match[1]));
  }
  return matches.sort((a, b) => a.index - b.index).filter((item, index, all) =>
    all.findIndex(candidate => candidate.index === item.index && candidate.value === item.value) === index);
}

export function extractSecretaryDates(text: string) {
  return [...new Set(secretaryDateMatches(text).map(item => item.value))];
}

const numberWords: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5,
  दोन: 2, पाच: 5,
};

function requestedQuestionCount(text: string) {
  const normalized = normalizeDateDigits(text).toLocaleLowerCase();
  const match = normalized.match(/(\d{1,2}|one|two|three|four|five|एक|दो|तीन|चार|पांच|पाँच|दोन|पाच)\s*(?:practice\s+)?(?:questions?|प्रश्न|सवाल)/iu);
  const requested = match ? numberWords[match[1]] ?? Number(match[1]) : 3;
  return { requested, count: Math.max(1, Math.min(requested, 5)) };
}

function mathAnswerIsValid(lesson: AcademicLesson) {
  const { prompt, options, answer } = lesson.question;
  const correct = options[answer]?.normalize("NFKC").replace(/[−–]/g, "-").replace(/\s/g, "").toLocaleLowerCase();
  if (!correct) return false;
  const normalizedPrompt = prompt.replace(/[−–]/g, "-");
  const arithmetic = normalizedPrompt.match(/what is\s*(-?\d+(?:\.\d+)?)\s*([+-])\s*(-?\d+(?:\.\d+)?)/i);
  if (arithmetic) {
    const first = Number(arithmetic[1]), second = Number(arithmetic[3]);
    return correct === String(arithmetic[2] === "+" ? first + second : first - second);
  }
  const equation = normalizedPrompt.match(/solve\s+(-?\d+)x\s*([+-]\s*\d+)?\s*=\s*(-?\d+)/i);
  if (equation) {
    const a = Number(equation[1]), b = Number(equation[2]?.replace(/\s/g, "") ?? 0), c = Number(equation[3]);
    return Number.isInteger((c - b) / a) && correct === String((c - b) / a);
  }
  const temperature = normalizedPrompt.match(/temperature is\s*(-?\d+)\s*°?c and rises by\s*(\d+)/i);
  if (temperature) return correct.replace(/°c$/, "") === String(Number(temperature[1]) + Number(temperature[2]));
  const ratio = prompt.match(/ratio(?: is)? equivalent to\s*(\d+)\s*:\s*(\d+)/i);
  if (ratio) {
    const pair = options[answer].replace(/\s/g, "").split(":").map(Number);
    return pair.length === 2 && pair[0] * Number(ratio[2]) === Number(ratio[1]) * pair[1];
  }
  const fraction = prompt.match(/(?:fraction means\s*(\w+)\s+out of\s*(\w+)|divided into\s*(\w+)\s+equal slices?.*?(\w+)\s+slices)/i);
  if (fraction) {
    const words: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
    const topWord = fraction[1] ?? fraction[4];
    const bottomWord = fraction[2] ?? fraction[3];
    const top = Number(topWord) || words[topWord.toLowerCase()];
    const bottom = Number(bottomWord) || words[bottomWord.toLowerCase()];
    const option = correct.match(/^(\d+)\/(\d+)$/);
    return Boolean(option && top && bottom && Number(option[1]) * bottom === Number(option[2]) * top);
  }
  const sequence = prompt.match(/(?:common difference in|next term in)\s*([\d,\s−-]+)/i);
  if (sequence) {
    const values = sequence[1].split(",").map(value => Number(value.replace(/[−–]/g, "-").trim()));
    if (values.length < 2) return false;
    const difference = values[1] - values[0];
    if (values.slice(2).some((value, index) => value - values[index + 1] !== difference)) return false;
    const expected = /next term in/i.test(prompt) ? values.at(-1)! + difference : difference;
    return correct === String(expected);
  }
  const derivative = prompt.match(/derivative of x([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/i);
  if (derivative) {
    const powers: Record<string, number> = { "⁰": 0, "¹": 1, "²": 2, "³": 3, "⁴": 4, "⁵": 5, "⁶": 6, "⁷": 7, "⁸": 8, "⁹": 9 };
    const exponent = powers[derivative[1]];
    const result = `${exponent}x${Object.keys(powers).find(power => powers[power] === exponent - 1) ?? ""}`.replace(/^1x/, "x").replace(/^0x.*$/, "0");
    return correct === result.normalize("NFKC").toLocaleLowerCase();
  }
  if (/point lies on the x-axis/i.test(prompt)) return /\(\s*-?\d+\s*,\s*0\s*\)/.test(options[answer]);
  if (/point lies on the y-axis/i.test(prompt)) return /\(\s*0\s*,\s*-?\d+\s*\)/.test(options[answer]);
  const weightedMean = prompt.match(/mean price of one\s*₹?(\d+)\s*items?.*?three\s*₹?(\d+)\s*items?/i);
  if (weightedMean) return correct.replace(/^₹/, "") === String((Number(weightedMean[1]) + 3 * Number(weightedMean[2])) / 4);
  if (/common difference|next term|ratio(?: is)? equivalent|temperature is|divided into|fraction means|derivative of|solve\s|what is\s/i.test(prompt)) return false;
  return !/\d/.test(prompt);
}

function supportedPracticeLesson(lesson: AcademicLesson) {
  return lesson.question.prompt.trim().length > 0 && lesson.question.options.length === 3 &&
    Number.isInteger(lesson.question.answer) && lesson.question.answer >= 0 && lesson.question.answer < 3 &&
    lesson.question.options.every(option => option.trim().length > 0) &&
    (!["Mathematics", "Mathematics and Statistics"].includes(lesson.subject) || mathAnswerIsValid(lesson));
}

export function localDraft(kind: SecretaryKind, text: string, locale: Locale, lesson?: AcademicLesson, relatedLessons: AcademicLesson[] = lesson ? [lesson] : []): Draft {
  const dateMatches = secretaryDateMatches(text);
  const dates = [...new Set(dateMatches.map(item => item.value))];
  const dateCue = /deadline|due(?:\s+date)?|submit\s+by|hand\s+in\s+by|अंतिम\s+(?:तारीख|दिनांक|तिथि)|जमा\s+करने\s+की\s+तारीख|मुदत/giu;
  const normalizedText = normalizeDateDigits(text);
  const dueCue = [...normalizedText.matchAll(dateCue)].map(match => match.index);
  const dueMatch = dueCue.flatMap(index => dateMatches.filter(item => item.index >= index && item.index - index < 100))
    .sort((a, b) => a.index - b.index)[0];
  const deadline = dueMatch?.value ?? dates.at(-1) ?? "";
  const lessonSet = [lesson, ...relatedLessons].filter((item): item is AcademicLesson => Boolean(item))
    .filter((item, index, all) => all.findIndex(candidate => candidate.id === item.id) === index);
  const selectedLesson = lesson && supportedPracticeLesson(lesson) ? lesson : undefined;
  const availableQuestions = lessonSet.filter(supportedPracticeLesson);
  const questionRequest = requestedQuestionCount(text);
  const label = secretaryLabels[locale][kind];
  const topic = text.trim().replace(/\s+/g, " ")
    .replace(/^(?:please\s+)?(?:create|draft|prepare|make|write|generate|announce|schedule|remind)\s+(?:(?:a|an|the)\s+)?(?:(?:homework|worksheet|quiz|announcement|lesson plan|revision(?: activity)?|reminder|parent summary|feedback)\s+)?(?:about|on|for|regarding|to cover)\s+/i, "")
    .replace(/^(?:गृहपाठ|गृहकार्य|प्रश्नमंजुषा|प्रश्नोत्तरी|सूचना|घोषणा|उजळणी|पुनरावृत्ति|पाठ योजना|पाठ नियोजन)\s*(?:तयार करा|बनाएं|बनाइए|लिहा|लिखें)?\s*/u, "")
    .split(/[.!?;\n]/, 1)[0].trim().slice(0, 100) || lesson?.topic || "the requested topic";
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
      criteria: "Reasoning, accuracy, and clear working.", worked: "Worked example", practice: "Practice questions",
      unsupported: "The built-in curriculum has no verified sample for this topic. Choose a listed curriculum sample before generating topic-specific questions or examples.",
      limited: "The built-in generator supports up to five questions per draft.", unavailable: "Only the available curriculum questions are included; no unsupported questions were invented.",
      derivedQuestions: (sample: AcademicLesson) => [
        `Explain how the worked example illustrates ${sample.concept}.`,
        `Check the conclusion in this sample question: ${sample.question.prompt}`,
        `Write and solve one new example of ${sample.topic}.`,
        `Describe one step in this worked example: ${sample.example}`,
      ],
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
      criteria: "तर्क, अचूकता आणि स्पष्ट मांडणी.", worked: "सोडवलेले उदाहरण", practice: "सराव प्रश्न",
      unsupported: "या विषयासाठी अंगभूत अभ्यासक्रमात पडताळलेला नमुना नाही. विषयविशिष्ट प्रश्न किंवा उदाहरणे तयार करण्यापूर्वी उपलब्ध नमुना निवडा.",
      limited: "या मसुद्यात अंगभूत साधन जास्तीत जास्त पाच प्रश्न तयार करते.", unavailable: "उपलब्ध अभ्यासक्रमातील प्रश्नच दिले आहेत; अपडताळलेले प्रश्न बनवलेले नाहीत.",
      derivedQuestions: (sample: AcademicLesson) => [
        `सोडवलेल्या उदाहरणात ${sample.concept} ही कल्पना कशी वापरली आहे ते समजवा.`,
        `या नमुना प्रश्नाच्या निष्कर्षाची तपासणी करा: ${sample.question.prompt}`,
        `${sample.topic} चे एक नवीन उदाहरण तयार करून सोडवा.`,
        `या सोडवलेल्या उदाहरणातील एक पायरी स्पष्ट करा: ${sample.example}`,
      ],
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
      criteria: "तर्क, सटीकता और स्पष्ट कार्य।", worked: "हल किया उदाहरण", practice: "अभ्यास प्रश्न",
      unsupported: "इस विषय के लिए अंतर्निहित पाठ्यक्रम में कोई सत्यापित नमूना नहीं है। विषय-विशिष्ट प्रश्न या उदाहरण बनाने से पहले उपलब्ध पाठ्यक्रम नमूना चुनें।",
      limited: "अंतर्निहित जनरेटर एक मसौदे में अधिकतम पाँच प्रश्न देता है।", unavailable: "केवल उपलब्ध पाठ्यक्रम प्रश्न शामिल हैं; असत्यापित प्रश्न नहीं बनाए गए।",
      derivedQuestions: (sample: AcademicLesson) => [
        `हल किया उदाहरण ${sample.concept} को कैसे दर्शाता है, समझाएँ।`,
        `इस नमूना प्रश्न के निष्कर्ष की जाँच करें: ${sample.question.prompt}`,
        `${sample.topic} का एक नया उदाहरण लिखें और हल करें।`,
        `इस हल किए उदाहरण का एक चरण समझाएँ: ${sample.example}`,
      ],
    },
  }[locale];
  const practiceBody = (goal: string) => {
    if (!selectedLesson || !availableQuestions.length) return `## ${heading.goal}\n${goal}\n\n${phrase.unsupported}`;
    let questions = availableQuestions.slice(0, questionRequest.count).map(item => ({ title: item.title, prompt: item.question.prompt }));
    for (const prompt of phrase.derivedQuestions(selectedLesson)) {
      if (questions.length >= questionRequest.count) break;
      questions.push({ title: selectedLesson.title, prompt });
    }
    const questionText = (items: { title: string; prompt: string }[]) => [
      `## ${phrase.worked} · ${selectedLesson.title}\n${selectedLesson.example}`,
      `## ${phrase.practice}\n${items.map((item, index) => `${index + 1}. ${item.title}: ${item.prompt}`).join("\n")}`,
      questionRequest.requested > 5 ? phrase.limited : "",
      items.length < questionRequest.count ? phrase.unavailable : "",
    ].filter(Boolean).join("\n\n");
    let body = `## ${heading.goal}\n${goal}\n\n${questionText(questions)}`;
    while (body.length > 1000 && questions.length > 1) {
      questions = questions.slice(0, -1);
      body = `## ${heading.goal}\n${goal}\n\n${questionText(questions)}\n\n${phrase.unavailable}`;
    }
    return body.slice(0, 1000);
  };
  const homeworkBody = practiceBody(phrase.homeworkGoal);
  const revisionBody = [
    `## ${heading.goal}\n${phrase.revisionGoal}`,
    selectedLesson ? `## ${heading.key}\n${selectedLesson.revision}` : phrase.unsupported,
    selectedLesson ? `## ${heading.activity}\n${phrase.revisionActivity}` : "",
    selectedLesson ? practiceBody(phrase.revisionGoal).replace(/^## [^\n]+\n[^\n]+(?:\n\n)?/, "") : "",
  ].filter(Boolean).join("\n\n");
  const lessonBody = selectedLesson ? [
    `## ${heading.goal}\nExplain ${selectedLesson.topic} using the idea of ${selectedLesson.concept}.`,
    `## ${heading.explain}\nIntroduce the key concept, model the example, and invite questions.`,
    `## ${heading.model}\n${selectedLesson.example}`,
    `## ${heading.practice}\n${selectedLesson.activity?.prompt ?? selectedLesson.question.prompt}`,
    `## ${heading.assess}\n${selectedLesson.question.prompt}`,
  ].join("\n\n") : [
    `## ${heading.goal}\n${phrase.teachIntro}`,
    phrase.unsupported,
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
  const quiz = kind === "quiz" && selectedLesson ? {
    question: selectedLesson.question.prompt.slice(0, 200), first: selectedLesson.question.options[0].slice(0, 120),
    second: selectedLesson.question.options[1].slice(0, 120), third: selectedLesson.question.options[2].slice(0, 120), answer: String(selectedLesson.question.answer),
  } : {};
  const body = kind === "lesson" ? lessonBody
    : kind === "revision" ? revisionBody
    : kind === "homework" || kind === "scheduled" ? homeworkBody
        : kind === "announcement" ? announcementBody
          : kind === "reminder" ? reminderBody
            : kind === "feedback" ? feedbackBody
            : kind === "quiz" ? selectedLesson
              ? `## ${heading.goal}\n${phrase.quizGoal}\n\n## ${heading.check}\n${phrase.quizReview}`
              : `## ${heading.goal}\n${phrase.quizGoal}\n\n${phrase.unsupported}` : "";
  const title = kind === "lesson" && lesson ? `${label} · ${lesson.title}` : `${label}: ${topic}`;
  const draft: Draft = {
    ...emptyDraft,
    title: title.slice(0, 80),
    body: body.slice(0, 1000),
    rubric: ["homework", "scheduled", "revision"].includes(kind) ? phrase.criteria : "",
    due: deadline,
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
