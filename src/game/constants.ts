import type { Tool } from "./types";

export const W = 384;
export const H = 216;
export const FLOOR = 196;
export const MAX_PLAYERS = 10;
export const START_HEARTS = 2;
export const COFFEE_SPOTS = [
  { x: 40, y: 196 }, { x: 212, y: 196 }, { x: 98, y: 154 }, { x: 28, y: 154 },
  { x: 146, y: 122 }, { x: 224, y: 122 }, { x: 96, y: 88 }, { x: 34, y: 88 },
];
export const MAX_CHARGES = 3;
export const HITS_TO_DISCHARGE = 3;

export interface Platform { x0: number; x1: number; y: number }
export interface Ladder { x: number; top: number; bottom: number }

export const PLATFORMS: readonly Platform[] = [
  { x0: 16, x1: 112, y: 154 },
  { x0: 132, x1: 236, y: 122 },
  { x0: 24, x1: 116, y: 88 },
];
export const LADDERS: readonly Ladder[] = [
  { x: 172, top: 122, bottom: FLOOR },
  { x: 60, top: 88, bottom: 154 },
];

export const PLAYER_W = 10;
export const PLAYER_H = 18;
export const MIN_X = 8;
export const MAX_X = 252;

export const BOSS_BOX = { x0: 268, y0: 84, x1: 384, y1: 192 };
export const BOSS_MOUTH = { x: 306, y: 122 };

export interface ToolSpec {
  label: string;
  cooldown: number;
  vx: number;
  vy: number;
  gravity: number;
  life: number;
  r: number;
}
/** Each tool has its own reach, so the right order also means the right spot. */
export const TOOL_SPECS: Record<Tool, ToolSpec> = {
  SYRINGE: { label: "SYRINGE", cooldown: 0.42, vx: 270, vy: 0, gravity: 0, life: 1.1, r: 4 },
  STETHOSCOPE: { label: "STETHO", cooldown: 0.5, vx: 190, vy: 0, gravity: 0, life: 0.62, r: 9 },
  DEFIB: { label: "DEFIB", cooldown: 0.62, vx: 330, vy: 0, gravity: 0, life: 0.24, r: 11 },
  CLIPBOARD: { label: "CHART", cooldown: 0.52, vx: 185, vy: -150, gravity: 420, life: 1.4, r: 6 },
};
