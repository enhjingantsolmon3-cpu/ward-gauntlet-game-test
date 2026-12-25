import { describe, expect, it } from "vitest";
import { PATIENT_DIAGNOSES } from "../src/data/patientDiagnoses";
import { stepBots } from "../src/game/bot";
import { caseCount, currentCase, getCase } from "../src/game/cases";
import { applyMe, createState, fillSeats, removePlayer, requestSeat, startGame, step, summary, upsertPlayer } from "../src/game/sim";
import { TOOLS, type GameState } from "../src/game/types";

const DT = 1 / 60;
const game = (n: number, bot = false, seed = 7): GameState => {
  const s = createState(seed);
  for (let i = 0; i < n; i++) upsertPlayer(s, "p" + i, { name: "P" + i }, bot);
  startGame(s);
  return s;
};
const quiet = (s: GameState) => (s.boss.atkT = 999);
const run = (s: GameState, secs: number) => {
  for (let i = 0; i < secs * 60 && s.phase === "play"; i++) step(s, DT);
};
const shoot = (s: GameState, id: string, tool: number) => {
  const p = s.players[id];
  p.cd = 0;
  applyMe(s, id, { k: "me", r: s.round, x: 240, y: 196, f: 1, p: "idle", tool, use: p.useSeq + 1 });
  run(s, 0.4);
};

describe("diagnosis slots", () => {
  it("falls back to a neutral case when empty or malformed", () => {
    expect(caseCount([])).toBe(4);
    for (let i = 0; i < 4; i++) expect(getCase(i, []).label).toBe("UNCODED CASE");
    const bad = getCase(0, [{ id: "x", diagnosisLabel: " ", symptomBubble: "", requiredTool: "NOPE" as never, bossHpDamage: NaN }]);
    expect(bad).toMatchObject({ label: "UNCODED CASE", tool: "SYRINGE", damage: 10 });
  });
  it("uses authored text as written", () => {
    const c = getCase(0, [{ id: "x", diagnosisLabel: "L", symptomBubble: "S", dischargeNote: "N", requiredTool: "DEFIB", bossHpDamage: 5 }]);
    expect(c).toMatchObject({ label: "L", symptom: "S", note: "N", tool: "DEFIB", damage: 5, blank: false });
  });
  it("plays a match with no slots at all", () => {
    const saved = PATIENT_DIAGNOSES.splice(0);
    try {
      const s = game(3, true);
      for (let i = 0; i < 60 * 60 && s.phase === "play"; i++) stepBots(s, s, DT), step(s, DT);
      expect(s.boss.hp).toBeLessThan(s.boss.max);
    } finally {
      PATIENT_DIAGNOSES.push(...saved);
    }
  });
});

describe("rules", () => {
  it("starts everyone on exactly 2 hearts", () => {
    expect(Object.values(game(4).players).map((p) => p.hp)).toEqual([2, 2, 2, 2]);
  });
  it("rewards the right tool, chips on the wrong one, discharges after 3 hits", () => {
    const s = game(1);
    quiet(s);
    const c = currentCase(s.boss);
    const right = TOOLS.indexOf(c.tool);
    shoot(s, "p0", (right + 1) % 4);
    expect(s.boss.max - s.boss.hp).toBe(1);
    expect(s.players.p0.stats.wrong).toBe(1);
    for (let i = 0; i < 3; i++) shoot(s, "p0", right);
    expect(s.boss.max - s.boss.hp).toBe(1 + c.damage * 5);
    expect(s.boss.solved).toBe(1);
    expect(s.players.p0.charges).toBe(2);
  });
  it("downs at 0 hearts with i-frames between hits, then revives on touch for a charge", () => {
    const s = game(2);
    quiet(s);
    const a = s.players.p0;
    s.players.p1.x = 200;
    a.inv = 0;
    const hit = () => s.hazards.push({ id: 99, k: "shock", x: a.x, y: 196, vx: 0, vy: 0, t: 0 });
    hit();
    run(s, 0.5);
    expect(a.hp).toBe(1);
    run(s, 1.8);
    expect(a.downed).toBe(true);
    s.hazards = [];
    s.players.p1.x = a.x;
    run(s, 0.5);
    expect(a.downed).toBe(false);
    expect(a.hp).toBe(1);
    expect(s.players.p1).toMatchObject({ charges: 0, stats: { revives: 1 } });
  });
  it("revives slowly by meter when the helper has no charge", () => {
    const s = game(2);
    quiet(s);
    const [a, b] = [s.players.p0, s.players.p1];
    Object.assign(a, { downed: true, hp: 0 });
    b.x = a.x;
    b.charges = 0;
    run(s, 1);
    expect(a.downed).toBe(true);
    run(s, 1.5);
    expect(a.downed).toBe(false);
  });
  it("ends in defeat when the whole team is down, and in victory at 0 HP", () => {
    const s = game(2);
    for (const p of Object.values(s.players)) p.downed = true;
    step(s, DT);
    expect([s.phase, s.win]).toEqual(["end", false]);
    const w = game(1);
    w.boss.hp = 0;
    step(w, DT);
    expect([w.phase, w.boss.stage]).toEqual(["play", "exam"]);
    expect(currentCase(w.boss).answers).toHaveLength(4);
    run(w, 3.5);
    w.boss.hp = 0;
    step(w, DT);
    expect([w.phase, w.win]).toEqual(["end", true]);
    expect(summary(w).mvp).toBeUndefined();
  });
  it("coffee gives back one heart, and only to someone missing one", () => {
    const s = game(1);
    quiet(s);
    const p = s.players.p0;
    s.coffee = { x: p.x, y: p.y, t: 0 };
    step(s, DT);
    expect(s.coffee).not.toBeNull();
    p.hp = 1;
    step(s, DT);
    expect([p.hp, s.coffee]).toEqual([2, null]);
  });
  it("uses each case's signature attack", () => {
    const kinds = new Set<string>();
    for (const idx of [0, 1]) {
      const s = game(1);
      s.boss.caseIdx = idx;
      for (let i = 0; i < 60 * 30; i++) {
        s.players.p0.inv = 9;
        s.boss.caseT = 0;
        step(s, DT);
        s.hazards.forEach((h) => kinds.add(h.k));
      }
    }
    expect(kinds).toContain("finger");
    expect(kinds).toContain("word");
  });
  it("queues guests past ten, seats them in order, and holds a dropped seat", () => {
    const s = game(10);
    for (const id of ["q1", "q2"]) for (let i = 0; i < 3; i++) requestSeat(s, id, {}, false);
    expect(s.queue.map((q) => q.id)).toEqual(["q1", "q2"]);
    requestSeat(s, "q1", {}, true);
    expect(s.queue.map((q) => q.id)).toEqual(["q2"]);
    quiet(s);
    removePlayer(s, "p3");
    fillSeats(s);
    expect(s.players.q2).toBeUndefined();
    run(s, 21);
    fillSeats(s);
    expect(s.players.q2?.online).toBe(true);
    expect(s.players.p3).toBeUndefined();
  });
  it("ignores hostile network values", () => {
    const s = game(1);
    const before = JSON.stringify(s);
    applyMe(s, "p0", { k: "me", r: s.round, x: NaN, y: 1, f: 1, p: "idle", tool: 0, use: 1 });
    applyMe(s, "ghost", { k: "me", r: s.round, x: 1, y: 1, f: 1, p: "idle", tool: 0, use: 1 });
    expect(JSON.stringify(s)).toBe(before);
    applyMe(s, "p0", { k: "me", r: s.round, x: 9999, y: -50, f: 1, p: "x" as never, tool: 99, use: 0 });
    expect(s.players.p0).toMatchObject({ x: 252, y: 0, pose: "idle", tool: 3 });
  });
});
