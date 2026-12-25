import { FLOOR, LADDERS, MAX_X, MIN_X, PLATFORMS } from "./constants";
import type { Input, Pose } from "./types";

const SPEED = 92;
const GRAVITY = 900;
const JUMP = 292;
const CLIMB = 62;
const MAX_FALL = 300;

/** Movement state for one body. Each client simulates its own, so jumps feel instant. */
export interface Mover {
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: 1 | -1;
  pose: Pose;
  ground: boolean;
  climbing: boolean;
  coyote: number;
  buffer: number;
  jumpHeld: boolean;
  downHeld: boolean;
}

export const newMover = (x: number, y: number): Mover => ({
  x, y, vx: 0, vy: 0, face: 1, pose: "idle", ground: true, climbing: false,
  coyote: 0, buffer: 0, jumpHeld: false, downHeld: false,
});

export const NO_INPUT: Input = { left: false, right: false, up: false, down: false, jump: false };

/** Advances one body. Returns true on the frame a jump starts. */
export function move(m: Mover, inp: Input, dt: number): boolean {
  const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  const jumpPressed = inp.jump && !m.jumpHeld;
  const downPressed = inp.down && !m.downHeld;
  m.jumpHeld = inp.jump;
  m.downHeld = inp.down;
  if (dir) m.face = dir as 1 | -1;
  m.buffer = jumpPressed ? 0.1 : Math.max(0, m.buffer - dt);

  const ladder = LADDERS.find((l) => Math.abs(m.x - l.x) < 8 && m.y >= l.top - 1 && m.y <= l.bottom + 1);
  if (!ladder) m.climbing = false;
  else if (!m.climbing && ((inp.up && m.y > ladder.top + 1) || (inp.down && m.y < ladder.bottom - 1))) {
    m.climbing = true;
    m.vx = m.vy = 0;
  }

  if (m.climbing && ladder) {
    // Up is both "climb" and "jump" on a keyboard; only a jump-only press leaps off.
    if (jumpPressed && !inp.up) {
      m.climbing = false;
      m.vy = -JUMP;
      m.buffer = 0;
      return true;
    }
    const v = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
    m.vy = 0;
    m.y += v * CLIMB * dt;
    m.x += dir ? dir * 50 * dt : (ladder.x - m.x) * Math.min(1, 12 * dt);
    m.pose = "climb";
    m.buffer = 0;
    if (m.y <= ladder.top || m.y >= ladder.bottom) {
      m.y = m.y <= ladder.top ? ladder.top : ladder.bottom;
      m.climbing = false;
      m.ground = true;
      m.pose = "idle";
    }
    return false;
  }

  m.vx += (dir * SPEED - m.vx) * Math.min(1, (m.ground ? 18 : 10) * dt);
  m.coyote = m.ground ? 0.08 : Math.max(0, m.coyote - dt);
  let jumped = false;
  if (m.buffer > 0 && m.coyote > 0) {
    m.vy = -JUMP;
    m.buffer = m.coyote = 0;
    jumped = true;
  }
  if (!inp.jump && m.vy < -120) m.vy = -120; // short hop on early release
  if (downPressed && m.ground && m.y < FLOOR) m.y += 2; // drop through the grate

  m.vy = Math.min(MAX_FALL, m.vy + GRAVITY * dt);
  const prevY = m.y;
  m.x = Math.min(MAX_X, Math.max(MIN_X, m.x + m.vx * dt));
  m.y += m.vy * dt;
  m.ground = false;
  if (m.vy >= 0) {
    for (const p of PLATFORMS) {
      if (prevY <= p.y + 0.01 && m.y >= p.y && m.x > p.x0 - 4 && m.x < p.x1 + 4) {
        m.y = p.y;
        m.ground = true;
      }
    }
    if (m.y >= FLOOR) {
      m.y = FLOOR;
      m.ground = true;
    }
    if (m.ground) m.vy = 0;
  }
  m.pose = !m.ground ? "air" : Math.abs(m.vx) > 12 ? "run" : "idle";
  return jumped;
}
