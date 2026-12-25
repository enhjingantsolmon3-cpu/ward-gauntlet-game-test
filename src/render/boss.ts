import type { AttackKind, GameState } from "../game/types";

type G = CanvasRenderingContext2D;
const INK = "#14182b";
const rect = (g: G, x: number, y: number, w: number, h: number, c: string) => {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), w, h);
};
/** A hard-edged pixel ellipse. */
const oval = (g: G, cx: number, cy: number, rx: number, ry: number, c: string) => {
  g.fillStyle = c;
  for (let y = -ry; y <= ry; y++) {
    const w = Math.round(rx * Math.sqrt(1 - (y / (ry + 0.4)) ** 2));
    g.fillRect(Math.round(cx) - w, Math.round(cy) + y, w * 2, 1);
  }
};
const blob = (g: G, cx: number, cy: number, rx: number, ry: number, c: string) => {
  oval(g, cx, cy, rx + 1, ry + 1, INK);
  oval(g, cx, cy, rx, ry, c);
};
const box = (g: G, x: number, y: number, w: number, h: number, c: string) => {
  rect(g, x - 1, y - 1, w + 2, h + 2, INK);
  rect(g, x, y, w, h, c);
};
/** A thick limb drawn as a run of ovals. */
const limb = (g: G, x0: number, y0: number, x1: number, y1: number, r: number, c: string) => {
  for (const [rad, col] of [[r + 1, INK], [r, c]] as const)
    for (let i = 0; i <= 10; i++) oval(g, x0 + ((x1 - x0) * i) / 10, y0 + ((y1 - y0) * i) / 10, rad, rad, col);
};
const mix = (a: number[], b: number[], t: number) => {
  const q = Math.round(t * 5) / 5; // stepped, like a real palette swap
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * q)).join()})`;
};

/** Each case looks like the next patient: same bed, new gown and hair. */
const PATIENTS = [
  { gown: "#7fb8d8", gownD: "#4f86b0", hair: "#6b3f2a", style: 0 },
  { gown: "#e8a0b0", gownD: "#b86a84", hair: "#d8d4cc", style: 1 },
  { gown: "#a8d08a", gownD: "#6e9c5c", hair: "#2b2030", style: 2 },
  { gown: "#e8cf82", gownD: "#b8953e", hair: "#b8502e", style: 0 },
  { gown: "#b8a4dc", gownD: "#7f68ac", hair: "#2b2030", style: 1 },
];
const SICK = [168, 206, 112];
const WELL = [246, 190, 146];
const HAND = { x: 276, y: 146 };

function raisedHand(atk: AttackKind | null, t: number): { x: number; y: number } {
  if (!atk) return { x: HAND.x, y: HAND.y + Math.round(Math.sin(t * 2)) };
  const shake = Math.round(Math.sin(t * 40));
  if (atk === "germs") return { x: 296, y: 128 };
  if (atk === "line") return { x: 268, y: 100 + shake };
  return { x: 280 + shake, y: 98 };
}

export function drawBoss(g: G, s: GameState): void {
  if (s.boss.stage === "exam") drawProfessor(g, s);
  else drawPatient(g, s);
}

function drawPatient(g: G, s: GameState): void {
  const { boss: b, t } = s;
  const look = PATIENTS[b.caseIdx % PATIENTS.length];
  const bob = Math.round(Math.sin(t * 2.2));
  const skin = mix(WELL, SICK, b.hp / b.max);
  const hx = 324;
  const hy = 110 + bob;
  const talking = b.atk === "words" || b.atk === "germs";

  // Drip stand
  rect(g, 370, 78, 2, 116, "#c4ccd4");
  box(g, 362, 82, 12, 18, "#d8f0f0");
  rect(g, 362, 90, 12, 10, "#f0705c");
  // Headboard and pillow
  box(g, 356, 124, 18, 66, "#d9c08c");
  rect(g, 359, 128, 12, 58, "#b8935a");
  blob(g, 350, 128, 14, 20, "#fbf6e2");
  // Body
  blob(g, 326, 158, 28, 26, look.gown);
  for (let i = 0; i < 9; i++) rect(g, 306 + ((i * 17) % 40), 140 + ((i * 11) % 28), 3, 3, look.gownD);
  rect(g, 318, 132 + bob, 14, 6, look.gownD);
  // Head
  if (look.style === 1) blob(g, hx + 6, hy - 6, 28, 25, look.hair);
  blob(g, hx + 25, hy + 3, 4, 6, skin);
  blob(g, hx, hy, 26, 24, skin);
  if (look.style === 0) {
    for (let i = 0; i < 5; i++) limb(g, hx - 14 + i * 8, hy - 20, hx - 17 + i * 9, hy - 26, 2, look.hair);
  } else if (look.style === 1) {
    oval(g, hx + 2, hy - 18, 20, 7, look.hair);
  } else {
    oval(g, hx + 6, hy - 17, 20, 8, look.hair);
    rect(g, hx + 18, hy - 14, 8, 16, look.hair);
  }
  face(g, s, hx, hy, talking);
  // Blanket, folded over the lap and running to the foot of the bed
  box(g, 266, 160, 90, 26, "#e9f1ee");
  rect(g, 266, 166, 90, 20, "#3f8f9c");
  for (let x = 270; x < 354; x += 12) rect(g, x, 170, 6, 12, "#57aab4");
  // Arm
  const h = raisedHand(b.atk, t);
  limb(g, 304, 148, h.x, h.y, 5, skin);
  blob(g, h.x, h.y, 6, 6, skin);
  if (b.atk === "fingers") limb(g, h.x, h.y - 6, h.x, h.y - 17, 2, skin);
  if (b.atk === "pills") {
    box(g, h.x - 5, h.y - 17, 10, 13, "#f0964a");
    rect(g, h.x - 5, h.y - 19, 10, 4, "#fbf6e2");
  }
  // Bed frame
  box(g, 262, 186, 114, 5, "#c4ccd4");
  box(g, 262, 164, 4, 30, "#c4ccd4");
  for (const x of [270, 364]) blob(g, x, 193, 3, 2, "#4a5268");
}

function face(g: G, s: GameState, hx: number, hy: number, talking: boolean): void {
  const { boss: b, t } = s;
  const ex = hx - 14;
  const won = s.phase === "end" && s.win;
  const blink = t % 3.7 < 0.13;
  if (b.hurt > 0 || won || b.solvedT > 0) {
    for (const x of [ex, ex + 17])
      for (let i = 0; i < 4; i++) rect(g, x + i, hy - 5 - (i < 2 ? i : 3 - i) , 2, 2, INK), rect(g, x + 6 - i, hy - 5 - (i < 2 ? i : 3 - i), 2, 2, INK);
  } else {
    for (const x of [ex, ex + 17]) {
      blob(g, x + 3, hy - 3, 5, blink ? 0 : 5, "#fbf6e2");
      if (!blink) {
        rect(g, x, hy - 3, 3, 4, INK);
        rect(g, x - 2, hy - 8, 10, b.atk ? 1 : 4, b.atk ? INK : "rgba(20,24,43,.28)"); // heavy lids
      }
      if (b.atk) for (let i = 0; i < 4; i++) rect(g, x + (x === ex ? i * 2 : 6 - i * 2), hy - 12 + i, 3, 2, INK);
    }
  }
  blob(g, hx - 7, hy + 4, 4, 3, "#ee8a72");
  oval(g, hx - 18, hy + 8, 3, 2, "#ee8a72");
  oval(g, hx + 12, hy + 8, 4, 2, "#ee8a72");
  if (talking) {
    blob(g, hx - 8, hy + 14, 7, 4 + Math.round(Math.abs(Math.sin(t * 18)) * 2), "#7e1f33");
    rect(g, hx - 13, hy + 10, 10, 2, "#fbf6e2");
  } else if (b.hurt > 0 || won || b.solvedT > 0) {
    oval(g, hx - 8, hy + 13, 7, 4, INK);
    rect(g, hx - 15, hy + 9, 14, 3, "#f6be92");
    rect(g, hx - 12, hy + 13, 8, 2, "#e4483c");
  } else {
    for (let i = 0; i < 7; i++) rect(g, hx - 16 + i * 2, hy + 14 + (i % 2), 2, 2, INK);
    // Thermometer
    limb(g, hx - 10, hy + 14, hx - 24, hy + 9, 1, "#fbf6e2");
    rect(g, hx - 25, hy + 8, 3, 3, "#e4483c");
  }
}

function drawProfessor(g: G, s: GameState): void {
  const { boss: b, t } = s;
  const walk = Math.round(Math.max(0, b.introT - 1.2) * 60);
  g.save();
  // Blackboard stays put while she walks in.
  box(g, 296, 84, 84, 58, "#8a5a34");
  rect(g, 299, 87, 78, 52, "#24503f");
  g.fillStyle = "#cfe4d4";
  for (const [x, y, w] of [[304, 92, 14], [304, 98, 20], [304, 104, 10], [360, 94, 12], [358, 100, 14], [362, 106, 10]]) g.fillRect(x, y, w, 1);
  g.translate(walk, 0);

  const bob = Math.round(Math.sin(t * 2.4));
  const hx = 326;
  const hy = 116 + bob;
  const skin = "#e8b088";
  const hair = "#8e93a8";
  const happy = b.hurt > 0 || b.solvedT > 0 || (s.phase === "end" && s.win);
  // Hair behind, then blazer and blouse
  blob(g, hx + 8, hy - 24, 10, 9, hair);
  rect(g, hx + 1, hy - 28, 14, 2, "#c4c8d8");
  blob(g, hx + 3, hy, 23, 22, hair);
  blob(g, 330, 164, 25, 28, "#7e2f5a");
  for (let i = 0; i < 14; i++) rect(g, 322 + i / 2, 140 + i * 1.6, 15 - i, 2, "#fbf6e2");
  for (let i = 0; i < 5; i++) blob(g, 317 + i * 5, 142 + (i % 4 ? 2 : 0) + bob, 1, 1, "#fff6d6");
  // Face
  blob(g, hx - 1, hy + 2, 20, 19, skin);
  for (let i = 0; i < 16; i++) rect(g, hx - 19 + i * 2.4, hy - 16 + Math.abs(i - 5) * 0.7, 4, 6, hair);
  blob(g, hx + 19, hy + 8, 1, 3, "#f5bd3d");
  for (const x of [hx - 12, hx + 5]) {
    blob(g, x, hy + 1, 7, 6, "#f4fbff");
    if (happy) rect(g, x - 4, hy, 8, 2, INK);
    else {
      rect(g, x - 4, hy, 4, 4, INK);
      rect(g, x - 3, hy, 1, 1, "#fff");
      for (let i = 0; i < 3; i++) rect(g, x - 6 - i, hy - 2 - i, 2, 2, INK); // lashes
    }
    if (b.atk) for (let i = 0; i < 4; i++) rect(g, x + (x < hx ? i * 2 - 4 : 4 - i * 2), hy - 10 + i, 3, 2, "#5d6078");
    else rect(g, x - 5, hy - 9, 9, 2, "#5d6078");
  }
  rect(g, hx - 5, hy, 3, 2, INK); // glasses bridge
  blob(g, hx - 6, hy + 8, 2, 1, "#d08f62");
  const open = b.atk || (b.introT <= 0 && b.caseT < 2.2 && s.phase === "play");
  if (happy) {
    oval(g, hx - 5, hy + 14, 6, 3, "#c2323f");
    rect(g, hx - 11, hy + 11, 12, 2, skin);
  } else if (open) blob(g, hx - 5, hy + 14, 5, 1 + Math.round(Math.abs(Math.sin(t * 14)) * 2), "#c2323f");
  else rect(g, hx - 10, hy + 14, 10, 2, "#c2323f");
  // Arm with a red pen or a raised exam paper
  const up = b.atk && b.atk !== "shock";
  const px = b.atk ? 284 + Math.round(Math.sin(t * 40)) : 286;
  const py = up ? 112 : b.atk ? 124 : 152 + bob;
  limb(g, 310, 156, px, py, 6, "#7e2f5a");
  blob(g, px, py, 5, 5, skin);
  if (b.atk === "quiz") {
    box(g, px - 10, py - 20, 16, 18, "#fbf6e2");
    rect(g, px - 7, py - 16, 10, 2, "#e4483c");
    rect(g, px - 7, py - 11, 10, 1, "#6f7c92");
    rect(g, px - 7, py - 8, 7, 1, "#6f7c92");
  } else limb(g, px, py, px - 10, py - 9, 1, "#e4483c");
  g.restore();
  // Desk, apple and stacked papers
  box(g, 264, 166, 114, 6, "#c98544");
  box(g, 268, 172, 106, 22, "#8a5a34");
  for (const x of [274, 326]) box(g, x, 176, 42, 14, "#a56c3c"), rect(g, x + 18, 182, 6, 2, "#f5bd3d");
  for (let i = 0; i < 5; i++) box(g, 344 + (i % 2) * 2, 162 - i * 3, 22, 2, "#fbf6e2");
  blob(g, 276, 160, 4, 4, "#e4483c");
  rect(g, 276, 153, 1, 3, "#397a3c");
}
