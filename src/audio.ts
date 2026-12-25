import type { EventKind } from "./game/types";

/** Chiptune effects made from raw oscillators and noise. There are no audio files. */
type Note = [freq: number, at: number, len: number];
const MUTE_KEY = "ward-muted";

class Sfx {
  muted = false;
  private ctx?: AudioContext;
  private out?: GainNode;
  private noiseBuf?: AudioBuffer;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch { /* storage can be blocked */ }
    // Browsers allow sound only after a gesture, and phones suspend it again when locked.
    for (const e of ["pointerdown", "pointerup", "keydown"]) addEventListener(e, () => this.unlock(), { capture: true, passive: true });
  }
  private unlock(): void {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.out = this.ctx.createGain();
      this.out.gain.value = this.muted ? 0 : 0.22;
      this.out.connect(this.ctx.destination);
      this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate / 2, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state !== "running") void this.ctx.resume();
  }
  toggle(): boolean {
    this.muted = !this.muted;
    if (this.out) this.out.gain.value = this.muted ? 0 : 0.22;
    if (this.muted) window.speechSynthesis?.cancel();
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? "1" : "0");
    } catch { /* storage can be blocked */ }
    return this.muted;
  }

  private tone(type: OscillatorType, from: number, to: number, at: number, len: number, vol = 0.5): void {
    if (!this.ctx || this.ctx.state !== "running" || this.muted) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator();
    const v = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    v.gain.setValueAtTime(vol, t);
    v.gain.linearRampToValueAtTime(0, t + len);
    o.connect(v).connect(this.out!);
    o.start(t);
    o.stop(t + len);
  }
  private noise(at: number, len: number, vol: number, cut: number): void {
    if (!this.ctx || this.ctx.state !== "running" || this.muted) return;
    const t = this.ctx.currentTime + at;
    const n = this.ctx.createBufferSource();
    const f = this.ctx.createBiquadFilter();
    const v = this.ctx.createGain();
    n.buffer = this.noiseBuf!;
    f.type = "lowpass";
    f.frequency.value = cut;
    v.gain.setValueAtTime(vol, t);
    v.gain.linearRampToValueAtTime(0, t + len);
    n.connect(f).connect(v).connect(this.out!);
    n.start(t);
    n.stop(t + len);
  }
  private tune(type: OscillatorType, notes: Note[], vol = 0.4): void {
    for (const [f, at, len] of notes) this.tone(type, f, f, at, len, vol);
  }

  jump(): void { this.tone("square", 220, 620, 0, 0.13, 0.25); }
  swap(): void { this.tune("square", [[660, 0, 0.04], [880, 0.04, 0.05]], 0.2); }
  use(tool: number): void {
    if (tool === 0) this.tone("square", 1200, 500, 0, 0.08, 0.2);
    else if (tool === 1) this.tune("triangle", [[90, 0, 0.09], [70, 0.11, 0.1]], 0.9);
    else if (tool === 2) this.noise(0, 0.14, 0.5, 6000), this.tone("sawtooth", 900, 90, 0, 0.14, 0.25);
    else this.noise(0, 0.08, 0.35, 1800);
  }

  event(k: EventKind): void {
    switch (k) {
      case "heal": return this.tune("square", [[784, 0, 0.06], [1047, 0.06, 0.06], [1319, 0.12, 0.1]], 0.28);
      case "solve": return this.tune("square", [523, 659, 784, 1047, 1319].map((f, i): Note => [f, i * 0.07, 0.12]));
      case "wrong": return this.tune("square", [[185, 0, 0.09], [131, 0.1, 0.16]], 0.35);
      case "hurt": this.noise(0, 0.18, 0.6, 2400); return this.tone("square", 420, 90, 0, 0.2, 0.4);
      case "down": this.tone("triangle", 330, 60, 0, 0.7, 0.9); return this.say("Termination");
      case "revive": return this.tune("triangle", [[392, 0, 0.1], [523, 0.1, 0.1], [784, 0.2, 0.22]], 0.8);
      case "coffee": return this.tune("square", [[988, 0, 0.06], [1319, 0.07, 0.2]], 0.3);
      case "windup": return this.tone("sawtooth", 110, 240, 0, 0.35, 0.15);
      case "attack": return this.noise(0, 0.12, 0.35, 900);
      case "start": return this.tune("square", [[392, 0, 0.1], [523, 0.12, 0.1], [659, 0.24, 0.2]]);
      case "exam": return this.tune("square", [[196, 0, 0.16], [196, 0.2, 0.16], [196, 0.4, 0.16], [156, 0.6, 0.6]]);
      case "win": {
        const f: Note[] = [[523, 0, 0.12], [523, 0.14, 0.1], [523, 0.26, 0.1], [698, 0.38, 0.3], [784, 0.7, 0.14], [880, 0.86, 0.14], [1047, 1.02, 0.6]];
        this.tune("square", f);
        return this.tune("triangle", f.map(([n, a, l]): Note => [n / 2, a, l]), 0.7);
      }
      case "lose":
        this.tune("square", [[988, 0, 0.09], [988, 0.4, 0.09], [988, 0.8, 0.09]], 0.3);
        return this.tone("square", 988, 988, 1.2, 1.6, 0.22);
      default: return;
    }
  }
  private say(text: string): void {
    const voice = window.speechSynthesis;
    if (this.muted || !voice || typeof SpeechSynthesisUtterance === "undefined") return;
    voice.cancel();
    voice.speak(Object.assign(new SpeechSynthesisUtterance(text), { rate: 0.8, pitch: 0.2, lang: "en-US" }));
  }
}
export const sfx = new Sfx();
