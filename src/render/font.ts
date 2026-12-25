/** Classic 5x7 bitmap font: five column bytes per ASCII glyph from space to "~". */
const HEX =
  "0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649562050 0008070300 001C224100 0041221C00 " +
  "2A1C7F1C2A 08083E0808 0080703000 0808080808 0000606000 2010080402 3E5149453E 00427F4000 7249494946 2141494D33 " +
  "1814127F10 2745454539 3C4A494931 4121110907 3649494936 464949291E 0000140000 0040340000 0008142241 1414141414 " +
  "0041221408 0201590906 3E415D594E 7C1211127C 7F49494936 3E41414122 7F4141413E 7F49494941 7F09090901 3E41415173 " +
  "7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F021C027F 7F0408107F 3E4141413E 7F09090906 3E4151215E " +
  "7F09192946 2649494932 03017F0103 3F4040403F 1F2040201F 3F4038403F 6314081463 0304780403 6159494D43 007F414141 " +
  "0204081020 004141417F 0402010204 4040404040 0003070800 2054547840 7F28444438 3844444428 384444287F 3854545418 " +
  "00087E0902 18A4A49C78 7F08040478 00447D4000 2040403D00 7F10284400 00417F4000 7C04780478 7C08040478 3844444438 " +
  "FC18242418 18242418FC 7C08040408 4854545424 04043F4424 3C4040207C 1C2040201C 3C4030403C 4428102844 4C9090907C " +
  "4464544C44 0008364100 0000770000 0041360800 0201020402";
const GLYPHS = HEX.split(" ").map((g) => g.match(/../g)!.map((h) => parseInt(h, 16)));

export const CHAR_W = 6;
export const LINE_H = 9;
const SWAPS: Record<string, string> = { "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"', "\u2013": "-", "\u2014": "-", "\u2026": "...", "\u00a0": " " };

/** Maps curly quotes, dashes and accents onto glyphs the font has. */
const plain = (s: string): string =>
  s.replace(/[\u2018\u2019\u201c\u201d\u2013\u2014\u2026\u00a0]/g, (c) => SWAPS[c]).normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC");

const atlases = new Map<string, HTMLCanvasElement>();
function atlas(color: string): HTMLCanvasElement {
  let c = atlases.get(color);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = GLYPHS.length * CHAR_W;
  c.height = 8;
  const g = c.getContext("2d")!;
  g.fillStyle = color;
  GLYPHS.forEach((cols, i) =>
    cols.forEach((bits, x) => {
      for (let y = 0; y < 8; y++) if (bits & (1 << y)) g.fillRect(i * CHAR_W + x, y, 1, 1);
    }),
  );
  atlases.set(color, c);
  return c;
}

const measure = document.createElement("canvas").getContext("2d")!;
const FALLBACK_FONT = "8px system-ui, sans-serif";
const isAscii = (w: string) => /^[\x20-\x7e]*$/.test(w);
const wordWidth = (w: string): number => {
  if (isAscii(w)) return w.length * CHAR_W;
  measure.font = FALLBACK_FONT;
  return Math.ceil(measure.measureText(w).width) + 1;
};

export const textWidth = (s: string): number => plain(s).split(/(\s+)/).reduce((n, w) => n + wordWidth(w), 0) - 1;

/** Words with characters outside the bitmap font (emoji, other scripts) use a system font. */
export function drawText(g: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, align: "left" | "center" | "right" = "left"): void {
  if (align !== "left") x -= align === "center" ? textWidth(s) / 2 : textWidth(s);
  x = Math.round(x);
  y = Math.round(y);
  const src = atlas(color);
  for (const w of plain(s).split(/(\s+)/)) {
    if (isAscii(w))
      for (let i = 0; i < w.length; i++) g.drawImage(src, (w.charCodeAt(i) - 32) * CHAR_W, 0, CHAR_W, 8, x + i * CHAR_W, y, CHAR_W, 8);
    else {
      g.font = FALLBACK_FONT;
      g.fillStyle = color;
      g.textBaseline = "top";
      g.fillText(w, x, y);
    }
    x += wordWidth(w);
  }
}

export function drawOutlined(g: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, align: "left" | "center" | "right" = "center"): void {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) drawText(g, s, x + dx, y + dy, "#10131f", align);
  drawText(g, s, x, y, color, align);
}

/** Wraps to a pixel width and a line limit, cutting with "..." when too long. */
export function wrap(s: string, width: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (let word of s.split(/\s+/)) {
    while (textWidth(word) > width) {
      let n = word.length - 1;
      while (n > 1 && textWidth(word.slice(0, n)) > width) n--;
      if (line) lines.push(line);
      line = "";
      lines.push(word.slice(0, n));
      word = word.slice(n);
    }
    const next = line ? line + " " + word : word;
    if (textWidth(next) <= width) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (last && textWidth(last + "...") > width) last = last.slice(0, -1);
    lines[maxLines - 1] = last.trimEnd() + "...";
  }
  return lines;
}
