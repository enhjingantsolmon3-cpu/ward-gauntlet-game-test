import { stepBots } from "../game/bot";
import { TOOL_SPECS } from "../game/constants";
import { move, newMover, NO_INPUT, type Mover } from "../game/movement";
import {
  applyMe, createState, fillSeats, moveProjectiles, removePlayer, requestSeat, startGame, step, toLobby, upsertPlayer,
} from "../game/sim";
import { TOOLS, type GameEvent, type GameState, type Input, type Look, type MeMsg } from "../game/types";
import type { Transport } from "./transport";

const DT = 1 / 60;
const SEND_EVERY = 3; // ticks between network sends, so 20 per second

type Msg = { k: "profile"; look: Look; watch: boolean } | { k: "snap"; s: GameState } | MeMsg;

/** Everything one person at this device is pressing. */
export interface Controls { input: Input; using: boolean }

/** A character driven from this device: always one, or two with shared keys. */
interface Pilot { id: string; mover: Mover; round: number; tool: number; use: number; cd: number }
export const KEYS_PLAYER_2 = "keys2";

/** Trims floats so a snapshot stays around 2 KB. */
const pack = (key: string, v: unknown): unknown =>
  typeof v === "number" && !Number.isInteger(v) && key !== "seed" ? Math.round(v * 100) / 100 : v;

/**
 * One player's view of a match.
 *
 * The host runs the rules in game/sim and broadcasts the state. Every client,
 * host included, moves its own character locally and reports the position, so
 * controls never wait on the network.
 */
export class Session {
  state: GameState = createState();
  /** Smoothed positions for drawing. */
  readonly view = new Map<string, { x: number; y: number }>();
  onEvent: (e: GameEvent) => void = () => {};
  onJump: () => void = () => {};
  onUse: (tool: number) => void = () => {};
  /** True when this player chose to watch and not wait for a seat. */
  watching = false;
  private pilots: Pilot[] = [];
  private acc = 0;
  private tick = 0;
  private seen = -1;
  private synced = false;
  private lastProfile = 0;

  constructor(readonly net: Transport, private look: Look) {
    net.onMessage = (from, d) => this.receive(from, d as Msg);
    net.onPeers = () => this.peersChanged();
    this.pilots.push(newPilot(net.id));
    this.peersChanged();
  }

  get me(): string { return this.net.id; }
  get seated(): boolean { return !!this.state.players[this.me]?.online; }
  get isHost(): boolean { return this.net.host === this.net.id; }
  /** False until a guest has the host's first snapshot. */
  get ready(): boolean { return this.isHost || this.synced; }

  private peersChanged(): void {
    if (this.isHost) {
      const here = (id: string) => this.net.peers.includes(id) || id === KEYS_PLAYER_2;
      requestSeat(this.state, this.me, this.look, this.watching);
      this.state.queue = this.state.queue.filter((q) => here(q.id));
      for (const p of Object.values(this.state.players)) if (!p.bot && p.online && !here(p.id)) removePlayer(this.state, p.id);
      fillSeats(this.state);
      this.broadcast();
    } else this.sendProfile();
  }

  private sendProfile(): void {
    this.lastProfile = performance.now();
    this.net.send({ k: "profile", look: this.look, watch: this.watching } satisfies Msg, true);
  }

  private receive(from: string, m: Msg): void {
    if (!m || typeof m !== "object") return;
    if (m.k === "snap") {
      if (from !== this.net.host || this.isHost) return;
      this.state = m.s;
      if (!this.synced) this.seen = m.s.eventSeq; // do not replay old events on join
      this.synced = true;
      const mine = m.s.players[this.me];
      const waiting = m.s.queue.some((q) => q.id === this.me);
      if (!mine?.online && !waiting && !this.watching && performance.now() - this.lastProfile > 800) this.sendProfile();
    } else if (this.isHost) {
      if (m.k === "profile" && this.net.peers.includes(from)) {
        requestSeat(this.state, from, m.look, m.watch === true);
        fillSeats(this.state);
        this.broadcast();
      } else if (m.k === "me") applyMe(this.state, from, m);
    }
  }

  private broadcast(): void {
    if (this.net.peers.length > 1) this.net.send({ k: "snap", s: JSON.parse(JSON.stringify(this.state, pack)) } satisfies Msg);
  }

  /* host actions */
  start(): void {
    if (this.isHost) startGame(this.state), this.broadcast();
  }
  lobby(): void {
    if (this.isHost) toLobby(this.state), this.broadcast();
  }
  /** Leaves or joins the queue. A seated player who watches gives up the seat. */
  setWatching(on: boolean): void {
    this.watching = on;
    if (this.isHost) this.peersChanged();
    else this.sendProfile();
  }
  /** Test mode: a second character on the same keyboard. */
  addKeysPlayer(): void {
    if (!this.isHost || this.pilots.length > 1) return;
    if (upsertPlayer(this.state, KEYS_PLAYER_2, { name: "KEYS 2", scrub: this.look.scrub + 1, cap: this.look.cap + 1, skin: 2 }))
      this.pilots.push(newPilot(KEYS_PLAYER_2));
  }
  addBot(): void {
    if (!this.isHost) return;
    const n = Object.values(this.state.players).filter((p) => p.bot).length + 1;
    let i = n;
    while (this.state.players["cpu" + i]) i++;
    upsertPlayer(this.state, "cpu" + i, { name: "CPU " + i, scrub: i + 2, cap: i, skin: i }, true);
    this.broadcast();
  }
  removeBot(id: string): void {
    if (this.isHost && this.state.players[id]?.bot) removePlayer(this.state, id), this.broadcast();
  }

  swapTool(pilot = 0): void {
    const p = this.pilots[pilot] ?? this.pilots[0];
    p.tool = (p.tool + 1) % TOOLS.length;
  }
  get tool(): number { return this.pilots[0].tool; }

  /** Advances by real time, with one Controls entry per pilot. Returns true if a step ran. */
  update(elapsed: number, controls: Controls[]): boolean {
    let stepped = false;
    this.acc = Math.min(0.1, this.acc + elapsed);
    while (this.acc >= DT) {
      this.acc -= DT;
      this.fixed(controls);
      stepped = true;
    }
    for (const e of this.state.events) {
      if (e.n <= this.seen) continue;
      this.seen = e.n;
      this.onEvent(e);
    }
    const ease = 1 - Math.exp(-18 * elapsed);
    for (const p of Object.values(this.state.players)) {
      const v = this.view.get(p.id);
      const local = this.pilots.find((q) => q.id === p.id && q.round === this.state.round);
      const to = local ? local.mover : p;
      if (!v || local || Math.hypot(to.x - v.x, to.y - v.y) > 60) this.view.set(p.id, { x: to.x, y: to.y });
      else {
        v.x += (to.x - v.x) * ease;
        v.y += (to.y - v.y) * ease;
      }
    }
    return stepped;
  }

  private fly(q: Pilot, c: Controls | undefined): void {
    const s = this.state;
    const p = s.players[q.id];
    q.cd -= DT;
    if (!p?.online) {
      q.round = -1;
      return;
    }
    if (q.round !== s.round) Object.assign(q, { round: s.round, mover: newMover(p.x, p.y), tool: p.tool, use: p.useSeq });
    const free = s.phase === "play" && !p.downed;
    if (move(q.mover, free && c ? c.input : NO_INPUT, DT)) this.onJump();
    if (free && c?.using && q.cd <= 0 && s.boss.introT <= 0) {
      q.cd = TOOL_SPECS[TOOLS[q.tool]].cooldown;
      q.use++;
      this.onUse(q.tool);
    }
    const m = q.mover;
    const msg: MeMsg = { k: "me", r: s.round, x: m.x, y: m.y, f: m.face, p: m.pose, tool: q.tool, use: q.use };
    if (this.isHost) return applyMe(s, q.id, msg);
    // Draw ourselves from local truth; the host's copy lags by a round trip.
    Object.assign(p, { x: m.x, y: m.y, face: m.face, pose: m.pose, tool: q.tool });
    if (this.tick % SEND_EVERY === 0 && s.phase !== "lobby") this.net.send(JSON.parse(JSON.stringify(msg, pack)), true);
  }

  private fixed(controls: Controls[]): void {
    const s = this.state;
    this.tick++;
    this.pilots.forEach((q, i) => this.fly(q, controls[i]));
    if (this.isHost) {
      stepBots(this, s, DT);
      step(s, DT);
      if (s.queue.length && this.tick % 30 === 0) fillSeats(s);
      // The lobby and summary barely change, so they need fewer updates.
      if (this.tick % (s.phase === "play" ? SEND_EVERY : 15) === 0) this.broadcast();
    } else {
      s.t += DT;
      if (s.phase === "play") moveProjectiles(s, DT);
      if (s.phase === "end") s.overT += DT;
    }
  }
}

function newPilot(id: string): Pilot {
  return { id, mover: newMover(0, 0), round: -1, tool: 0, use: 0, cd: 0 };
}
