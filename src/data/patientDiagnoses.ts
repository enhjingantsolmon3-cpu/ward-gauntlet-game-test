/**
 * PATIENT DIAGNOSES: the only file you need to edit to add your jokes.
 *
 * The game engine reads every diagnosis from the array below and nowhere else.
 *
 * How it plays:
 *  - The patient cycles through these slots in shuffled order.
 *  - `diagnosisLabel` and `symptomBubble` appear in the patient's speech bubble.
 *  - Three hits with `requiredTool` (up to six for a team of ten) discharge the case, and `dischargeNote`
 *    (if you wrote one) replaces the bubble for a moment.
 *
 * Rules of thumb:
 *  - Label: up to about 28 characters fits on one line (2 lines max).
 *  - Symptom and discharge note: up to about 90 characters (3 lines max).
 *    Longer text is cut with "..." and never breaks the layout.
 *  - Add or delete slots freely. An empty array is fine too.
 *  - A blank symptom is left out. A blank label shows as "UNCODED CASE", so unfinished slots are safe.
 *  - Every player must run the same build, so rebuild after editing.
 */

/** One joke slot: a case the patient can present with. */
export interface PatientDiagnosisSlot {
  /** Unique key for this slot. Not shown to players. */
  id: string;
  /** LEAVE AS YOUR OWN JOKE */
  diagnosisLabel: string;
  /** LEAVE AS YOUR OWN JOKE */
  symptomBubble: string;
  /** Optional punchline shown on heal/defeat */
  dischargeNote?: string;
  /** The tool that treats this case. Any other tool gets "WRONG ORDER!". */
  requiredTool: "SYRINGE" | "STETHOSCOPE" | "DEFIB" | "CLIPBOARD";
  /**
   * Heal-damage per correct hit. Discharging the case adds a bonus of twice
   * this. The patient has 220 HP solo, rising to 1000 for a team of ten;
   * 8 to 14 is a good range.
   */
  bossHpDamage: number;
  /**
   * Optional signature attack, used most of the time while this case is up.
   *  - "MIDDLE_FINGERS": aimed pixel hands.
   *  - "RANDOM_WORDS": drifting words taken from `randomWords`.
   * Leave it out for the standard mix (germs, pills, shockwave, EKG line).
   */
  attack?: "MIDDLE_FINGERS" | "RANDOM_WORDS";
  /** Words this patient mutters in the bubble and throws. Up to 10 letters each. */
  randomWords?: string[];
}

/** Add your own jokes here. The game engine reads from this array only. */
export const PATIENT_DIAGNOSES: PatientDiagnosisSlot[] = [
  {
    id: "c7-radiculopathy",
    diagnosisLabel: "C7 CERVICAL RADICULOPATHY",
    symptomBubble: "", // your joke here
    dischargeNote: "", // your joke here
    requiredTool: "SYRINGE",
    bossHpDamage: 10,
    attack: "MIDDLE_FINGERS",
  },
  {
    id: "tangentiality",
    diagnosisLabel: "TANGENTIALITY",
    symptomBubble: "", // your joke here; the random words show either way
    dischargeNote: "", // your joke here
    requiredTool: "STETHOSCOPE",
    bossHpDamage: 10,
    attack: "RANDOM_WORDS",
    randomWords: [
      "TEASPOON", "TUESDAY", "GIRAFFE", "PARKING", "VELCRO", "MY COUSIN", "SOUP",
      "1987", "STAPLER", "NORWAY", "TROMBONE", "THE MOON", "COUPONS", "PIGEON",
    ],
  },
  { id: "slot-03", diagnosisLabel: "", symptomBubble: "", dischargeNote: "", requiredTool: "DEFIB", bossHpDamage: 14 },
  { id: "slot-04", diagnosisLabel: "", symptomBubble: "", dischargeNote: "", requiredTool: "CLIPBOARD", bossHpDamage: 10 },
  { id: "slot-05", diagnosisLabel: "", symptomBubble: "", dischargeNote: "", requiredTool: "SYRINGE", bossHpDamage: 10 },
  { id: "slot-06", diagnosisLabel: "", symptomBubble: "", dischargeNote: "", requiredTool: "STETHOSCOPE", bossHpDamage: 10 },
  { id: "slot-07", diagnosisLabel: "", symptomBubble: "", dischargeNote: "", requiredTool: "DEFIB", bossHpDamage: 14 },
  { id: "slot-08", diagnosisLabel: "", symptomBubble: "", dischargeNote: "", requiredTool: "CLIPBOARD", bossHpDamage: 10 },
];
