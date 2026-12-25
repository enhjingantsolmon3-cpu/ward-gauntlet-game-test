import { randomId, WardError, type JoinError, type Transport } from "./transport";

const relayUrl = (): string => {
  const set = import.meta.env.VITE_RELAY_URL as string | undefined;
  if (set) return set;
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
};

const RETRY_FOR_MS = 120_000;

/** Kept per tab, so a reload or a phone that dropped the page gets its seat back. */
const tokenFor = (code: string): string => {
  const key = "ward-token-" + code;
  try {
    const old = sessionStorage.getItem(key);
    if (old) return old;
    const fresh = randomId();
    sessionStorage.setItem(key, fresh);
    return fresh;
  } catch {
    return randomId();
  }
};

/** Talks to server/relay.mjs, and rejoins by itself after a short drop. */
export class OnlineTransport implements Transport {
  readonly kind = "online";
  id = "";
  host = "";
  peers: string[] = [];
  onMessage: Transport["onMessage"] = () => {};
  onPeers: Transport["onPeers"] = () => {};
  onStatus: Transport["onStatus"] = () => {};
  private ws?: WebSocket;
  private token: string;
  private closed = false;

  private constructor(readonly code: string) {
    this.token = tokenFor(code);
  }

  static async join(code: string, create: boolean, resume = false): Promise<OnlineTransport> {
    const t = new OnlineTransport(code);
    await t.connect(create, resume);
    return t;
  }

  private connect(create: boolean, resume = false): Promise<void> {
    return new Promise((resolve, reject) => {
      let joined = false;
      let ws: WebSocket;
      try {
        ws = new WebSocket(relayUrl());
      } catch {
        return reject(new WardError("UNREACHABLE"));
      }
      this.ws = ws;
      const fail = (r: JoinError) => {
        clearTimeout(timer);
        reject(new WardError(r));
        ws.close();
      };
      const timer = setTimeout(() => fail("UNREACHABLE"), 3500);
      ws.onopen = () => ws.send(JSON.stringify({ t: "join", code: this.code, create, resume, token: this.token }));
      ws.onerror = () => !joined && fail("UNREACHABLE");
      ws.onclose = (e) => {
        if (!joined) fail("UNREACHABLE");
        else if (e.code === 4001) this.onStatus("lost"); // opened in another tab
        else if (!this.closed && this.ws === ws) void this.retry();
      };
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.t === "err") fail(m.code);
        else if (m.t === "joined") {
          joined = true;
          clearTimeout(timer);
          this.id = m.id;
          this.setPeers(m);
          resolve();
        } else if (m.t === "peers") this.setPeers(m);
        else if (m.t === "msg") this.onMessage(m.from, m.d);
      };
    });
  }

  private setPeers(m: { host: string; peers: string[] }): void {
    this.host = m.host;
    this.peers = m.peers;
    this.onPeers();
  }

  private async retry(): Promise<void> {
    this.onStatus("retrying");
    const until = Date.now() + RETRY_FOR_MS;
    for (let i = 0; Date.now() < until; i++) {
      await this.pause(Math.min(5000, 400 * 2 ** i));
      if (this.closed) return;
      try {
        await this.connect(true, true);
        if (this.closed) return this.ws?.close();
        this.onStatus("up");
        this.setHidden(document.hidden);
        return;
      } catch (e) {
        if (e instanceof WardError && e.reason !== "UNREACHABLE") break;
      }
    }
    if (!this.closed) this.onStatus("lost");
  }

  /** Waits, but wakes early when the phone is unlocked or the network returns. */
  private pause(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        removeEventListener("online", done);
        document.removeEventListener("visibilitychange", wake);
        resolve();
      };
      const wake = () => !document.hidden && done();
      const timer = setTimeout(done, ms);
      addEventListener("online", done);
      document.addEventListener("visibilitychange", wake);
    });
  }

  private raw(m: unknown): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }
  send(d: unknown, toHost = false): void {
    this.raw(toHost ? { t: "msg", to: "host", d } : { t: "msg", d });
  }
  setHidden(hidden: boolean): void {
    this.raw({ t: "vis", hidden });
  }
  close(): void {
    this.closed = true;
    this.ws?.close();
  }
}
