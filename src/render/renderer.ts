import { currentCase } from "../game/cases";
import { FLOOR, H, LADDERS, PLATFORMS, TOOL_SPECS, W } from "../game/constants";
import { TOOLS, type GameState, type PlayerState } from "../game/types";
import { drawBoss } from "./boss";
import { drawOutlined, drawText, LINE_H, textWidth, wrap } from "./font";
import type { Fx } from "./fx";
import { item, playerSprite, scrubOf, SPRITE_H, SPRITE_W, toolSprite } from "./sprites";

const INK = "#14182b";
const CREAM = "#fbf6e2";
/** Phones report up to 4x density; past 2x the extra pixels only cost battery. */
const MAX_DPR = 2;

export interface Scene {
  state: GameState;
  view: Map<string, { x: number; y: number }>;
  /** Characters on this device, marked with an arrow. */
  mine: string[];
}

/** Draws at 384x216, then scales up once with hard pixels. */
export class Renderer {
  private low = document.createElement("canvas");
  private g: CanvasRenderingContext2D;
  private out: CanvasRenderingContext2D;
  private bg: HTMLCanvasElement;

  constructor(private canvas: HTMLCanvasElement, private fx: Fx) {
    this.low.width = W;
    this.low.height = H;
    this.g = this.low.getContext("2d", { alpha: false })!;
    this.out = canvas.getContext("2d", { alpha: false })!;
    this.bg = paintWard();
  }

  /** Fits the canvas in a box, snapping to whole pixel multiples when that wastes little space. */
  resize(boxW: number, boxH: number): void {
    const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    const fit = Math.min((boxW * dpr) / W, (boxH * dpr) / H);
    const whole = Math.floor(fit);
    const scale = whole >= 1 && whole / fit > 0.88 ? whole : fit;
    this.canvas.width = Math.max(1, Math.round(W * scale));
    this.canvas.height = Math.max(1, Math.round(H * scale));
    this.canvas.style.width = this.canvas.width / dpr + "px";
    this.canvas.style.height = this.canvas.height / dpr + "px";
  }

  draw({ state: s, view, mine }: Scene): void {
    const g = this.g;
    const live = s.phase !== "lobby";
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (this.fx.shake > 0 && !this.fx.calm) g.translate(Math.round(Math.random() * 4 - 2), Math.round(Math.random() * 2 - 1));
    g.drawImage(this.bg, 0, 0);
    this.monitor(s);
    drawBoss(g, s);
    this.platforms();
    if (live) {
      this.lines(s);
      if (s.coffee && (s.coffee.t < 9 || s.coffee.t % 0.4 < 0.25)) {
        const y = s.coffee.y - 13 + Math.round(Math.sin(s.t * 4));
        g.drawImage(item("coffee"), Math.round(s.coffee.x) - 5, y);
      }
      if (s.phase === "play" && s.boss.introT <= 0) this.bubble(s);
      for (const p of Object.values(s.players)) if (p.online) this.player(s, p, view.get(p.id) ?? p, mine.includes(p.id));
      this.projectiles(s);
    }
    for (const p of this.fx.sparks) {
      g.fillStyle = p.c;
      const [x, y] = [Math.round(p.x), Math.round(p.y)];
      if (p.plus) g.fillRect(x - 1, y, 3, 1), g.fillRect(x, y - 1, 1, 3);
      else g.fillRect(x, y, 2, 2);
    }
    for (const p of this.fx.popups) {
      const half = textWidth(p.text) / 2 + 2;
      drawOutlined(g, p.text, Math.min(W - half, Math.max(half, p.x)), Math.max(28, p.y - p.t * 18), p.c);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (live) this.hud(s);
    if (s.phase === "play") {
      mine.forEach((id, i) => s.players[id]?.online && this.toolbar(s, s.players[id], i ? 250 : mine.length > 1 ? 100 : W / 2));
      this.banners(s);
    }
    const o = this.out;
    o.imageSmoothingEnabled = false;
    o.drawImage(this.low, 0, 0, this.canvas.width, this.canvas.height);
  }

  private monitor(s: GameState): void {
    // The trace speeds up as the boss gets close to an attack.
    const g = this.g;
    const flat = s.phase === "end" && !s.win;
    const rate = s.boss.atk ? 60 : 30;
    g.fillStyle = flat ? "#f0604d" : "#5ff07a";
    const head = Math.floor(s.t * rate) % 44;
    for (let i = 0; i < 44; i++) {
      if ((head - i + 44) % 44 > 34) continue;
      const k = i % 22;
      const y = flat ? 0 : k === 9 ? -7 : k === 10 ? 5 : k === 8 || k === 11 ? -2 : 0;
      g.fillRect(248 + i - 44, 46 + y, 1, k === 9 || k === 10 ? 4 : 1);
    }
  }

  private platforms(): void {
    const g = this.g;
    for (const l of LADDERS) {
      g.fillStyle = INK;
      g.fillRect(l.x - 7, l.top, 3, l.bottom - l.top);
      g.fillRect(l.x + 4, l.top, 3, l.bottom - l.top);
      g.fillStyle = "#f5bd3d";
      g.fillRect(l.x - 6, l.top, 1, l.bottom - l.top);
      g.fillRect(l.x + 5, l.top, 1, l.bottom - l.top);
      for (let y = l.top + 5; y < l.bottom; y += 7) g.fillRect(l.x - 5, y, 10, 2);
    }
    for (const p of PLATFORMS) {
      const w = p.x1 - p.x0;
      g.fillStyle = INK;
      g.fillRect(p.x0 - 1, p.y - 1, w + 2, 9);
      g.fillStyle = "#dfe6e4";
      g.fillRect(p.x0, p.y, w, 2);
      g.fillStyle = "#8296a4";
      g.fillRect(p.x0, p.y + 2, w, 5);
      g.fillStyle = "#2c3850";
      for (let x = p.x0 + 2; x < p.x1 - 3; x += 6) g.fillRect(x, p.y + 3, 4, 3);
      g.fillStyle = INK;
      for (const x of [p.x0 + 4, p.x1 - 6]) g.fillRect(x, p.y + 8, 2, 5);
    }
  }

  private lines(s: GameState): void {
    const g = this.g;
    for (const h of s.hazards) {
      if (h.k !== "line") continue;
      const y = h.y - 7;
      if (h.t < 0) {
        g.fillStyle = Math.floor(h.t * 8) % 2 ? "#ff5a4a" : "#ffb27a";
        for (let x = (Math.floor(s.t * 30) % 10) - 10; x < 262; x += 10) g.fillRect(x, y + 2, 5, 1);
        drawOutlined(g, "!", 256, y - 3, "#ff5a4a");
      } else {
        g.fillStyle = "#ff5a4a";
        g.fillRect(0, y - 1, 262, 7);
        g.fillStyle = CREAM;
        for (let x = 0; x < 262; x++) {
          const k = (x + Math.floor(s.t * 200)) % 30;
          g.fillRect(x, y + 2 + (k === 14 ? -5 : k === 15 ? 5 : 0), 1, 2);
        }
      }
    }
  }

  private projectiles(s: GameState): void {
    const g = this.g;
    const words = currentCase(s.boss).words;
    for (const h of s.hazards) {
      if (h.t < 0 || h.k === "line") continue;
      const x = Math.round(h.x);
      const y = Math.round(h.y);
      if (h.k === "shock") {
        g.fillStyle = CREAM;
        g.fillRect(x - 4, y - 5, 9, 5);
        g.fillStyle = "#ffb27a";
        for (let i = 0; i < 4; i++) g.fillRect(x - 4 + i * 2, y - 8 - ((i + Math.floor(s.t * 14)) % 3) * 2, 2, 8);
      } else if (h.k === "word") {
        const text = words.length ? words[(h.v ?? 0) % words.length] : "...";
        const w = Math.min(64, textWidth(text)) + 6;
        g.fillStyle = INK;
        g.fillRect(x - w / 2, y - 6, w, 13);
        g.fillStyle = "#ffe48a";
        g.fillRect(x - w / 2 + 1, y - 5, w - 2, 11);
        drawText(g, text, x, y - 3, INK, "center");
      } else {
        const im = item(h.k);
        const flip = h.k !== "finger" && Math.floor(s.t * 8 + h.id) % 2;
        g.save();
        g.translate(x, y);
        if (flip) g.scale(-1, 1);
        g.drawImage(im, -(im.width >> 1), -(im.height >> 1));
        g.restore();
      }
    }
    for (const o of s.shots) {
      const x = Math.round(o.x);
      const y = Math.round(o.y);
      const d = Math.sign(o.vx) || 1;
      const name = TOOLS[o.tool];
      if (name === "SYRINGE") {
        g.fillStyle = INK;
        g.fillRect(x - 6, y - 2, 11, 5);
        g.fillStyle = "#4fd0c0";
        g.fillRect(x - 5, y - 1, 9, 3);
        g.fillStyle = CREAM;
        g.fillRect(d > 0 ? x + 5 : x - 10, y, 4, 1);
      } else if (name === "STETHOSCOPE") {
        g.fillStyle = "#a8f0ff";
        for (let k = 0; k < 3; k++)
          for (let a = -3; a <= 3; a++) g.fillRect(x + d * (k * 4 - Math.abs(a)), y + a * (1 + k), 2, 2);
      } else if (name === "DEFIB") {
        g.fillStyle = Math.floor(s.t * 30) % 2 ? "#ffd84a" : CREAM;
        for (let k = 0; k < 8; k++) g.fillRect(x - d * k * 3, y + (k % 2 ? 4 : -4), 4, 3);
      } else g.drawImage(toolSprite(o.tool), x - 5, y - 5);
    }
  }

  private player(s: GameState, p: PlayerState, at: { x: number; y: number }, mine: boolean): void {
    const g = this.g;
    const x = Math.round(at.x);
    const y = Math.round(at.y);
    const im = playerSprite(p.look, p.pose, Math.floor(p.pose === "climb" ? at.y / 6 : at.x / 9));
    if (p.downed) {
      g.save();
      g.translate(x, y - 6);
      g.rotate(-Math.PI / 2);
      g.drawImage(im, -8, -SPRITE_H / 2);
      g.restore();
      if (s.t % 0.8 < 0.55) drawOutlined(g, "CODE GRAY", x, y - 26, "#c4ccd4");
      g.fillStyle = INK;
      g.fillRect(x - 13, y - 17, 26, 5);
      g.fillStyle = "#7ef08a";
      g.fillRect(x - 12, y - 16, Math.round(24 * p.revive), 3);
      return;
    }
    if (p.inv > 0 && s.phase === "play" && Math.floor(s.t * 14) % 2) return;
    g.save();
    g.translate(x, y - SPRITE_H);
    if (p.face < 0) g.scale(-1, 1);
    g.drawImage(im, -SPRITE_W / 2, 0);
    if (p.pose !== "climb") g.drawImage(toolSprite(p.tool), 3, 9);
    g.restore();
    const c = scrubOf(p.look).main;
    if (mine) {
      g.fillStyle = INK;
      g.fillRect(x - 4, y - 27, 9, 4);
      g.fillStyle = c;
      for (let i = 0; i < 4; i++) g.fillRect(x - 3 + i, y - 27 + i, 7 - i * 2, 1);
    } else drawOutlined(g, p.look.name, x, y - 29, c);
  }

  private bubble(s: GameState): void {
    const g = this.g;
    const b = s.boss;
    const c = currentCase(b);
    const done = b.solvedT > 0;
    const exam = b.stage === "exam";
    const inner = exam ? 198 : 172;
    let head = wrap(c.label, inner, exam ? 3 : 2);
    let body: string[] = [];
    if (done) {
      head = [exam ? "CORRECT!" : "DISCHARGED!"];
      if (c.note) body = wrap(c.note, inner, 3);
    } else if (!exam) {
      // A tangential patient drifts to new words every moment or so.
      const beat = Math.floor(b.caseT / 1.3);
      const drift = c.words.length ? [0, 1, 2].map((i) => c.words[(beat * 5 + i * 3) % c.words.length]).join("... ") + "..." : "";
      body = [...wrap(c.symptom, inner, drift ? 2 : 3), ...wrap(drift, inner, drift ? 2 : 0)].filter(Boolean).slice(0, 3);
    }
    const options = exam && !done && c.answers;
    const w = 208;
    const x = W - w - 4;
    const y = 28;
    const h = (head.length + body.length) * LINE_H + 7 + (options ? 23 : 0);
    const min = !exam && !done ? 25 : 0;
    const bh = Math.max(h, min);
    g.fillStyle = INK;
    g.fillRect(x + 1, y - 1, w - 2, bh + 2);
    g.fillRect(x - 1, y + 1, w + 2, bh - 2);
    g.fillStyle = done ? "#c8f5b8" : CREAM;
    g.fillRect(x + 1, y, w - 2, bh);
    g.fillRect(x, y + 1, w, bh - 2);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = INK;
      g.fillRect(300 + i - 1, y + bh + i, 11 - i, 1);
      g.fillStyle = done ? "#c8f5b8" : CREAM;
      g.fillRect(300 + i, y + bh + i - 1, 9 - i, 1);
    }
    let ty = y + 5;
    for (const l of head) drawText(g, l, x + 5, ty, done ? "#1a6a3a" : "#b8263a"), (ty += LINE_H);
    for (const l of body) drawText(g, l, x + 5, ty, INK), (ty += LINE_H);
    if (options) {
      options.forEach((a, i) => {
        const ox = x + 4 + (i % 2) * 101;
        const oy = ty + 1 + (i >> 1) * 11;
        const hot = b.hint && TOOLS[i] === c.tool && s.t % 0.6 < 0.4;
        if (hot) g.fillStyle = "#ffd84a", g.fillRect(ox - 1, oy - 1, 100, 11);
        g.drawImage(toolSprite(i), ox, oy);
        drawText(g, "ABCD"[i] + " " + a.slice(0, 12), ox + 13, oy + 1, INK);
      });
    } else if (!done) {
      // The order slot: a "?" until the tool is worked out.
      g.fillStyle = b.hint ? "#ffd84a" : "#d8d2ba";
      g.fillRect(x + w - 24, y + 3, 21, bh - 6);
      drawText(g, "Rx", x + w - 13, y + 5, INK, "center");
      if (b.hint) g.drawImage(toolSprite(TOOLS.indexOf(c.tool)), x + w - 19, y + 13);
      else drawText(g, "?", x + w - 13, y + 14, INK, "center");
    }
    // Hits so far on this case
    if (!done)
      for (let i = 0; i < b.need; i++) {
        g.fillStyle = INK;
        g.fillRect(x + 4 + i * 9, y + bh - 1, 8, 5);
        g.fillStyle = i < b.hits ? "#38c060" : "#8296a4";
        g.fillRect(x + 5 + i * 9, y + bh, 6, 3);
      }
  }

  private hud(s: GameState): void {
    const g = this.g;
    g.fillStyle = INK;
    g.fillRect(0, 0, W, 25);
    const team = Object.values(s.players);
    // Past six, cards shrink to a four-letter name with charges stacked beside the hearts.
    const small = team.length > 6;
    const [cols, step, hearts] = small ? [5, 47, 24] : [3, 78, 49];
    team.forEach((p, i) => {
      const x = 3 + (i % cols) * step;
      const y = 2 + Math.floor(i / cols) * 11;
      g.globalAlpha = p.online ? 1 : 0.4;
      drawText(g, small ? shortName(p.look.name) : p.look.name, x, y + 1, p.downed ? "#8296a4" : scrubOf(p.look).main);
      for (let h = 0; h < 2; h++) g.drawImage(item(h < p.hp ? "heart" : "heartless"), x + hearts + h * 7, y + 1);
      g.fillStyle = "#ffd84a";
      for (let c = 0; c < p.charges; c++)
        if (small) g.fillRect(x + 40, y + 6 - c * 3, 3, 2);
        else g.fillRect(x + 66 + c * 4, y + 3, 3, 3);
      g.globalAlpha = 1;
    });
    const b = s.boss;
    drawText(g, b.stage === "exam" ? "FINAL EXAM" : "ILLNESS", 238, 3, CREAM);
    drawText(g, `${Math.floor(s.t / 60)}:${String(Math.floor(s.t % 60)).padStart(2, "0")}`, 380, 3, CREAM, "right");
    g.fillStyle = "#8296a4";
    g.fillRect(238, 13, 142, 8);
    g.fillStyle = "#2c3850";
    g.fillRect(239, 14, 140, 6);
    g.fillStyle = b.stage === "exam" ? "#a85fd0" : "#a8e04a";
    g.fillRect(239, 14, Math.ceil((140 * b.hp) / b.max), 6);
  }

  /** All four tools, with the equipped one named. */
  private toolbar(s: GameState, p: PlayerState, cx: number): void {
    const g = this.g;
    const exam = s.boss.stage === "exam";
    const x = Math.round(cx - 57);
    g.fillStyle = INK;
    g.fillRect(x, FLOOR + 3, 114, 16);
    TOOLS.forEach((_, i) => {
      g.fillStyle = i === p.tool ? "#ffd84a" : "#8296a4";
      g.fillRect(x + 1 + i * 15, FLOOR + 4, 14, 14);
      g.drawImage(toolSprite(i), x + 3 + i * 15, FLOOR + 6);
    });
    drawText(g, exam ? "ANS. " + "ABCD"[p.tool] : toolLabel(p.tool), x + 65, FLOOR + 8, CREAM);
  }

  private banners(s: GameState): void {
    const g = this.g;
    if (s.boss.introT > 0) {
      g.fillStyle = "#7e2f5a";
      g.fillRect(0, 56, W, 34);
      g.fillStyle = "#ffd84a";
      g.fillRect(0, 56, W, 2);
      g.fillRect(0, 88, W, 2);
      drawOutlined(g, "PATIENT DISCHARGED. FINAL EXAM!", W / 2, 63, CREAM);
      drawOutlined(g, "ANSWER WITH THE MATCHING TOOL", W / 2, 76, "#ffd84a");
    } else if (s.t < 2.6 && s.boss.stage === "patient") {
      drawOutlined(g, "TREAT THE PATIENT!", 130, 60, "#ffd84a");
    }
  }
}

/** Keeps a trailing number, so "CPU 1" and "CPU 2" stay different. */
const shortName = (name: string): string => {
  const chars = [...name.replace(/\s/g, "")];
  return chars.length > 4 && /\d/.test(chars[chars.length - 1]) ? chars.slice(0, 3).join("") + chars[chars.length - 1] : chars.slice(0, 4).join("");
};

export const toolLabel = (i: number): string => TOOL_SPECS[TOOLS[i]].label;

/** The empty ward, painted once. */
function paintWard(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const r = (x: number, y: number, w: number, h: number, col: string) => {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  };
  r(0, 0, W, H, "#2d6570");
  for (let y = 112; y < FLOOR; y += 12)
    for (let x = (y / 12) % 2 ? -8 : 0; x < W; x += 16) r(x, y, 15, 11, "#3b7a82"), r(x, y, 15, 1, "#4a8c92");
  r(0, 108, W, 4, "#e4483c");
  r(0, 112, W, 1, INK);
  // Night windows with a city behind
  for (const x of [16, 78]) {
    r(x - 2, 30, 52, 50, INK);
    r(x, 32, 48, 46, "#1c2456");
    for (let i = 0; i < 9; i++) r(x + ((i * 23) % 46), 34 + ((i * 7) % 20), 1, 1, "#fbf6e2");
    for (let i = 0; i < 6; i++) {
      const h = 10 + ((i * 13 + x) % 14);
      r(x + i * 8, 78 - h, 7, h, "#0f1436");
      for (let k = 0; k < h - 4; k += 4) if ((i + k + x) % 3) r(x + i * 8 + 2 + (k % 3), 80 - h + k, 1, 2, "#ffd84a");
    }
    r(x + 23, 32, 2, 46, "#dfe6e4");
    r(x, 54, 48, 2, "#dfe6e4");
    r(x - 4, 78, 56, 4, "#dfe6e4");
  }
  r(98, 36, 9, 9, "#fff6d6");
  r(96, 38, 13, 5, "#fff6d6");
  // Clock and heart monitor
  r(146, 34, 20, 20, INK);
  r(148, 36, 16, 16, "#fbf6e2");
  r(155, 39, 2, 6, INK);
  r(155, 43, 5, 2, "#e4483c");
  r(200, 32, 52, 32, INK);
  r(202, 34, 48, 28, "#c4ccd4");
  r(203, 35, 46, 23, "#0f1f24");
  r(204, 59, 4, 2, "#e4483c");
  r(210, 59, 4, 2, "#38c060");
  r(224, 64, 3, 44, "#8296a4");
  // Privacy curtain between ward and bed
  r(262, 26, W - 262, 3, "#c4ccd4");
  for (let x = 356; x < W; x += 7) r(x, 29, 7, 150, x % 2 ? "#c9705e" : "#de8a72");
  // Floor
  r(0, FLOOR, W, H - FLOOR, "#e9e2c8");
  for (let y = 0; y < 2; y++) for (let x = y * 12; x < W; x += 24) r(x, FLOOR + 2 + y * 9, 12, 9, "#9cc4bc");
  r(0, FLOOR, W, 2, INK);
  return c;
}
