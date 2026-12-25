/**
 * FINAL EXAM: the professor's questions. Edit freely.
 *
 * Players answer with their tools: A = Syringe, B = Stethoscope, C = Defib,
 * D = Clipboard. Three hits with the right answer clear a question,
 * or up to six for a team of ten.
 *
 *  - Question: up to about 90 characters.
 *  - Each answer: up to 12 characters.
 *  - An empty array is safe: the professor falls back to "UNCODED CASE".
 */
export interface ExamQuestion {
  question: string;
  /** Answers A, B, C and D. */
  answers: [string, string, string, string];
  correct: "A" | "B" | "C" | "D";
}

export const EXAM_QUESTIONS: ExamQuestion[] = [
  { question: "Which root does the triceps reflex mainly test?", answers: ["C3", "C5", "C7", "T4"], correct: "C" },
  { question: "High levels of which electrolyte cause peaked T waves?", answers: ["Potassium", "Sodium", "Chloride", "Copper"], correct: "A" },
  { question: "How many bones are in the adult human body?", answers: ["186", "206", "226", "246"], correct: "B" },
  { question: "Which valve lies between the left atrium and left ventricle?", answers: ["Aortic", "Tricuspid", "Pulmonic", "Mitral"], correct: "D" },
  { question: "Which cranial nerve moves the lateral rectus?", answers: ["CN III", "CN VI", "CN VII", "CN X"], correct: "B" },
  { question: "A lack of which vitamin causes scurvy?", answers: ["Vitamin A", "Vitamin K", "Vitamin C", "Vitamin D"], correct: "C" },
  { question: "What is the first-line drug for anaphylaxis?", answers: ["Epinephrine", "Aspirin", "Metformin", "Insulin"], correct: "A" },
  { question: "Which organ makes insulin?", answers: ["Liver", "Spleen", "Kidney", "Pancreas"], correct: "D" },
  { question: "How many minutes are in one day?", answers: ["1240", "1440", "1640", "1840"], correct: "B" },
  { question: "What is 7 times 8?", answers: ["54", "58", "56", "63"], correct: "C" },
  { question: "Which planet has the most mass?", answers: ["Jupiter", "Saturn", "Neptune", "Earth"], correct: "A" },
  { question: "Which day comes after the day before Monday?", answers: ["Sunday", "Tuesday", "Friday", "Monday"], correct: "D" },
];
