import type { PatientDiagnosisSlot } from "../data/patientDiagnoses";

export type Tool = PatientDiagnosisSlot["requiredTool"];
export const TOOLS: readonly Tool[] = ["SYRINGE", "STETHOSCOPE", "DEFIB", "CLIPBOARD"];

/** What a player picked on the title screen. Numbers index into render/palette. */
export interface Look {
  name: string;
  scrub: number;
  cap: number;
  skin: number;
}

export interface Input {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
}

export type Pose = "idle" | "run" | "air" | "climb";

export interface Stats {
  heal: number;
  correct: number;
  wrong: number;
  revives: number;
  downs: number;
}

export interface PlayerState {
  id: string;
  look: Look;
  bot: boolean;
  online: boolean;
  /** Feet centre. */
  x: number;
  y: number;
  face: 1 | -1;
  pose: Pose;
  tool: number;
  hp: number;
  /** Seconds of invulnerability left. */
  inv: number;
  downed: boolean;
  /** Revive meter, 0 to 1. */
  revive: number;
  /** Seconds since this player dropped. */
  offT: number;
  charges: number;
  cd: number;
  useSeq: number;
  stats: Stats;
}

export type AttackKind = "germs" | "pills" | "shock" | "line" | "fingers" | "words" | "quiz";

export interface Boss {
  /** The patient first, then the professor's final exam. */
  stage: "patient" | "exam";
  /** Above 0 while the professor walks in. Nobody can hit or be hit. */
  introT: number;
  hp: number;
  max: number;
  caseIdx: number;
  bag: number[];
  hits: number;
  /** Correct hits that close a case. Bigger teams need more. */
  need: number;
  /** Seconds the current case has been active. */
  caseT: number;
  /** Above 0 while the discharge note is showing. */
  solvedT: number;
  hint: boolean;
  atk: AttackKind | null;
  /** Counts down: rest time when atk is null, wind-up time otherwise. */
  atkT: number;
  hurt: number;
  solved: number;
}

export interface Shot {
  id: number;
  by: string;
  tool: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
}

export interface Hazard {
  id: number;
  k: "germ" | "pill" | "shock" | "line" | "finger" | "word" | "quiz";
  /** For words: index into the active case's word list. */
  v?: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Age in seconds. Negative while telegraphed or delayed, and harmless then. */
  t: number;
}

export type EventKind =
  | "heal" | "wrong" | "hurt" | "down" | "revive" | "solve"
  | "exam" | "coffee" | "win" | "lose" | "fire" | "windup" | "attack" | "start";

/** One-shot happenings that drive sound and particles on every client. */
export interface GameEvent {
  n: number;
  at: number;
  k: EventKind;
  x: number;
  y: number;
  v: number;
  id: string;
}

export interface GameState {
  phase: "lobby" | "play" | "end";
  round: number;
  t: number;
  seed: number;
  nextId: number;
  players: Record<string, PlayerState>;
  boss: Boss;
  shots: Shot[];
  hazards: Hazard[];
  /** The heart pickup, when one is out. */
  coffee: { x: number; y: number; t: number } | null;
  coffeeT: number;
  /** Guests waiting for a seat, first come first served. */
  queue: { id: string; look: Look }[];
  events: GameEvent[];
  eventSeq: number;
  win: boolean;
  /** Seconds since the match ended. */
  overT: number;
}

/** A client's report about its own player, sent to the host. */
export interface MeMsg {
  k: "me";
  r: number;
  x: number;
  y: number;
  f: number;
  p: Pose;
  tool: number;
  use: number;
}
