import { currentCase, stageCount } from "./cases";
import {
  BOSS_BOX, BOSS_MOUTH, COFFEE_SPOTS, FLOOR, H, HITS_TO_DISCHARGE, MAX_CHARGES, MAX_PLAYERS, MAX_X, MIN_X,
  PLATFORMS, PLAYER_H, PLAYER_W, START_HEARTS, TOOL_SPECS,
} from "./constants";
import { TOOLS, type AttackKind, type EventKind, type GameState, type Hazard, type Look, type MeMsg, type PlayerState, type Pose } from "./types";

/**
 * Host-side rules. The whole match lives in one plain-JSON GameState, so any
 * client can take over as host from the last snapshot it received.
 */

/** Health by stage: solo base, extra for players 2 to 4, extra for each one after that. */
const BOSS_HP = { patient: [220, 140, 60], exam: [120, 80, 35] } as const;
const SMALL_TEAM = 4;
const INTRO_SECONDS = 3.2;
const COFFEE_EVERY = 8;
const COFFEE_LIFE = 12;
/** How long a dropped guest keeps their seat when others are waiting. */
const SEAT_HOLD_SECONDS = 20;
const CASE_SECONDS = 16;
const HINT_SECONDS = { patient: 5, exam: 9 };
const NOTE_SECONDS = 1.9;
const TOUCH_SECONDS = 0.25;
const REVIVE_SECONDS = 2.2;
const POSES: readonly Pose[] = ["idle", "run", "air", "climb"];

export function createState(seed = (Math.random() * 2 ** 31) | 0): GameState {
  return {
    phase: "lobby", round: 0, t: 0, seed, nextId: 1, players: {},
    boss: newBoss(1), shots: [], hazards: [], coffee: null, coffeeT: COFFEE_EVERY,
    queue: [], events: [], eventSeq: 0, win: false, overT: 0,
  };
}

function newBoss(players: number, stage: GameState["boss"]["stage"] = "patient"): GameState["boss"] {
  const [base, extra, late] = BOSS_HP[stage];
  const crowd = Math.max(0, players - SMALL_TEAM);
  const max = base + extra * Math.max(0, players - 1 - crowd) + late * crowd;
  return {
    stage, introT: 0,
    hp: max, max, caseIdx: 0, bag: [], hits: 0, need: HITS_TO_DISCHARGE + Math.ceil(crowd / 2), caseT: 0, solvedT: 0, hint: false,
    atk: null, atkT: 2.6, hurt: 0, solved: 0,
  };
}

function rand(s: GameState): number {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
}

export function emit(s: GameState, k: EventKind, x = 0, y = 0, v = 0, id = ""): void {
  s.events.push({ n: ++s.eventSeq, at: s.t, k, x: Math.round(x), y: Math.round(y), v, id });
}

/* ------------------------------------------------------------- players */

const clampInt = (v: unknown, max: number): number => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0;
};

export function cleanLook(raw: unknown): Look {
  const l = (raw ?? {}) as Partial<Look>;
  const name = String(l.name ?? "").replace(/[\p{C}]/gu, "").trim();
  return {
    name: [...name].slice(0, 8).join("") || "INTERN",
    scrub: clampInt(l.scrub, 15),
    cap: clampInt(l.cap, 15),
    skin: clampInt(l.skin, 15),
  };
}

const newStats = () => ({ heal: 0, correct: 0, wrong: 0, revives: 0, downs: 0 });

function resetPlayer(p: PlayerState, slot: number): void {
  Object.assign(p, {
    x: 28 + slot * 22, y: FLOOR, face: 1, pose: "idle", hp: START_HEARTS, inv: 2,
    downed: false, revive: 0, charges: 1, cd: 0, stats: newStats(),
  });
}

/** Adds a player, or refreshes their look. Returns false when the ward is full. */
export function upsertPlayer(s: GameState, id: string, look: unknown, bot = false): boolean {
  const known = s.players[id];
  if (known) {
    known.look = cleanLook(look);
    known.online = true;
    known.offT = 0;
    return true;
  }
  if (Object.keys(s.players).length >= MAX_PLAYERS) {
    const all = Object.values(s.players);
    const spare = all.find((p) => !p.online && (s.phase !== "play" || p.offT > SEAT_HOLD_SECONDS)) ?? (bot ? undefined : all.find((p) => p.bot));
    if (!spare) return false;
    delete s.players[spare.id];
  }
  const p: PlayerState = {
    id, look: cleanLook(look), bot, online: true, x: 0, y: FLOOR, face: 1, pose: "idle",
    tool: Object.keys(s.players).length % TOOLS.length, hp: START_HEARTS, inv: 2, downed: false,
    revive: 0, offT: 0, charges: 1, cd: 0, useSeq: 0, stats: newStats(),
  };
  resetPlayer(p, Object.keys(s.players).length);
  s.players[id] = p;
  return true;
}

/**
 * Seats a guest, or queues them when the ward is full. With `watch` set they
 * leave the queue and only spectate. Repeat calls are safe.
 */
export function requestSeat(s: GameState, id: string, look: unknown, watch: boolean): void {
  const place = s.queue.findIndex((q) => q.id === id);
  if (watch) {
    if (place >= 0) s.queue.splice(place, 1);
    if (s.players[id]) removePlayer(s, id);
    return;
  }
  if (s.players[id] || (place <= 0 && (place === 0 || !s.queue.length))) {
    if (upsertPlayer(s, id, look)) {
      if (place >= 0) s.queue.splice(place, 1);
      return;
    }
  }
  if (place < 0) s.queue.push({ id, look: cleanLook(look) });
}

/** Moves waiting guests into free seats, in order. */
export function fillSeats(s: GameState): void {
  while (s.queue.length && upsertPlayer(s, s.queue[0].id, s.queue[0].look)) s.queue.shift();
}

export function removePlayer(s: GameState, id: string): void {
  const p = s.players[id];
  if (!p) return;
  // Mid-match, keep the record so a dropped guest returns to the same stats.
  if (s.phase === "lobby" || p.bot) delete s.players[id];
  else p.online = false;
}

export const activePlayers = (s: GameState): PlayerState[] =>
  Object.values(s.players).filter((p) => p.online);

/** Applies a client's report. Values come off the network, so nothing is trusted. */
export function applyMe(s: GameState, id: string, m: MeMsg): void {
  const p = s.players[id];
  if (!p || m.r !== s.round || ![m.x, m.y, m.use, m.tool].every(Number.isFinite)) return;
  p.x = Math.min(MAX_X, Math.max(MIN_X, m.x));
  p.y = Math.min(FLOOR, Math.max(0, m.y));
  p.face = m.f < 0 ? -1 : 1;
  p.pose = POSES.includes(m.p) ? m.p : "idle";
  p.tool = clampInt(m.tool, TOOLS.length - 1);
  if (m.use !== p.useSeq) {
    p.useSeq = m.use;
    if (s.phase === "play" && !p.downed && p.cd <= 0) fire(s, p);
  }
}

function fire(s: GameState, p: PlayerState): void {
  const spec = TOOL_SPECS[TOOLS[p.tool]];
  p.cd = spec.cooldown * 0.85; // slack for network jitter; the client enforces the full value
  s.shots.push({
    id: s.nextId++, by: p.id, tool: p.tool, x: p.x + p.face * 8, y: p.y - 9,
    vx: spec.vx * p.face, vy: spec.vy, t: 0,
  });
  emit(s, "fire", p.x, p.y, p.tool, p.id);
}

/* --------------------------------------------------------------- match */

export function startGame(s: GameState): void {
  for (const p of Object.values(s.players)) if (!p.online) delete s.players[p.id];
  const list = Object.values(s.players);
  list.forEach(resetPlayer);
  Object.assign(s, { phase: "play", round: s.round + 1, shots: [], hazards: [], coffee: null, coffeeT: COFFEE_EVERY, win: false, overT: 0, t: 0, events: [] });
  s.boss = newBoss(list.length);
  nextCase(s);
  emit(s, "start");
}

export function toLobby(s: GameState): void {
  s.phase = "lobby";
  s.round++;
  s.shots = [];
  s.hazards = [];
  s.coffee = null;
  for (const p of Object.values(s.players)) if (!p.online) delete s.players[p.id];
  Object.values(s.players).forEach(resetPlayer);
  s.boss = newBoss(1);
}

function nextCase(s: GameState): void {
  const b = s.boss;
  if (!b.bag.length) {
    b.bag = Array.from({ length: stageCount(b.stage) }, (_, i) => i);
    for (let i = b.bag.length - 1; i > 0; i--) {
      const j = Math.floor(rand(s) * (i + 1));
      [b.bag[i], b.bag[j]] = [b.bag[j], b.bag[i]];
    }
    // Avoid showing the same case twice in a row across a reshuffle.
    if (b.bag.length > 1 && b.bag[b.bag.length - 1] === b.caseIdx) b.bag.reverse();
  }
  b.caseIdx = b.bag.pop()!;
  b.hits = 0;
  b.caseT = 0;
  b.solvedT = 0;
  // Unwritten slots give no clue in the text, so show the tool straight away.
  b.hint = currentCase(b).blank;
}

/** Motion shared by the host and by clients extrapolating between snapshots. */
export function moveProjectiles(s: GameState, dt: number): void {
  for (const o of s.shots) {
    o.t += dt;
    o.vy += TOOL_SPECS[TOOLS[o.tool]].gravity * dt;
    o.x += o.vx * dt;
    o.y += o.vy * dt;
  }
  for (const h of s.hazards) {
    h.t += dt;
    if (h.t < 0) continue;
    if (h.k === "germ" || h.k === "quiz") h.vy += 200 * dt;
    if (h.k === "pill") {
      h.vy += 520 * dt;
      if (h.y + h.vy * dt > FLOOR - 5) h.vy = -80;
    }
    h.x += h.vx * dt;
    h.y += h.vy * dt;
  }
}

export function step(s: GameState, dt: number): void {
  s.t += dt;
  s.events = s.events.filter((e) => s.t - e.at < 0.6 && e.at <= s.t);
  if (s.phase === "end") s.overT += dt;
  if (s.phase !== "play") return;
  moveProjectiles(s, dt);
  for (const p of Object.values(s.players)) {
    p.cd = Math.max(0, p.cd - dt);
    p.inv = Math.max(0, p.inv - dt);
    if (!p.online) p.offT += dt;
  }
  if (s.boss.introT > 0) {
    s.boss.introT -= dt;
    return;
  }
  stepBoss(s, dt);
  stepShots(s);
  stepHazards(s);
  stepCoffee(s, dt);
  stepRevives(s, dt);
  if (s.boss.hp <= 0) return s.boss.stage === "patient" ? startExam(s) : finish(s, true);
  const team = activePlayers(s);
  if (team.length && team.every((p) => p.downed)) finish(s, false);
}

/** The patient is cured, so the professor walks in. Everyone gets back up. */
function startExam(s: GameState): void {
  const team = activePlayers(s);
  const { caseIdx, solved } = s.boss;
  s.boss = { ...newBoss(team.length, "exam"), introT: INTRO_SECONDS, caseIdx, solved, atkT: 1.8 };
  s.shots = [];
  s.hazards = [];
  for (const p of team) {
    if (p.downed) Object.assign(p, { downed: false, hp: 1, revive: 0 });
    p.inv = 1.5;
  }
  nextCase(s);
  emit(s, "exam", 320, 110);
}

/** Coffee is the heal pack: it gives back one heart to anyone missing one. */
function stepCoffee(s: GameState, dt: number): void {
  const c = s.coffee;
  if (!c) {
    s.coffeeT -= dt;
    if (s.coffeeT <= 0) s.coffee = { ...COFFEE_SPOTS[Math.floor(rand(s) * COFFEE_SPOTS.length)], t: 0 };
    return;
  }
  c.t += dt;
  const p = activePlayers(s).find((q) => !q.downed && q.hp < START_HEARTS && Math.abs(q.x - c.x) < 11 && Math.abs(q.y - c.y) < 14);
  if (p) {
    p.hp++;
    emit(s, "coffee", c.x, c.y - 10, 1, p.id);
  }
  if (p || c.t > COFFEE_LIFE) {
    s.coffee = null;
    s.coffeeT = COFFEE_EVERY;
  }
}

function finish(s: GameState, win: boolean): void {
  s.phase = "end";
  s.win = win;
  s.overT = 0;
  s.hazards = [];
  s.coffee = null;
  s.shots = [];
  s.boss.atk = null;
  emit(s, win ? "win" : "lose", 320, 110);
}

function stepShots(s: GameState): void {
  s.shots = s.shots.filter((o) => {
    const spec = TOOL_SPECS[TOOLS[o.tool]];
    if (o.x + spec.r > BOSS_BOX.x0 && o.y + spec.r > BOSS_BOX.y0 && o.y - spec.r < BOSS_BOX.y1) {
      treat(s, o.by, o.tool, o.x, o.y);
      return false;
    }
    return o.t < spec.life && o.x > -10 && o.y < FLOOR;
  });
}

function treat(s: GameState, by: string, toolIdx: number, x: number, y: number): void {
  const b = s.boss;
  const p = s.players[by];
  const c = currentCase(b);
  const heal = (amount: number) => {
    const done = Math.min(b.hp, amount);
    b.hp -= done;
    if (p) p.stats.heal += done;
    return done;
  };
  if (b.solvedT > 0) {
    heal(1);
    return;
  }
  if (TOOLS[toolIdx] !== c.tool) {
    heal(1);
    b.hint = true;
    if (p) p.stats.wrong++;
    emit(s, "wrong", x, y, 1, by);
    return;
  }
  b.hurt = 0.25;
  b.hits++;
  if (p) p.stats.correct++;
  emit(s, "heal", x, y, heal(c.damage), by);
  if (b.hits >= b.need) {
    heal(c.damage * 2);
    b.solved++;
    b.solvedT = NOTE_SECONDS;
    if (p) p.charges = Math.min(MAX_CHARGES, p.charges + 1);
    emit(s, "solve", 322, 96, b.caseIdx, by);
  }
}

/* ---------------------------------------------------------------- boss */

function stepBoss(s: GameState, dt: number): void {
  const b = s.boss;
  b.hurt = Math.max(0, b.hurt - dt);
  if (b.solvedT > 0) {
    b.solvedT -= dt;
    if (b.solvedT <= 0) nextCase(s);
  } else {
    b.caseT += dt;
    if (b.caseT > HINT_SECONDS[b.stage]) b.hint = true;
    if (b.caseT > CASE_SECONDS) nextCase(s);
  }

  const angry = b.hp < b.max * 0.5;
  b.atkT -= dt;
  if (b.atkT > 0) return;
  if (!b.atk) {
    const kinds: AttackKind[] = ["germs", "pills", "shock", "line"];
    b.atk = kinds[Math.floor(rand(s) * kinds.length)];
    const sig = currentCase(b).attack;
    if (b.stage === "exam") {
      if (b.atk === "germs" || b.atk === "pills") b.atk = "quiz";
    } else if (b.solvedT <= 0 && sig && rand(s) < 0.75) b.atk = sig === "MIDDLE_FINGERS" ? "fingers" : "words";
    b.atkT = angry ? 0.6 : 0.8;
    emit(s, "windup", BOSS_MOUTH.x, BOSS_MOUTH.y);
    return;
  }
  attack(s, b.atk, angry);
  emit(s, "attack", BOSS_MOUTH.x, BOSS_MOUTH.y);
  b.atk = null;
  b.atkT = (angry ? 1.7 : 2.2) + rand(s) * 0.6;
}

function attack(s: GameState, kind: AttackKind, angry: boolean): void {
  const add = (h: Omit<Hazard, "id">) => s.hazards.push({ id: s.nextId++, ...h });
  const targets = activePlayers(s).filter((p) => !p.downed);
  const pick = () => targets[Math.floor(rand(s) * targets.length)];
  if (kind === "germs" || kind === "quiz") {
    for (let i = 0; i < (angry ? 4 : 3); i++) {
      const p = pick();
      const flight = 1.15 + rand(s) * 0.5;
      const tx = (p?.x ?? 120) + (i ? (rand(s) - 0.5) * 120 : 0);
      const ty = (p?.y ?? FLOOR) - 8;
      add({
        k: kind === "quiz" ? "quiz" : "germ", x: BOSS_MOUTH.x, y: BOSS_MOUTH.y, t: -i * 0.12,
        vx: (tx - BOSS_MOUTH.x) / flight,
        vy: (ty - BOSS_MOUTH.y - 100 * flight * flight) / flight,
      });
    }
  } else if (kind === "fingers") {
    const p = pick();
    const aim = Math.atan2((p?.y ?? FLOOR) - 9 - BOSS_MOUTH.y, (p?.x ?? 120) - BOSS_MOUTH.x);
    for (let i = 0; i < (angry ? 4 : 3); i++) {
      // The first is aimed; the rest fan out above and below it.
      const a = aim + [0, 0.24, -0.24, 0.48][i];
      add({ k: "finger", x: BOSS_MOUTH.x - 14, y: BOSS_MOUTH.y, vx: Math.cos(a) * 135, vy: Math.sin(a) * 135, t: -i * 0.18 });
    }
  } else if (kind === "words") {
    const words = Math.max(1, currentCase(s.boss).words.length);
    for (let i = 0; i < (angry ? 4 : 3); i++) {
      const y = (i ? [FLOOR, 154, 122, 88][Math.floor(rand(s) * 4)] : (pick()?.y ?? FLOOR)) - 8;
      add({ k: "word", x: 270, y, vx: -88, vy: 0, t: -i * 0.75, v: Math.floor(rand(s) * words) });
    }
  } else if (kind === "pills") {
    for (let i = 0; i < (angry ? 3 : 2); i++) add({ k: "pill", x: 262, y: 176, vx: -105, vy: 0, t: -i * 0.75 });
  } else if (kind === "shock") {
    for (let i = 0; i < (angry ? 2 : 1); i++) add({ k: "shock", x: 262, y: FLOOR, vx: -140, vy: 0, t: -i * 0.7 });
  } else {
    const levels = [FLOOR, ...PLATFORMS.map((p) => p.y)];
    const nearest = (y: number) => levels.reduce((a, l) => (Math.abs(l - y) < Math.abs(a - y) ? l : a));
    const first = nearest(pick()?.y ?? FLOOR);
    add({ k: "line", x: 0, y: first, vx: 0, vy: 0, t: -1.1 });
    if (angry) {
      const rest = levels.filter((l) => l !== first);
      add({ k: "line", x: 0, y: rest[Math.floor(rand(s) * rest.length)], vx: 0, vy: 0, t: -1.5 });
    }
  }
}

export const LINE_LIFE = 0.32;

export function hazardHits(h: Hazard, p: PlayerState): boolean {
  if (h.t < 0) return false;
  const dx = Math.abs(p.x - h.x);
  const top = p.y - PLAYER_H + 3;
  switch (h.k) {
    case "line": return h.t < LINE_LIFE && p.y > h.y - 9 && top < h.y - 4;
    case "shock": return dx < PLAYER_W / 2 + 4 && p.y > h.y - 12;
    case "word": return dx < PLAYER_W / 2 + 12 && h.y + 3 > top && h.y - 3 < p.y;
    default: return dx < PLAYER_W / 2 + 3 && h.y + 3 > top && h.y - 3 < p.y;
  }
}

function stepHazards(s: GameState): void {
  s.hazards = s.hazards.filter((h) => {
    for (const p of activePlayers(s)) {
      if (p.downed || p.inv > 0 || !hazardHits(h, p)) continue;
      p.hp--;
      p.inv = 2;
      emit(s, "hurt", p.x, p.y - 10, 1, p.id);
      if (p.hp <= 0) {
        p.hp = 0;
        p.inv = 0;
        p.downed = true;
        p.revive = 0;
        p.stats.downs++;
        emit(s, "down", p.x, p.y - 14, 0, p.id);
      }
      if (h.k !== "shock" && h.k !== "line") return false;
    }
    if (h.k === "line") return h.t < LINE_LIFE;
    return h.x > -30 && h.y > -12 && h.y < (h.k === "pill" || h.k === "shock" ? H : FLOOR - 2);
  });
}

/** Touching a downed teammate spends a charge at once, or fills a slower meter. */
function stepRevives(s: GameState, dt: number): void {
  for (const p of activePlayers(s)) {
    if (!p.downed) continue;
    const near = activePlayers(s).filter((q) => !q.downed && Math.abs(q.x - p.x) < 14 && Math.abs(q.y - p.y) < 16);
    const helper = near.find((q) => q.charges > 0) ?? near[0];
    if (!helper) {
      p.revive = Math.max(0, p.revive - dt * 0.3);
      continue;
    }
    const before = p.revive;
    p.revive += dt / (helper.charges > 0 ? TOUCH_SECONDS : REVIVE_SECONDS);
    if (p.revive < 1) continue;
    if (helper.charges > 0 && before < 1) helper.charges--;
    helper.stats.revives++;
    p.downed = false;
    p.revive = 0;
    p.hp = 1;
    p.inv = 2.2;
    emit(s, "revive", p.x, p.y - 12, 0, helper.id);
  }
}

/* ------------------------------------------------------------- summary */

export function summary(s: GameState) {
  const team = Object.values(s.players);
  const ranked = [...team].sort((a, b) => b.stats.heal - a.stats.heal || b.stats.revives - a.stats.revives);
  return {
    ranked,
    mvp: ranked[0]?.stats.heal ? ranked[0] : undefined,
    revives: team.reduce((n, p) => n + p.stats.revives, 0),
    solved: s.boss.solved,
    /** Progress through the current stage. */
    healed: Math.round((1 - s.boss.hp / s.boss.max) * 100),
  };
}
