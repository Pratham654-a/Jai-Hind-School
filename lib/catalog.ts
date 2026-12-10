export const grades = [5, 6, 7, 8, 9, 10, 11, 12] as const;
export type Grade = typeof grades[number];
export const subjects = ["Mathematics", "Science", "English", "Social Studies"] as const;
export type Subject = typeof subjects[number];
export const roles = ["student", "teacher", "parent", "admin"] as const;
export type Role = typeof roles[number];

export type Lesson = {
  title: string;
  concept: string;
  example: string;
  question: string;
  options: readonly string[];
  answer: number;
  explanation: string;
};

type Exercise = [title: string, concept: string, example: string, question: string, options: [string, string, string], answer: number, explanation: string];

const math: Record<Grade, Exercise> = {
  5: ["Fractions in everyday life", "A fraction describes equal parts of a whole. The denominator counts all the equal parts, and the numerator counts the parts you have.", "If a roti is cut into four equal pieces and you eat one, you ate 1/4.", "Which fraction means three out of eight equal parts?", ["8/3", "3/8", "3/5"], 1, "Three is the number of selected parts and eight is the total."],
  6: ["Integers on a number line", "Integers include negative whole numbers, zero and positive whole numbers. Numbers increase as you move right.", "Starting at −2 and moving 5 steps right lands on 3.", "What is −4 + 7?", ["−11", "−3", "3"], 2, "Move seven positions to the right from −4."],
  7: ["Ratios and proportions", "A ratio compares two quantities. Multiplying both terms by the same number preserves the ratio.", "A mix with 2 cups of rice and 3 cups of water uses 4 cups of rice and 6 cups of water when doubled.", "Which ratio is equivalent to 3:5?", ["6:10", "9:10", "6:8"], 0, "Multiply both terms by two."],
  8: ["Linear equations", "An equation stays balanced when you perform the same operation on both sides.", "In 2x + 3 = 11, subtract 3 from both sides and then divide by 2 to get x = 4.", "Solve 3x − 2 = 13.", ["3", "5", "11"], 1, "Add 2 to reach 3x = 15, then divide by 3."],
  9: ["Coordinates on a plane", "An ordered pair (x, y) gives horizontal and vertical position. Negative x is left and negative y is down.", "The point (−2, 3) is two units left and three units up from the origin.", "Which point lies on the y-axis?", ["(0, 4)", "(4, 0)", "(4, 4)"], 0, "All points on the y-axis have x = 0."],
  10: ["Arithmetic progressions", "In an arithmetic progression, consecutive terms differ by a constant called the common difference.", "In 4, 7, 10, 13, the common difference is 3.", "What is the next term in 5, 9, 13, 17?", ["20", "21", "22"], 1, "Add the common difference of 4 to 17."],
  11: ["Sets and intersections", "An intersection contains the elements common to both sets. A union includes every element from either set.", "For A = {1, 2, 3} and B = {2, 4}, the intersection is {2}.", "Find the intersection of {2, 4, 6} and {4, 6, 8}.", ["{2, 8}", "{2, 4, 6, 8}", "{4, 6}"], 2, "Both sets contain 4 and 6."],
  12: ["An introduction to derivatives", "A derivative describes the instantaneous rate of change. For xⁿ, the power rule gives nxⁿ⁻¹.", "The derivative of x³ is 3x². Its value at x = 2 is 12.", "What is the derivative of x⁴?", ["x³", "4x³", "4x⁴"], 1, "Bring down the exponent 4 and reduce the exponent by one."],
};

const foundation: Record<Exclude<Subject, "Mathematics">, [Exercise, Exercise]> = {
  Science: [
    ["Plants and sunlight", "Plants use light energy to make sugars from water and carbon dioxide during photosynthesis. Oxygen is released.", "Leaves typically contain chlorophyll, a pigment that absorbs light.", "Which gas is released during photosynthesis?", ["Nitrogen", "Oxygen", "Carbon dioxide"], 1, "Oxygen is released as plants make sugars."],
    ["Energy transfers", "Energy can transfer from one object to another or change form. Total energy is conserved in an isolated system.", "A falling ball converts gravitational potential energy into kinetic energy.", "Which energy increases as a ball speeds up?", ["Kinetic", "Chemical", "Gravitational potential"], 0, "Kinetic energy increases with speed."],
  ],
  English: [
    ["Finding the main idea", "The main idea is the central point a passage communicates. Supporting details explain or illustrate that point.", "A passage about buses, trains and cycles may explain different ways to get to school.", "What should a one-sentence summary focus on?", ["Every detail", "The longest word", "The central point"], 2, "A summary captures the central point and leaves out minor details."],
    ["Claims and evidence", "A claim presents an idea that a writer wants readers to accept. Evidence supports it with relevant facts, observations or examples.", "A library could support a claim about demand by reporting how many books were borrowed.", "Which best supports a claim that borrowing increased?", ["A survey comment", "Monthly borrowing totals", "The library name"], 1, "Monthly totals can show whether the number increased over time."],
  ],
  "Social Studies": [
    ["Reading a map", "Maps use symbols to represent places and features. A legend explains what the symbols mean.", "A blue line may show a river. Check the legend to confirm.", "Where do you check the meaning of a symbol?", ["Legend", "Page number", "Title"], 0, "The legend identifies symbols used on the map."],
    ["Primary and secondary sources", "A primary source is direct evidence from the period or event being studied. A secondary source analyses or interprets evidence later.", "A diary from an event is a primary source. A historian’s later account is a secondary source.", "Which is a primary source for a historical event?", ["A recent textbook", "An eyewitness diary", "A modern documentary"], 1, "An eyewitness diary records a firsthand account."],
  ],
};

export function getLesson(grade: Grade, subject: Subject): Lesson {
  const [title, concept, example, question, options, answer, explanation] =
    subject === "Mathematics" ? math[grade] : foundation[subject][grade <= 8 ? 0 : 1];
  return { title, concept, example, question, options, answer, explanation };
}

export function checkAnswer(lesson: Lesson, selected: number) {
  return Number.isInteger(selected) && selected >= 0 && selected < lesson.options.length && selected === lesson.answer;
}

export function lessonKey(grade: Grade, subject: Subject) {
  return `${grade}:${subject}`;
}
