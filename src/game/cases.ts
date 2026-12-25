import { PATIENT_DIAGNOSES, type PatientDiagnosisSlot } from "../data/patientDiagnoses";
import { EXAM_QUESTIONS } from "../data/examQuestions";
import { TOOLS, type Boss, type Tool } from "./types";

export const FALLBACK_LABEL = "UNCODED CASE";
const FALLBACK_SYMPTOM = "No symptoms charted.";
const FALLBACK_DAMAGE = 10;

/** A diagnosis slot after blanks and bad values have been made safe. */
export interface ActiveCase {
  label: string;
  symptom: string;
  note: string;
  tool: Tool;
  damage: number;
  attack?: PatientDiagnosisSlot["attack"];
  words: string[];
  /** Exam only: answers A to D, in tool order. */
  answers?: string[];
  /** True when the author has not written this slot yet. */
  blank: boolean;
}

/** With no slots at all, one neutral case per tool keeps the match playable. */
export function caseCount(slots: readonly PatientDiagnosisSlot[] = PATIENT_DIAGNOSES): number {
  return slots.length || TOOLS.length;
}

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

export function getCase(
  index: number,
  slots: readonly PatientDiagnosisSlot[] = PATIENT_DIAGNOSES,
): ActiveCase {
  const slot: Partial<PatientDiagnosisSlot> = slots[index] ?? {};
  const label = text(slot.diagnosisLabel);
  const symptom = text(slot.symptomBubble);
  const damage = Number(slot.bossHpDamage);
  return {
    label: label || FALLBACK_LABEL,
    symptom: symptom || (label ? "" : FALLBACK_SYMPTOM),
    note: text(slot.dischargeNote),
    tool: TOOLS.includes(slot.requiredTool as Tool)
      ? (slot.requiredTool as Tool)
      : TOOLS[Math.abs(index) % TOOLS.length],
    damage: Number.isFinite(damage) && damage > 0 ? damage : FALLBACK_DAMAGE,
    attack: slot.attack,
    words: (Array.isArray(slot.randomWords) ? slot.randomWords : []).map(text).filter(Boolean),
    blank: !label && !symptom,
  };
}

const EXAM_DAMAGE = 10;

function getQuestion(index: number): ActiveCase {
  const q = EXAM_QUESTIONS[index];
  if (!q) return { ...getCase(index, []), blank: true };
  return {
    label: text(q.question) || FALLBACK_LABEL,
    symptom: "", note: "", words: [], blank: false,
    answers: TOOLS.map((_, i) => text(q.answers?.[i])),
    tool: TOOLS[Math.max(0, "ABCD".indexOf(q.correct))],
    damage: EXAM_DAMAGE,
  };
}

/** The case or exam question the boss is showing right now. */
export const currentCase = (b: Boss): ActiveCase =>
  b.stage === "exam" ? getQuestion(b.caseIdx) : getCase(b.caseIdx);

export const stageCount = (stage: Boss["stage"]): number =>
  stage === "exam" ? EXAM_QUESTIONS.length || TOOLS.length : caseCount();
