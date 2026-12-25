import { expect, it } from "vitest";
import { stepBots } from "../src/game/bot";
import { createState, startGame, step, upsertPlayer } from "../src/game/sim";

const DT = 1 / 60;
const RUNS = 20;
const LIMIT_SECONDS = 360;

it.each([1, 2, 4])("balance: a team of %i CPU interns finishes", (n) => {
  let wins = 0;
  let time = 0;
  for (let seed = 0; seed < RUNS; seed++) {
    const s = createState(seed * 991);
    for (let i = 0; i < n; i++) upsertPlayer(s, "p" + i, {}, true);
    startGame(s);
    for (let i = 0; i < 60 * LIMIT_SECONDS && s.phase === "play"; i++) stepBots(s, s, DT), step(s, DT);
    expect(s.phase).toBe("end");
    wins += +s.win;
    time += s.t;
  }
  process.stdout.write(`${n}p: ${wins}/${RUNS} wins, avg ${(time / RUNS).toFixed(0)}s\n`);
}, 30_000);
