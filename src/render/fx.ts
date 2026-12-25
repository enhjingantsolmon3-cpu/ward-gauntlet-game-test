import type { GameEvent } from "../game/types";

export interface Spark { x: number; y: number; vx: number; vy: number; t: number; life: number; c: string; plus: boolean; g: number }
export interface Popup { x: number; y: number; t: number; life: number; text: string; c: string }

/** Purely cosmetic particles and pixel popups. */
export class Fx {
  sparks: Spark[] = [];
  popups: Popup[] = [];
  shake = 0;
  calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  burst(x: number, y: number, n: number, colors: string[], speed: number, plus = false, g = 120): void {
    if (this.calm) n = Math.ceil(n / 3);
    for (let i = 0; i < n && this.sparks.length < 240; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.6);
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, t: 0, life: 0.4 + Math.random() * 0.5, c: colors[i % colors.length], plus: plus && i % 2 === 0, g });
    }
  }
  pop(x: number, y: number, text: string, c: string, life = 0.9): void {
    this.popups.push({ x, y, t: 0, life, text, c });
  }

  onEvent(e: GameEvent, nameOf: (id: string) => string): void {
    const greens = ["#7ef08a", "#c8ffb0", "#38c060"];
    switch (e.k) {
      case "heal":
        this.burst(e.x + 8, e.y, 14, greens, 90, true, 20);
        this.pop(e.x + 10, e.y - 12, "+" + e.v, "#7ef08a");
        break;
      case "solve": this.burst(e.x, e.y, 46, [...greens, "#ffd84a"], 150, true, 60); break;
      case "wrong":
        this.burst(e.x, e.y, 6, ["#fbf6e2", "#f0604d"], 80);
        this.pop(e.x - 12, e.y - 14, "WRONG ORDER!", "#ff7a66");
        break;
      case "hurt":
        this.burst(e.x, e.y, 10, ["#f0483c", "#ffc4b4"], 100);
        this.shake = 0.2;
        break;
      case "down":
        this.pop(e.x, e.y - 14, "TERMINATION!", "#ff5a4a", 1.8);
        this.shake = 0.35;
        break;
      case "revive":
        this.burst(e.x, e.y, 24, greens, 110, true, 10);
        this.pop(e.x, e.y - 12, "REVIVED BY " + nameOf(e.id), "#7ef08a", 1.3);
        break;
      case "coffee":
        this.burst(e.x, e.y, 12, ["#c98544", "#fbf6e2"], 70, false, -30);
        this.pop(e.x, e.y - 10, "+1 HEART", "#ffb27a");
        break;
      case "exam": this.burst(320, 130, 60, ["#ffd84a", "#fbf6e2", "#f0604d"], 170); break;
      case "win": this.burst(200, 60, 160, ["#ffd84a", "#f0604d", "#4a78e8", "#7ef08a"], 230, false, 90); break;
    }
  }

  update(dt: number): void {
    this.shake = Math.max(0, this.shake - dt);
    for (const p of this.sparks) {
      p.t += dt;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (const p of this.popups) p.t += dt;
    this.sparks = this.sparks.filter((p) => p.t < p.life);
    this.popups = this.popups.filter((p) => p.t < p.life);
  }
}
