import { generalSamples } from "./general-samples";
import { grades, subjects, type Grade } from "./catalog";
import { getChapter } from "./curriculum";

export const board = "Maharashtra State Board";
export const academicYears = ["2026–27", "2027–28"] as const;
export const streams = ["General", "Science", "Commerce", "Arts"] as const;
export type Stream = typeof streams[number];
export const languages = ["English", "Marathi", "Hindi"] as const;
export const streamSubjects = {
  General: [...subjects, "Marathi", "Hindi"],
  Science: ["Physics", "Chemistry", "Mathematics", "Biology", "Computer Science", ...languages],
  Commerce: ["Bookkeeping and Accountancy", "Economics", "Organisation of Commerce and Management", "Secretarial Practice", "Mathematics and Statistics", ...languages],
  Arts: ["History", "Geography", "Political Science", "Psychology", "Sociology", "Economics", ...languages],
} as const;
export type AcademicSubject = typeof streamSubjects[Stream][number];
export const allAcademicSubjects = [...new Set(Object.values(streamSubjects).flat())];
export type Combination = {
  id: string; label: string; year: string; grade: Grade; stream: Stream; subjects: AcademicSubject[];
};
export type Enrollment = { combinationId: string };
export type Difficulty = "Foundation" | "Exam practice";
export type QuizQuestion = { prompt: string; options: readonly string[]; answer: number; explanation: string };
export type AcademicLesson = {
  id: string; subject: AcademicSubject; chapter: string; topic: string; title: string;
  concept: string; example: string; revision: string; question: QuizQuestion; difficulty: Difficulty;
  activity?: { type: "Practical" | "Numerical" | "Long answer"; prompt: string; model: string };
};

export function availableStreams(grade: Grade): readonly Stream[] {
  return grade <= 10 ? ["General"] : ["Science", "Commerce", "Arts"];
}

export function validAcademicYear(year: string) {
  return /^20\d{2}–\d{2}$/.test(year) && (Number(year.slice(0, 4)) + 1) % 100 === Number(year.slice(-2));
}

export function validCombination(item: Combination) {
  const choices: readonly string[] = streamSubjects[item.stream] ?? [];
  return grades.includes(item.grade) && validAcademicYear(item.year) && availableStreams(item.grade).includes(item.stream) &&
    item.label.trim().length > 0 && item.label.length <= 80 && item.subjects.length >= 2 && item.subjects.length === new Set(item.subjects).size &&
    item.subjects.every(subject => choices.includes(subject));
}

const presets = [
  ["Science", "PCM", ["Physics", "Chemistry", "Mathematics", "English", "Marathi", "Computer Science"]],
  ["Science", "PCB", ["Physics", "Chemistry", "Biology", "English", "Hindi"]],
  ["Science", "PCMB", ["Physics", "Chemistry", "Mathematics", "Biology", "English"]],
  ["Commerce", "Commerce · Mathematics", ["Bookkeeping and Accountancy", "Economics", "Organisation of Commerce and Management", "Mathematics and Statistics", "English", "Marathi"]],
  ["Commerce", "Commerce · Secretarial Practice", ["Bookkeeping and Accountancy", "Economics", "Organisation of Commerce and Management", "Secretarial Practice", "English", "Hindi"]],
  ["Arts", "Arts · Society and Government", ["History", "Geography", "Political Science", "Sociology", "English", "Marathi"]],
  ["Arts", "Arts · Social Sciences", ["History", "Psychology", "Sociology", "Economics", "English", "Hindi"]],
] satisfies [Stream, string, AcademicSubject[]][];

export const defaultCombinations: Combination[] = academicYears.flatMap(year => grades.flatMap<Combination>(grade => grade <= 10
  ? [{ id: `${year}-${grade}-general`, label: "General curriculum", year, grade, stream: "General", subjects: [...streamSubjects.General] }]
  : presets.map(([stream, label, selected], index) => ({ id: `${year}-${grade}-${stream}-${index}`, label, year, grade, stream, subjects: selected }))));

type Sample = [chapter: string, concept: string, example: string, prompt: string, options: [string, string, string], answer: number, explanation: string];
const samples: Record<Exclude<AcademicSubject, typeof subjects[number]>, Sample> = {
  Physics: ["Measurement and motion", "Average speed is total distance divided by elapsed time.", "A toy cart moves 1.2 m in 3 s. Its average speed is 0.4 m/s.", "What is the speed for 2 m in 5 s?", ["0.4 m/s", "2.5 m/s", "10 m/s"], 0, "Divide 2 by 5 and keep the distance-per-time unit."],
  Chemistry: ["Reading solution concentration", "Mass concentration expresses the mass of solute per volume of solution.", "Dissolving 4 g of salt to make 0.5 L of solution gives 8 g/L.", "What is the concentration of 6 g in 0.25 L?", ["1.5 g/L", "24 g/L", "6 g/L"], 1, "Divide the solute mass by the final solution volume."],
  Biology: ["Sampling plant populations", "Quadrats offer a repeatable way to count plants in equally sized areas.", "Four quadrats contain 3, 5, 4 and 8 plants. The mean is 5 plants per quadrat.", "Which sampling change reduces location bias?", ["Only count the largest plants", "Choose only the greenest area", "Place quadrats at randomly selected locations"], 2, "Random placement reduces the effect of choosing sites by appearance."],
  "Computer Science": ["Writing a linear search", "A linear search compares each item in order until it finds a match or reaches the end.", "Searching [6, 8, 3] for 3 takes three comparisons.", "How many comparisons find 8 in [6, 8, 3]?", ["1", "2", "3"], 1, "The algorithm checks 6 before checking 8."],
  "Bookkeeping and Accountancy": ["Recording cash transactions", "Each transaction updates at least two accounts. Cash receipts increase cash on the debit side.", "A cash sale of ₹800 debits Cash and credits Sales, both by ₹800.", "What happens to cash in a ₹450 cash sale?", ["Debit ₹450", "Credit ₹450", "Cash is unchanged"], 0, "The receipt increases the cash asset, so Cash is debited."],
  Economics: ["Opportunity cost and choices", "Opportunity cost is the value of the next-best alternative forgone.", "Choosing a workshop over an available shift that pays ₹300 gives up the ₹300 shift.", "Which is an opportunity cost of the workshop?", ["All possible jobs", "The pay from the next-best shift", "The workshop timetable"], 1, "Compare the chosen activity to its next-best available alternative."],
  "Organisation of Commerce and Management": ["Planning a school fair stall", "Planning sets an objective and decides how to use resources to meet it.", "A team estimates demand, sets a budget and assigns preparation tasks.", "Which action is part of planning?", ["Discarding the budget", "Ignoring demand", "Setting a stock target"], 2, "Setting a target in advance helps guide purchasing."],
  "Secretarial Practice": ["Preparing meeting records", "An agenda lists topics before a meeting. Minutes record decisions and assigned actions afterward.", "Minutes may record that a committee approved a budget and named a person to manage it.", "Where should an approved decision be recorded?", ["Minutes", "Attendance card", "Invitation"], 0, "Minutes record the meeting's decisions and follow-up actions."],
  "Mathematics and Statistics": ["Weighted averages in sales", "A weighted mean gives larger groups proportionally more influence.", "Two items cost ₹10 each and three cost ₹20 each. The mean price is ₹16.", "What is the mean price of one ₹40 item and three ₹20 items?", ["₹20", "₹30", "₹25"], 2, "Divide the total ₹100 by four items."],
  History: ["Comparing historical sources", "Historical interpretation compares sources, considers their origins, and identifies what they omit.", "A trader's letter and a toll record can give different views of the same market.", "What should you check before using the letter as evidence?", ["Who wrote it, when, and why", "Only the length of the letter", "The colour of its paper"], 0, "The origin and purpose help explain what the source can show."],
  Geography: ["Explaining land use", "Land use reflects both physical factors such as terrain and human factors such as roads.", "Warehouses may cluster near a highway interchange because freight can move easily.", "Which factor in the example is human-made?", ["Slope", "Highway access", "Rainfall"], 1, "Road infrastructure is built by people."],
  "Political Science": ["Public decisions and accountability", "Accountability means decision-makers explain actions and can be questioned about them.", "A council publishes a meeting record and makes time for questions from residents.", "Which practice supports accountability?", ["Hiding votes", "Preventing questions", "Publishing reasons for decisions"], 2, "Public reasons allow people to examine a decision."],
  Psychology: ["Practice and memory", "Retrieval practice means recalling information before checking notes.", "A learner explains a concept from memory and then compares the explanation with their notes.", "Which activity is retrieval practice?", ["Summarising a topic from memory", "Copying a paragraph", "Highlighting every sentence"], 0, "The learner actively recalls information."],
  Sociology: ["Studying social norms", "A social norm is a shared expectation that can vary across groups and situations.", "Queueing is expected in many settings, while an informal gathering may have a different pattern.", "What is the best way to study a norm?", ["Assume it is universal", "Compare observations from different settings", "Ignore exceptions"], 1, "Comparison shows how expectations vary with context."],
  Marathi: ["मुद्दा आणि आधार", "परिच्छेदातील मुख्य मुद्दा आणि त्याला आधार देणारे तपशील वेगळे ओळखा.", "शालेय वाचनालय उपयुक्त आहे हा मुद्दा आहे. तिथे वेगवेगळी पुस्तके मिळतात हा आधार आहे.", "शालेय बाग या मुद्द्याला कोणता तपशील आधार देतो?", ["बागेत विद्यार्थी वनस्पतींची वाढ पाहतात.", "वर्गाला दोन दरवाजे आहेत.", "घड्याळ बंद आहे."], 0, "योग्य तपशील थेट शालेय बागेशी संबंधित आहे."],
  Hindi: ["मुख्य विचार और उदाहरण", "मुख्य विचार किसी अनुच्छेद का केंद्रीय संदेश है। उदाहरण उसे स्पष्ट करता है।", "पानी बचाना ज़रूरी है। टपकता नल ठीक करना इसका एक उदाहरण है।", "पानी की बचत का उदाहरण कौन-सा है?", ["किताब खोलना", "नल बंद करना", "दीवार रंगना"], 1, "नल बंद करने से पानी की बर्बादी घटती है।"],
};

const extensionSamples: Partial<Record<AcademicSubject, Sample>> = {
  Physics: ["Uncertainty in repeated measurements", "The range is the maximum minus the minimum. Reporting the range alongside a mean shows spread.", "Times of 2.1 s, 2.3 s and 2.2 s give a mean of 2.2 s and a range of 0.2 s.", "What is the range for readings of 4.1, 4.3 and 4.6 cm?", ["0.5 cm", "4.6 cm", "0.2 cm"], 0, "Subtract the smallest reading, 4.1, from the largest, 4.6."],
  Chemistry: ["Dilution and conservation", "Adding solvent changes concentration while keeping the amount of solute constant.", "Doubling the solution volume halves its mass concentration when the solute mass is unchanged.", "What is 12 g/L diluted to three times the starting volume?", ["36 g/L", "4 g/L", "9 g/L"], 1, "The same solute mass is spread through triple the volume."],
  Biology: ["Estimating population from a sample", "To estimate a population, multiply the average count per sampling unit by the number of comparable units.", "An average of five plants per square metre suggests 100 plants across 20 similar square metres.", "What does seven plants per square metre predict over 15 comparable square metres?", ["22", "70", "105"], 2, "Multiply the estimated density by the area."],
  "Bookkeeping and Accountancy": ["Reconciling a cash ledger", "An ending cash balance reflects opening cash plus receipts minus payments.", "An opening balance of ₹1,000, receipts of ₹750 and payments of ₹450 produce ₹1,300.", "What is cash after ₹500 opening, ₹100 in receipts and ₹240 in payments?", ["₹360", "₹840", "₹640"], 0, "Add receipts to the opening balance, then subtract payments."],
  Economics: ["Interpreting price and quantity", "A demand schedule lists quantities consumers are willing to buy at different prices, holding other conditions constant.", "A sample schedule shows 30 notebooks at ₹20 and 20 notebooks at ₹25.", "In this schedule, what changes when price rises?", ["Quantity demanded falls", "Quantity demanded always rises", "The price remains ₹20"], 0, "The table falls from 30 to 20 as the price rises."],
  History: ["Evaluating corroboration", "Corroboration compares independent sources for agreement or disagreement.", "A dated meeting notice and a participant’s diary both mention a meeting on Tuesday.", "What supports the claim that a meeting was planned for Tuesday?", ["Two independent sources agree about Tuesday", "One source has a larger font", "Both sources are stored together"], 0, "Independent agreement makes the shared detail more credible."],
  Psychology: ["Comparing learning strategies", "Holding study time equal helps isolate differences between two study methods.", "Two fictional groups study for 20 minutes. One recalls from memory and the other rereads, then both take the same quiz.", "What is held constant in the example?", ["The study method", "The study time", "The quiz results"], 1, "Both groups get 20 minutes, despite using different methods."],
};

export function lessonsFor(grade: Grade, stream: Stream, subject: AcademicSubject): AcademicLesson[] {
  if (!availableStreams(grade).includes(stream) || !(streamSubjects[stream] as readonly string[]).includes(subject)) return [];
  const id = `${grade}:${stream}:${subject}`;
  const general = stream === "General" && grade !== 11 && grade !== 12 && (subject === "Science" || subject === "English" || subject === "Social Studies")
    ? generalSamples[grade][subject] : undefined;
  if (!general && (subjects as readonly string[]).includes(subject)) {
    return getChapter(grade, subject as typeof subjects[number]).topics.map(({ title, lesson, revision }, index) => ({
      id: `${id}:${index}`, subject, chapter: lesson.title, topic: title, title, concept: lesson.concept, example: lesson.example,
      revision: revision[0], difficulty: index === 0 ? "Foundation" : "Exam practice",
      question: { prompt: lesson.question, options: lesson.options, answer: lesson.answer, explanation: lesson.explanation },
    }));
  }
  const [chapter, concept, example, prompt, options, answer, explanation] = general ?? (grade === 12 ? extensionSamples[subject] : undefined) ?? samples[subject as keyof typeof samples];
  const activity = stream === "Science" && ["Physics", "Chemistry", "Biology"].includes(subject)
    ? { type: "Practical" as const, prompt: "Draft an observation table for the worked example. Identify your variables, units, and a source of uncertainty.", model: "Record each measurement with a unit, repeat it if appropriate, and explain how timing, reading precision or site selection could affect the result. Use teacher-approved materials only." }
    : stream === "Commerce" ? { type: "Numerical" as const, prompt: "Create a worked business case. State the known values, show each step and check your result.", model: example }
    : stream === "Arts" ? { type: "Long answer" as const, prompt: "Explain the key concept in a short paragraph. Use evidence from the example and explain one limitation.", model: `${concept} ${example} The example illustrates one situation, so explain when the conclusion might change.` } : undefined;
  return [
    { id: `${id}:0`, subject, chapter, topic: "Key concept", title: chapter, concept, example, revision: concept, difficulty: "Foundation",
      question: { prompt, options, answer, explanation }, activity },
    { id: `${id}:1`, subject, chapter, topic: "Worked reasoning", title: `Apply: ${chapter}`, concept, example, revision: explanation, difficulty: "Exam practice",
      question: { prompt: "Which explanation best supports the answer to the chapter question?", options: ["A guess without checking the evidence", explanation, "An answer that ignores the problem information"], answer: 1, explanation }, activity },
  ];
}

export function academicLesson(grade: Grade, stream: Stream, subject: AcademicSubject, id: string) {
  return lessonsFor(grade, stream, subject).find(item => item.id === id);
}

export type AcademicAttempt = { combinationId?: string; lessonId: string; correct: boolean };
export function weakLessons(lessons: AcademicLesson[], attempts: AcademicAttempt[]) {
  return lessons.filter(lesson => attempts.findLast(attempt => attempt.lessonId === lesson.id)?.correct === false);
}
