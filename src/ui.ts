import { summary } from "./game/sim";
import type { Look } from "./game/types";
import type { Session } from "./net/session";
import { MAX_PLAYERS } from "./game/constants";
import { CAPS, playerSprite, SCRUBS, SKINS } from "./render/sprites";

export const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

export function face(canvas: HTMLCanvasElement, look: Look): void {
  const g = canvas.getContext("2d")!;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.drawImage(playerSprite(look, "idle", 0), 0, 0);
}
const faceEl = (look: Look): HTMLCanvasElement => {
  const c = Object.assign(document.createElement("canvas"), { width: 16, height: 20 });
  face(c, look);
  return c;
};

const LOOK_KEY = "ward-look";
export function loadLook(): Look {
  const fresh: Look = { name: "", scrub: Math.floor(Math.random() * SCRUBS.length), cap: 0, skin: Math.floor(Math.random() * SKINS.length) };
  try {
    return { ...fresh, ...JSON.parse(localStorage.getItem(LOOK_KEY) ?? "{}") };
  } catch {
    return fresh;
  }
}

/** Wires the scrub, cap and skin pickers to one Look object. */
export function buildLookPicker(look: Look): void {
  const save = () => {
    face($("avatar") as HTMLCanvasElement, look);
    try {
      localStorage.setItem(LOOK_KEY, JSON.stringify(look));
    } catch { /* storage can be blocked */ }
  };
  const group = (id: string, key: "scrub" | "cap" | "skin", names: string[], dress: (b: HTMLButtonElement, i: number) => void) => {
    const buttons = names.map((name, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-label", name);
      b.title = name;
      dress(b, i);
      b.onclick = () => {
        look[key] = i;
        mark();
        save();
      };
      return b;
    });
    const mark = () => buttons.forEach((b, i) => b.setAttribute("aria-checked", String(look[key] === i)));
    $(id).append(...buttons);
    mark();
  };
  group("scrubs", "scrub", SCRUBS.map((s) => s.name), (b, i) => (b.style.background = SCRUBS[i].main));
  group("skins", "skin", SKINS.map((_, i) => `Tone ${i + 1}`), (b, i) => (b.style.background = SKINS[i]));
  group("caps", "cap", CAPS.map((c) => c.name), (b, i) => {
    const c = Object.assign(document.createElement("canvas"), { width: 14, height: 9 });
    c.getContext("2d")!.drawImage(playerSprite({ name: "", scrub: 0, skin: 0, cap: i }, "idle", 0), 1, 2, 14, 7, 0, 1, 14, 7);
    b.append(c);
  });
  const name = $<HTMLInputElement>("name");
  name.value = look.name;
  name.oninput = () => {
    look.name = name.value.toUpperCase();
    save();
  };
  save();
}

export function renderLobby(s: Session): void {
  const { players, queue } = s.state;
  const list = Object.values(players);
  $("lobby-code").textContent = s.net.code;
  $("lobby-hint").textContent = s.net.kind === "local"
    ? "Test mode: works between tabs of this browser only."
    : "Friends open the link or type the code. Extra guests can watch and queue.";
  $("roster-title").textContent = `Interns ${list.length}/${MAX_PLAYERS}`;
  const rows = list.map((p) => {
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = p.look.name + (p.id === s.me ? " (you)" : "");
    li.append(faceEl(p.look), name);
    if (p.bot && s.isHost) {
      const x = Object.assign(document.createElement("button"), { type: "button", textContent: "x" });
      x.setAttribute("aria-label", "Remove " + p.look.name);
      x.onclick = () => s.removeBot(p.id);
      li.append(x);
    }
    return li;
  });
  while (rows.length < MAX_PLAYERS) rows.push(Object.assign(document.createElement("li"), { className: "empty", textContent: "Open" }));
  queue.forEach((q, i) => rows.push(Object.assign(document.createElement("li"), { className: "wait", textContent: `Queue ${i + 1}: ${q.look.name}` })));
  $("roster").replaceChildren(...rows);
  $("add-bot").hidden = !s.isHost || list.length >= MAX_PLAYERS;
  $("start").hidden = !s.isHost;
  $("wait").hidden = s.isHost;
}

const clock = (t: number): string => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

export function renderEnd(s: Session): void {
  const st = s.state;
  const r = summary(st);
  $("end").dataset.win = st.win ? "1" : "0";
  $("end-title").textContent = st.win ? "Victory!" : "Termination";
  $("end-sub").textContent = st.win ? "Patient discharged. Final exam passed." : st.boss.stage === "exam" ? "The final exam got the whole team." : "The whole team went down on the ward.";
  $("mvp").hidden = !r.mvp;
  if (r.mvp) {
    face($("mvp-face") as HTMLCanvasElement, r.mvp.look);
    $("mvp-name").textContent = r.mvp.look.name;
  }
  $("scores").replaceChildren(...r.ranked.map((p) => {
    const tr = document.createElement("tr");
    for (const v of [p.look.name, Math.round(p.stats.heal), p.stats.correct, p.stats.wrong, p.stats.revives])
      tr.append(Object.assign(document.createElement("td"), { textContent: String(v) }));
    return tr;
  }));
  $("totals").textContent = `Total revives ${r.revives}. Cases closed ${r.solved}. Time ${clock(st.t)}.`;
  $("again").hidden = !s.isHost;
  $("end-wait").hidden = s.isHost;
  $("recap-text").style.display = "none";
}

export function recapText(s: Session): string {
  const st = s.state;
  const r = summary(st);
  return [
    "MED2026: Ward Gauntlet",
    `${st.win ? "VICTORY" : "TERMINATION"} on ward ${s.net.code} in ${clock(st.t)}`,
    `MVP healer: ${r.mvp ? `${r.mvp.look.name} (${Math.round(r.mvp.stats.heal)} healed)` : "nobody"}`,
    `Total revives: ${r.revives}`,
    `Cases closed: ${r.solved}`,
    `Team: ${r.ranked.map((p) => p.look.name).join(", ")}`,
  ].join("\n");
}

/** Copies text, or shows it in `fallback` for manual copying when that is blocked. */
export async function copy(text: string, button: HTMLElement, fallback?: HTMLTextAreaElement): Promise<void> {
  const label = button.dataset.label ?? (button.dataset.label = button.textContent!);
  let ok = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Plain-http pages, such as a LAN address, have no clipboard API.
    const t = Object.assign(document.createElement("textarea"), { value: text });
    document.body.append(t);
    t.select();
    ok = document.execCommand("copy");
    t.remove();
  }
  button.textContent = ok ? "Copied!" : "Copy it by hand";
  if (!ok && fallback) {
    fallback.value = text;
    fallback.style.display = "block";
    fallback.select();
  }
  setTimeout(() => (button.textContent = label), 1600);
}
