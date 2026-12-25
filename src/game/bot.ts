import { currentCase } from "./cases";
import { FLOOR, LADDERS, PLATFORMS } from "./constants";
import { newMover, type Mover, move } from "./movement";
import { activePlayers, applyMe, hazardHits, moveProjectiles } from "./sim";
import { TOOLS, type GameState, type Input, type PlayerState } from "./types";

/** CPU interns: enough skill to help a solo tester and to revive people. */

interface Brain { mover: Mover; round: number; use: number; cd: number; plan: Partial<Input> | null; planT: number }
const brains = new WeakMap<object, Map<string, Brain>>();

export function stepBots(owner: object, s: GameState, dt: number): void {
  let mine = brains.get(owner);
  if (!mine) brains.set(owner, (mine = new Map()));
  for (const p of Object.values(s.players)) {
    if (!p.bot) continue;
    let b = mine.get(p.id);
    if (!b || b.round !== s.round) {
      b = { mover: newMover(p.x, p.y), round: s.round, use: p.useSeq, cd: 0, plan: null, planT: 0 };
      mine.set(p.id, b);
    }
    b.cd -= dt;
    b.planT -= dt;
    const inp = p.downed || s.phase !== "play" ? idle() : think(s, p, b);
    move(b.mover, inp, dt);
    const m = b.mover;
    const wanted = TOOLS.indexOf(currentCase(s.boss).tool);
    // Bots only know the right tool once the hint is up, the same as people.
    const tool = s.boss.hint ? wanted : p.tool;
    applyMe(s, p.id, { k: "me", r: s.round, x: m.x, y: m.y, f: m.face, p: m.pose, tool, use: b.use });
  }
}

const idle = (): Input => ({ left: false, right: false, up: false, down: false, jump: false });

function think(s: GameState, p: PlayerState, b: Brain): Input {
  const m = b.mover;
  const inp = idle();
  const mate = activePlayers(s).find((q) => q.downed && q.id !== p.id);
  const slot = Object.keys(s.players).indexOf(p.id);
  let goal = 190 + ((slot * 3) % 8) * 7;

  if (mate) {
    goal = mate.x;
    if (mate.y < m.y - 12 || m.climbing) {
      const [low, mid] = PLATFORMS;
      if (mate.y >= mid.y - 4 && mate.y < low.y - 4) {
        goal = LADDERS[0].x;
        inp.up = Math.abs(m.x - goal) < 4;
      } else if (m.y > low.y + 2) {
        goal = 90;
        inp.jump = Math.abs(m.x - goal) < 20;
      } else if (mate.y < low.y - 4) {
        goal = LADDERS[1].x;
        inp.up = Math.abs(m.x - goal) < 4;
      }
    } else if (mate.y > m.y + 12) inp.down = !m.downHeld;
  } else if (s.coffee && s.coffee.y === FLOOR && p.hp < 2) goal = s.coffee.x;
  else if (m.y < FLOOR) inp.down = !m.downHeld;

  const gap = goal - m.x;
  if (Math.abs(gap) > 3) inp[gap > 0 ? "right" : "left"] = true;
  else if (!mate) m.face = 1;

  dodge(s, p, b, inp);
  if (!mate && s.boss.hint && s.boss.solvedT <= 0 && b.cd <= 0 && m.x > 185 && m.y > FLOOR - 40 && Math.abs(gap) < 6) {
    m.face = 1;
    b.use++;
    b.cd = 0.95;
  }
  return inp;
}

const ESCAPES: Partial<Input>[] = [
  { left: true }, { right: true }, { jump: true }, { left: true, jump: true }, { right: true, jump: true },
];
const LOOKAHEAD = 0.95;
const REACTION = 0.13;

/** Tries each escape in a short simulation and keeps the first one that avoids a hit. */
function dodge(s: GameState, p: PlayerState, b: Brain, inp: Input): void {
  if (b.planT <= 0) {
    b.planT = REACTION;
    b.plan = null;
    if (s.hazards.length && p.inv <= 0 && !survives(s, p, b.mover, inp))
      b.plan = ESCAPES.find((e) => survives(s, p, b.mover, { ...idle(), ...e })) ?? null;
  }
  if (b.plan) Object.assign(inp, idle(), b.plan);
}

function survives(s: GameState, p: PlayerState, mover: Mover, inp: Input): boolean {
  const m = { ...mover };
  const ghost = { ...p };
  const world = { shots: [], hazards: s.hazards.map((h) => ({ ...h })) } as unknown as GameState;
  const dt = 1 / 30;
  for (let t = 0; t < LOOKAHEAD; t += dt) {
    move(m, inp, dt);
    moveProjectiles(world, dt);
    ghost.x = m.x;
    ghost.y = m.y;
    if (world.hazards.some((h) => hazardHits(h, ghost))) return false;
  }
  return true;
}
