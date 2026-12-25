import type { Input } from "./game/types";
import type { Controls } from "./net/session";

type Scheme = Record<"left" | "right" | "up" | "down", string[]> & { use: string[]; swap: string[] };
const WASD: Scheme = { left: ["KeyA"], right: ["KeyD"], up: ["KeyW"], down: ["KeyS"], use: ["Space"], swap: ["KeyE"] };
const ARROWS: Scheme = { left: ["ArrowLeft"], right: ["ArrowRight"], up: ["ArrowUp"], down: ["ArrowDown"], use: ["KeyJ"], swap: ["KeyK"] };
const SCHEMES = [WASD, ARROWS];
const GAME_KEYS = new Set(SCHEMES.flatMap((s) => Object.values(s).flat()));

/** Keyboard plus on-screen touch pad. */
export class InputManager {
  /** Two people share the keyboard: WASD for one, arrows for the other. */
  shared = false;
  active = false;
  onSwap: (pilot: number) => void = () => {};
  private keys = new Set<string>();
  /** Presses not yet seen by a simulation step, so a very quick tap still counts. */
  private fresh = new Set<string>();
  private pad = { left: false, right: false, up: false, down: false };
  private jump = false;
  private use = false;

  constructor(root: HTMLElement) {
    addEventListener("keydown", (e) => {
      if (!this.active || !GAME_KEYS.has(e.code) || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); // stops scrolling, and Space pressing a focused button
      if (e.repeat) return;
      this.keys.add(e.code);
      this.fresh.add(e.code);
      SCHEMES.forEach((s, i) => s.swap.includes(e.code) && this.onSwap(this.shared ? i : 0));
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => this.reset());
    this.bindPad(root.querySelector<HTMLElement>("#dpad")!);
    this.bindHold(root.querySelector<HTMLElement>("#btn-jump")!, (on) => {
      this.jump = on;
      if (on) this.fresh.add("jump");
    });
    this.bindHold(root.querySelector<HTMLElement>("#btn-use")!, (on) => {
      this.use = on;
      if (on) this.fresh.add("use");
    });
    this.bindHold(root.querySelector<HTMLElement>("#btn-swap")!, (on) => on && this.onSwap(0));
    root.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  reset(): void {
    this.keys.clear();
    this.fresh.clear();
    this.jump = this.use = false;
    this.pad = { left: false, right: false, up: false, down: false };
  }

  private bindHold(el: HTMLElement, set: (on: boolean) => void): void {
    const change = (on: boolean) => {
      el.classList.toggle("on", on);
      set(on);
    };
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      change(true);
    });
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) el.addEventListener(t, () => change(false));
  }

  /** One pad, so a thumb can slide between directions without lifting. */
  private bindPad(el: HTMLElement): void {
    let id = -1;
    const read = (e: PointerEvent | null) => {
      const r = el.getBoundingClientRect();
      const x = e ? (e.clientX - r.left) / r.width - 0.5 : 0;
      const y = e ? (e.clientY - r.top) / r.height - 0.5 : 0;
      // Up and down need a clearer push, so running never climbs or drops by accident.
      this.pad = { left: x < -0.12, right: x > 0.12, up: y < -0.24, down: y > 0.24 };
      for (const [k, on] of Object.entries(this.pad)) el.classList.toggle(k, on);
    };
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      id = e.pointerId;
      el.setPointerCapture(id);
      read(e);
    });
    el.addEventListener("pointermove", (e) => e.pointerId === id && read(e));
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"] as const)
      el.addEventListener(t, (e) => {
        if (e.pointerId !== id) return;
        id = -1;
        read(null);
      });
  }

  /** Call once a simulation step has used the last read(). */
  consume(): void {
    this.fresh.clear();
  }

  read(): Controls[] {
    const one = (schemes: Scheme[], touch: boolean): Controls => {
      const down = (k: keyof Scheme) => schemes.some((s) => s[k].some((c) => this.keys.has(c) || this.fresh.has(c)));
      const up = down("up");
      const input: Input = {
        left: down("left") || (touch && this.pad.left),
        right: down("right") || (touch && this.pad.right),
        up: up || (touch && this.pad.up),
        down: down("down") || (touch && this.pad.down),
        jump: up || (touch && (this.jump || this.fresh.has("jump"))),
      };
      return { input, using: down("use") || (touch && (this.use || this.fresh.has("use"))) };
    };
    return this.shared ? [one([WASD], true), one([ARROWS], false)] : [one(SCHEMES, true)];
  }
}
