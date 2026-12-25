import "@fontsource/press-start-2p/latin-400.css";
import "./style.css";
import { sfx } from "./audio";
import { MAX_PLAYERS } from "./game/constants";
import { cleanLook, createState } from "./game/sim";
import { InputManager } from "./input";
import { LocalTransport } from "./net/local";
import { OnlineTransport } from "./net/online";
import { KEYS_PLAYER_2, Session } from "./net/session";
import { isCode, randomCode, WardError, type JoinError } from "./net/transport";
import { Fx } from "./render/fx";
import { Renderer } from "./render/renderer";
import { toolSprite } from "./render/sprites";
import { $, buildLookPicker, copy, loadLook, recapText, renderEnd, renderLobby } from "./ui";

/** Set for static previews, where no relay can be reached. */
const PREVIEW = import.meta.env.VITE_PREVIEW === "1";
const ACTIVE_KEY = "ward-active";

const app = $("app");
const fx = new Fx();
const renderer = new Renderer($("game") as HTMLCanvasElement, fx);
const input = new InputManager(app);
const look = loadLook();
const attract = createState(1);
let session: Session | null = null;
let live = !PREVIEW;
let bots = 2;
let busy = false;

/* ---------------------------------------------------------------- title */

buildLookPicker(look);
const codeBox = $<HTMLInputElement>("code");
const say = (text: string) => ($("msg").textContent = text);
const remember = (code: string | null) => {
  try {
    if (code) sessionStorage.setItem(ACTIVE_KEY, code);
    else sessionStorage.removeItem(ACTIVE_KEY);
  } catch { /* storage can be blocked */ }
};

function setMode(toLive: boolean): void {
  live = toLive && !PREVIEW;
  app.dataset.mode = live ? "live" : "test";
  $("mode-live").setAttribute("aria-checked", String(live));
  $("mode-test").setAttribute("aria-checked", String(!live));
  say("");
}
$("mode-live").onclick = () => {
  setMode(true);
  if (PREVIEW) say("Live rooms need the relay server, so this preview runs in test mode.");
};
$("mode-test").onclick = () => setMode(false);

const setBots = (n: number) => ($("bots").textContent = String((bots = Math.min(MAX_PLAYERS - 1, Math.max(0, n)))));
$("bots-less").onclick = () => setBots(bots - 1);
$("bots-more").onclick = () => setBots(bots + 1);

const REASONS: Record<JoinError, string> = {
  NOT_FOUND: "No open ward has that code. Check it, or press Host to open it.",
  TAKEN: "That ward is already open. Press Join instead.",
  FULL: "That ward has no room left, even to watch.",
  BAD_CODE: "Codes are 4 to 6 letters or numbers.",
  UNREACHABLE: "Can't reach the relay server. Try again, or switch to test mode.",
};

async function enter(code: string, create: boolean, resume = false): Promise<Session | null> {
  if (busy) return null;
  busy = true;
  say(live ? "Connecting..." : "");
  try {
    const net = live ? await OnlineTransport.join(code, create, resume) : await LocalTransport.join(code, create);
    session = new Session(net, cleanLook(look));
    wire(session);
    if (live) remember(code);
    say("");
    return session;
  } catch (e) {
    say(REASONS[e instanceof WardError ? e.reason : "UNREACHABLE"]);
    return null;
  } finally {
    busy = false;
  }
}

function wire(s: Session): void {
  fx.sparks = [];
  fx.popups = [];
  shown = "";
  s.onEvent = (e) => {
    fx.onEvent(e, (id) => s.state.players[id]?.look.name ?? "TEAM");
    if (e.k !== "fire") sfx.event(e.k);
  };
  s.onJump = () => sfx.jump();
  s.onUse = (tool) => sfx.use(tool);
  s.net.onStatus = (st) => {
    if (st === "retrying") banner("Connection lost. Reconnecting...");
    else if (st === "up") banner("");
    else {
      leave();
      say("Disconnected from the ward. Press Join to return to your seat.");
    }
  };
  s.net.setHidden(document.hidden);
}

function leave(): void {
  session?.net.close();
  session = null;
  input.shared = false;
  remember(null);
  banner("");
}

const typedCode = () => codeBox.value.trim().toUpperCase();
$("join").onsubmit = (e) => {
  e.preventDefault();
  if (!isCode(typedCode())) return say(REASONS.BAD_CODE);
  codeBox.blur();
  void enter(typedCode(), false);
};
$("btn-host").onclick = () => {
  const code = typedCode() || randomCode();
  if (!isCode(code)) return say(REASONS.BAD_CODE);
  void enter(code, true);
};
$("quick").onclick = async () => {
  const s = await enter(randomCode(), true);
  if (!s) return;
  if ($<HTMLInputElement>("keys2").checked) {
    s.addKeysPlayer();
    input.shared = true;
  }
  for (let i = 0; i < bots; i++) s.addBot();
  s.start();
};

/* ------------------------------------------------------- lobby and end */

const link = () => `${location.origin}${location.pathname}?ward=${session!.net.code}`;
$("invite").onclick = () => copy(PREVIEW ? session!.net.code : link(), $("invite"));
if (PREVIEW) {
  $("invite").textContent = "Copy code";
  // Sandboxed frames may not share a channel between tabs, so do not promise it.
  $("tabs-hint").hidden = $("join").hidden = true;
}
$("add-bot").onclick = () => session?.addBot();
$("start").onclick = () => session?.start();
$("again").onclick = () => session?.lobby();
$("recap").onclick = () => session && copy(recapText(session), $("recap"), $<HTMLTextAreaElement>("recap-text"));

function banner(text: string, action = "", run?: () => void): void {
  if ($("banner-text").textContent === text && $("banner-btn").textContent === action) return;
  $("banner-text").textContent = text;
  $("banner-btn").textContent = action;
  $("banner-btn").hidden = !action;
  $("banner-btn").onclick = run ?? null;
  $("banner").classList.toggle("on", !!text);
  layout();
}

/** Guests without a seat see their place in the queue and can opt out of it. */
function seatBanner(s: Session): void {
  if ($("banner-text").textContent!.startsWith("Connection")) return;
  if (!s.ready || s.seated) return banner("");
  if (s.watching) return banner("Spectating", "Join queue", () => s.setWatching(false));
  const place = s.state.queue.findIndex((q) => q.id === s.me) + 1;
  banner(place ? `Ward full. You are number ${place} in the queue.` : "Joining...", place ? "Just watch" : "", () => s.setWatching(true));
}

/* ----------------------------------------------------------- app chrome */

const muteLabel = () => ($("mute").textContent = sfx.muted ? "Sound off" : "Sound on");
muteLabel();
$("mute").onclick = () => {
  sfx.toggle();
  muteLabel();
};
$("leave").onclick = leave;
$("full").hidden = !document.fullscreenEnabled;
$("full").onclick = async () => {
  try {
    if (document.fullscreenElement) return await document.exitFullscreen();
    await document.documentElement.requestFullscreen();
    // Android can hold landscape in full screen. Other browsers refuse, which is fine.
    await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.("landscape");
  } catch { /* unsupported */ }
};

const setTouch = (on: boolean) => {
  if (app.classList.contains("touch") === on) return;
  app.classList.toggle("touch", on);
  layout();
};
addEventListener("pointerdown", (e) => e.pointerType === "touch" && setTouch(true), { capture: true });

const setMenu = (open: boolean) => {
  app.classList.toggle("menu", open);
  $("menu").setAttribute("aria-expanded", String(open));
};
$("menu").onclick = () => setMenu(!app.classList.contains("menu"));

input.onSwap = (pilot) => {
  session?.swapTool(pilot);
  sfx.swap();
};

function layout(): void {
  const portraitPad = app.classList.contains("touch") && innerHeight > innerWidth;
  const landscapePad = app.classList.contains("touch") && !portraitPad;
  // Desktop keeps a strip clear under the ward for the sound and leave buttons.
  const strip = app.classList.contains("touch") || innerHeight < 560 ? 0 : 104;
  // Landscape phones keep both sides clear for thumbs and the menu button.
  renderer.resize(innerWidth - (landscapePad ? 104 : 0), portraitPad ? innerHeight - 330 : innerHeight - strip);
}
addEventListener("resize", layout);

let wakeLock: { release(): Promise<void> } | null = null;
async function keepAwake(on: boolean): Promise<void> {
  try {
    if (on && !wakeLock) wakeLock = await navigator.wakeLock.request("screen");
    else if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch { /* unsupported or low battery */ }
}
document.addEventListener("visibilitychange", () => {
  session?.net.setHidden(document.hidden);
  input.reset();
  if (document.hidden) wakeLock = null; // the browser drops the lock itself
  else if (app.dataset.screen === "play") void keepAwake(true);
});

/* ------------------------------------------------------------ main loop */

let shown = "";
let useIcon = -1;

/** Rebuilds DOM screens only when something they show has changed. */
function syncScreens(): void {
  const s = session;
  const st = s?.state;
  const screenName = !s || !st ? "title" : !s.ready || st.phase === "lobby" ? "lobby" : st.phase === "end" && st.overT > 1.8 ? "end" : "play";
  if (app.dataset.screen !== screenName) {
    app.dataset.screen = screenName;
    input.active = screenName === "play";
    input.reset();
    setMenu(false);
    (document.activeElement as HTMLElement | null)?.blur();
    void keepAwake(screenName === "play");
    layout();
  }
  if (!s || !st) return;
  seatBanner(s);
  app.classList.toggle("watch", !s.seated);
  const key = screenName === "lobby"
    ? [s.isHost, s.me, ...Object.values(st.players).map((p) => p.id + JSON.stringify(p.look)), "|", ...st.queue.map((q) => q.id)].join()
    : screenName === "end" ? `${st.round}|${s.isHost}` : "";
  if (screenName + key === shown) return;
  shown = screenName + key;
  if (screenName === "lobby") renderLobby(s);
  if (screenName === "end") renderEnd(s);
}

function drawUseIcon(tool: number): void {
  if (tool === useIcon) return;
  useIcon = tool;
  const g = ($("use-icon") as HTMLCanvasElement).getContext("2d")!;
  g.clearRect(0, 0, 10, 10);
  g.drawImage(toolSprite(tool), 0, 0);
}

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  if (session) {
    if (session.update(dt, input.read())) input.consume();
    drawUseIcon(session.tool);
  } else attract.t += dt;
  syncScreens();
  fx.update(dt);
  renderer.draw({
    state: session?.state ?? attract,
    view: session?.view ?? new Map(),
    mine: session ? [session.me, ...(input.shared ? [KEYS_PLAYER_2] : [])] : [],
  });
  requestAnimationFrame(frame);
}

/* ----------------------------------------------------------------- boot */

setMode(true);
setBots(2);
app.classList.toggle("touch", matchMedia("(pointer: coarse)").matches);
$("keys-help").textContent = app.classList.contains("touch")
  ? "Pad to move and climb. Jump, Use and Swap are on the right."
  : "Move: arrows or WASD. Tool: Space or J. Swap: E or K. Down drops through grates.";
layout();
requestAnimationFrame(frame);

const invited = new URLSearchParams(location.search).get("ward")?.toUpperCase();
if (invited && isCode(invited)) codeBox.value = invited;
if (!PREVIEW) {
  // A reload, or a phone that discarded the page, goes straight back to its seat.
  let active: string | null = null;
  try {
    active = sessionStorage.getItem(ACTIVE_KEY);
  } catch { /* storage can be blocked */ }
  if (active && isCode(active)) void enter(active, true, true).then((s) => s || remember(null));
}

if (import.meta.env.DEV) Object.assign(window, { ward: { get session() { return session; } } });
