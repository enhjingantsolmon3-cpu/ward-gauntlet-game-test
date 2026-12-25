import { TOOLS, type Look, type Pose } from "../game/types";

type Palette = Record<string, string>;
const INK = "#14182b";

export const SCRUBS = [
  { name: "Teal", main: "#2fb8ac", dark: "#1a7d80" },
  { name: "Coral", main: "#f0604d", dark: "#ad3340" },
  { name: "Royal", main: "#4a78e8", dark: "#2c479e" },
  { name: "Sunny", main: "#f5bd3d", dark: "#bd7a22" },
  { name: "Plum", main: "#a85fd0", dark: "#6b3a92" },
  { name: "Fern", main: "#63b74a", dark: "#397a3c" },
  { name: "Rose", main: "#f58bb4", dark: "#b8517f" },
  { name: "Snow", main: "#eef0ea", dark: "#a3abb5" },
];
export const SKINS = ["#f7d0a8", "#e0a878", "#b87850", "#7d4c34"];
const HAIR = ["#5a3726", "#2b2030", "#2b2030", "#1d1824"];

const FLAT = ["......cc......", "...cccccccc...", "cccccccccccccc", "...CCCCCCCC..t", "...CCCCCCCC..t", ".............t"];
const TILT = [".........ccc..", "......ccccccc.", "...ccccccccc..", ".cccccccccC..t", "...CCCCCCCC..t", "...CCCCCCC...t"];
const CROSS = ["......rr......", "...ccrrrrcc...", "ccccccrrcccccc", "...CCCCCCCC..t", "...CCCCCCCC..t", ".............t"];
export const CAPS: { name: string; grid: string[]; pal: Palette }[] = [
  { name: "Classic", grid: FLAT, pal: { c: "#2b2f52", C: "#1c1f3a", t: "#f5bd3d" } },
  { name: "Cap toss", grid: TILT, pal: { c: "#2b2f52", C: "#1c1f3a", t: "#f0604d" } },
  { name: "Medic", grid: CROSS, pal: { c: "#f4f1e4", C: "#b9bdc4", t: "#e4483c", r: "#e4483c" } },
  { name: "Crimson", grid: FLAT, pal: { c: "#c2323f", C: "#7e1f33", t: "#f7e2a0" } },
  { name: "Emerald", grid: TILT, pal: { c: "#2c8a56", C: "#1a5a40", t: "#f7e2a0" } },
  { name: "Honors", grid: FLAT, pal: { c: "#f5bd3d", C: "#bd7a22", t: "#fff6d6" } },
];
const pick = <T,>(list: readonly T[], i: number): T => list[i % list.length];
export const scrubOf = (l: Look) => pick(SCRUBS, l.scrub);

const HEAD = ["..kkkkkkk...", ".khhhhhhhk..", ".khhssssssk.", ".khssskskk..", ".khsssssssk.", ".kksssssssk.", "..kkbwwbkk.."];
const TORSO = [".kbbwbbwbk..", ".ksbbwwbsk..", ".ksbbbbbsk..", "..kBBBBBk..."];
const LEGS: Record<string, string[]> = {
  idle: ["..kbbkbbk...", "..kbbkbbk...", "..kookook..."],
  run0: [".kbbkkbbk...", "kbbk..kbbk..", "kook...kook."],
  run1: ["...kbbbk....", "...kbbbk....", "...kkook...."],
  air: ["..kbbkbbkk..", ".kbbk.kbbok.", ".kook..kkk.."],
};

const cache = new Map<string, HTMLCanvasElement>();
function bake(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  let c = cache.get(key);
  if (!c) {
    c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d")!);
    cache.set(key, c);
  }
  return c;
}
function paint(g: CanvasRenderingContext2D, rows: readonly string[], pal: Palette, x: number, y: number): void {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const c = row[i] === "k" ? INK : pal[row[i]];
      if (!c) continue;
      g.fillStyle = c;
      g.fillRect(x + i, y + j, 1, 1);
    }
  });
}

export const SPRITE_W = 16;
export const SPRITE_H = 20;
/** A 16x20 intern in cap and scrubs, facing right, feet on the bottom row. */
export function playerSprite(look: Look, pose: Pose, frame: number): HTMLCanvasElement {
  const legs = pose === "run" ? "run" + (frame % 2) : pose === "air" ? "air" : pose === "climb" && frame % 2 ? "run1" : "idle";
  return bake(`p${look.scrub}|${look.cap}|${look.skin}|${legs}`, SPRITE_W, SPRITE_H, (g) => {
    const scrub = scrubOf(look);
    const cap = pick(CAPS, look.cap);
    const pal = { h: pick(HAIR, look.skin), s: pick(SKINS, look.skin), b: scrub.main, B: scrub.dark, w: "#f4f1e4", o: "#f4f1e4" };
    paint(g, [...HEAD, ...TORSO, ...LEGS[legs]], pal, 2, 6);
    paint(g, cap.grid, cap.pal, 1, 2);
  });
}

const TOOL_ART: Record<string, { grid: string[]; pal: Palette }> = {
  SYRINGE: {
    grid: [".......kk.", "......kwwk", "....kkkwk.", "...kwwkk..", "..krwwwk..", ".krrrwk...", ".kwrrk....", "..kkk.....", ".k........", "k........."],
    pal: { w: "#e8f4f4", r: "#4fd0c0" },
  },
  STETHOSCOPE: {
    grid: ["k.....k...", "k.....k...", "k.....k...", ".k...k....", "..kkk.....", "...k...kk.", "...k..kwwk", "...k..kwwk", "...k...kk.", "....kkkk.."],
    pal: { w: "#e8f4f4" },
  },
  DEFIB: {
    grid: [".....kkk..", "....kyyk..", "...kyyk...", "..kyyk....", ".kyyykkk..", ".kkkyyyk..", "...kyyk...", "..kyyk....", ".kyyk.....", ".kkk......"],
    pal: { y: "#ffd84a" },
  },
  CLIPBOARD: {
    grid: ["...kkkk...", ".kkkggkkk.", ".kbkkkkbk.", ".kbwwwwbk.", ".kbwllwbk.", ".kbwwwwbk.", ".kbwllwbk.", ".kbwwwwbk.", ".kbbbbbbk.", ".kkkkkkkk."],
    pal: { b: "#c98544", w: "#fbf6e2", l: "#6f7c92", g: "#c4ccd4" },
  },
};
export const toolSprite = (i: number): HTMLCanvasElement => {
  const name = TOOLS[i];
  return bake("t" + name, 10, 10, (g) => paint(g, TOOL_ART[name].grid, TOOL_ART[name].pal, 0, 0));
};

const ITEMS: Record<string, { grid: string[]; pal: Palette }> = {
  finger: {
    grid: ["...kkk...", "...ksk...", "...ksk...", "...ksk...", "...ksk...", ".kkkskkk.", "kskkskksk", "kskkskksk", "ksssssssk", "ksssssssk", ".kSSSSSk.", "..kkkkk.."],
    pal: { s: "#f7c79c", S: "#d08f62" },
  },
  coffee: {
    grid: ["..w..w....", "...w..w...", "..w..w....", "kkkkkkkk..", "kbbbbbbkkk", "kcccccck.k", "kccrrcck.k", "kccrrcckkk", "kcccccck..", ".kcccck...", "..kkkk...."],
    pal: { w: "#e8f4f4", b: "#6b3a22", c: "#fbf6e2", r: "#e4483c" },
  },
  germ: {
    grid: ["..k...k..", "...kkk...", "k.kgggk.k", ".kgkgkgk.", ".kgggggk.", ".kgkkkgk.", "k.kGGGk.k", "...kkk...", "..k...k.."],
    pal: { g: "#a8e04a", G: "#6aa82e" },
  },
  quiz: {
    grid: ["kkkkkkkkk.", "kwwwwwwwk.", "kwwrrrwwk.", "kwrwwwrwk.", "kwwwwrwwk.", "kwwwrwwwk.", "kwwwwwwwk.", "kwwwrwwwk.", "kwwwwwwwk.", "kkkkkkkkk."],
    pal: { w: "#fbf6e2", r: "#e4483c" },
  },
  pill: {
    grid: ["..kkkkkkk..", ".krrrrwwwk.", "krrrrrwwwwk", "krRRRRWWWWk", ".kRRRRWWWk.", "..kkkkkkk.."],
    pal: { r: "#f0604d", R: "#ad3340", w: "#fbf6e2", W: "#c4ccd4" },
  },
  heart: { grid: [".kk.kk.", "krrkrrk", "kwrrrrk", "krrrrrk", ".krrrk.", "..krk..", "...k..."], pal: { r: "#f0483c", w: "#ffc4b4" } },
  heartless: { grid: [".kk.kk.", "krrkrrk", "krrrrrk", "krrrrrk", ".krrrk.", "..krk..", "...k..."], pal: { r: "#46506e" } },
  charge: { grid: [".kkk.", "kyyyk", "kyyyk", "kyyyk", ".kkk."], pal: { y: "#ffd84a" } },
};
export const item = (name: keyof typeof ITEMS): HTMLCanvasElement => {
  const { grid, pal } = ITEMS[name];
  return bake("i" + name, grid[0].length, grid.length, (g) => paint(g, grid, pal, 0, 0));
};
