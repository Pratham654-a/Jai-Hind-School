import { getLesson, grades, subjects, type Grade, type Lesson, type Subject } from "./catalog";

type Practice = Pick<Lesson, "question" | "options" | "answer" | "explanation">;

const mathematics: Record<Grade, Practice> = {
  5: { question: "A mango is divided into six equal slices. What fraction is two slices?", options: ["2/6", "6/2", "2/4"], answer: 0, explanation: "Count two chosen slices out of six equal slices." },
  6: { question: "The temperature is −3°C and rises by 5°C. What is it now?", options: ["−8°C", "2°C", "−2°C"], answer: 1, explanation: "Move five places to the right from −3." },
  7: { question: "Which ratio is equivalent to 4:7?", options: ["8:11", "12:14", "12:21"], answer: 2, explanation: "Multiply both terms by three." },
  8: { question: "Solve 4x + 1 = 17.", options: ["4", "3", "5"], answer: 0, explanation: "Subtract 1 from both sides, then divide 16 by 4." },
  9: { question: "Which point lies on the x-axis?", options: ["(0, 2)", "(2, 0)", "(2, 2)"], answer: 1, explanation: "Points on the x-axis have y = 0." },
  10: { question: "What is the common difference in 19, 16, 13, 10?", options: ["3", "−6", "−3"], answer: 2, explanation: "Subtract 19 from the next term, 16, to find −3." },
  11: { question: "What is {a, b} ∩ {b, c}?", options: ["{b}", "{a, b, c}", "{a, c}"], answer: 0, explanation: "The element b appears in both sets." },
  12: { question: "What is the derivative of x⁵?", options: ["x⁴", "5x⁴", "5x⁵"], answer: 1, explanation: "Multiply by the original exponent and lower the exponent by one." },
};
const other: Record<Exclude<Subject, "Mathematics">, [Practice, Practice]> = {
  Science: [
    { question: "Which form of energy powers photosynthesis?", options: ["Light", "Sound", "Kinetic"], answer: 0, explanation: "Chlorophyll absorbs light energy." },
    { question: "What increases as you lift a book onto a shelf?", options: ["Sound energy", "Gravitational potential energy", "Chemical energy"], answer: 1, explanation: "The book gains gravitational potential energy as its height increases." },
  ],
  English: [
    { question: "A paragraph explains three reasons to grow a school garden. What is its main idea?", options: ["Gardens can benefit schools", "One plant needs water", "A paragraph has sentences"], answer: 0, explanation: "The main idea covers all three reasons." },
    { question: "What is the best evidence that the school bus arrives late more often on Fridays?", options: ["A bus photo", "A month of arrival logs", "The bus route number"], answer: 1, explanation: "Arrival logs allow a comparison across days." },
  ],
  "Social Studies": [
    { question: "A map uses a triangle for hills. What helps you confirm this?", options: ["A date", "A compass", "The legend"], answer: 2, explanation: "The legend matches the symbol with the feature it represents." },
    { question: "Which is a secondary source for studying a 1940s event?", options: ["A historian’s recent analysis", "A witness’s original letter", "An original photograph"], answer: 0, explanation: "A later analysis interprets evidence from the event." },
  ],
};

export function getChapter(grade: Grade, subject: Subject) {
  const lesson = getLesson(grade, subject);
  const practice = subject === "Mathematics" ? mathematics[grade] : other[subject][grade <= 8 ? 0 : 1];
  return {
    grade, subject, title: lesson.title,
    topics: [
      { id: "foundation", title: lesson.title, lesson, revision: [lesson.concept, lesson.explanation] },
      { id: "practice", title: "Apply the concept", lesson: { ...lesson, ...practice }, revision: [lesson.concept, practice.explanation] },
    ],
  } as const;
}

export const curriculum = grades.map(grade => ({ grade, subjects: subjects.map(subject => ({
  name: subject, chapters: [getChapter(grade, subject)],
})) }));
