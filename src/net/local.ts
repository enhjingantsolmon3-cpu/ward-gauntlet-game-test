import { randomId, WardError, type Transport } from "./transport";

interface Peer { id: string; since: number; hidden: boolean; seen: number }
type Wire =
  | { t: "here"; id: string; since: number; hidden: boolean; ask?: boolean }
  | { t: "bye"; id: string }
  | { t: "msg"; from: string; to?: string; d: unknown };

/**
 * Local test mode: tabs of one browser act as players over BroadcastChannel,
 * with no server. Every tab works out the same host: the oldest visible tab.
 */
export class LocalTransport implements Transport {
  readonly kind = "local";
  readonly id = "p" + randomId().slice(0, 8);
  host = "";
  peers: string[] = [];
  onMessage: Transport["onMessage"] = () => {};
  onPeers: Transport["onPeers"] = () => {};
  onStatus: Transport["onStatus"] = () => {};
  private known = new Map<string, Peer>();
  private bus?: BroadcastChannel;
  private timer = 0;
  private me: Peer;
  private bye = () => this.post({ t: "bye", id: this.id });

  private constructor(readonly code: string) {
    this.me = { id: this.id, since: Date.now(), hidden: document.hidden, seen: Infinity };
    try {
      this.bus = new BroadcastChannel("ward-gauntlet-" + code);
    } catch {
      // Without a channel this is still a working one-player room.
    }
  }

  static async join(code: string, create: boolean): Promise<LocalTransport> {
    const t = new LocalTransport(code);
    if (t.bus) t.bus.onmessage = (e) => t.receive(e.data as Wire);
    t.beat(true);
    await new Promise((r) => setTimeout(r, 350));
    const others = t.known.size;
    const reason = !create && !others ? "NOT_FOUND" : create && others ? "TAKEN" : others >= 24 ? "FULL" : null;
    if (reason) {
      t.close();
      throw new WardError(reason);
    }
    t.known.set(t.id, t.me);
    t.refresh();
    t.beat();
    t.timer = window.setInterval(() => t.beat(), 1000);
    addEventListener("pagehide", t.bye);
    return t;
  }

  private post(m: Wire): void {
    this.bus?.postMessage(m);
  }
  private beat(ask = false): void {
    this.post({ t: "here", id: this.id, since: this.me.since, hidden: this.me.hidden, ask });
    // Background tabs beat slowly, so allow a few missed beats.
    for (const p of this.known.values()) if (Date.now() - p.seen > 5000) this.known.delete(p.id);
    if (!ask) this.refresh();
  }
  private receive(m: Wire): void {
    if (m.t === "here") {
      // A tab that is only asking has not joined yet.
      if (m.ask) return this.known.has(this.id) ? this.beat() : undefined;
      this.known.set(m.id, { id: m.id, since: m.since, hidden: m.hidden, seen: Date.now() });
      if (this.known.has(this.id)) this.refresh();
    } else if (m.t === "bye") {
      this.known.delete(m.id);
      this.refresh();
    } else if (!m.to || m.to === this.id) this.onMessage(m.from, m.d);
  }
  private refresh(): void {
    const list = [...this.known.values()].sort((a, b) => a.since - b.since || (a.id < b.id ? -1 : 1));
    const host = (list.find((p) => !p.hidden) ?? list[0])?.id ?? this.id;
    const peers = list.map((p) => p.id);
    if (host === this.host && peers.join() === this.peers.join()) return;
    this.host = host;
    this.peers = peers;
    this.onPeers();
  }
  send(d: unknown, toHost = false): void {
    this.post({ t: "msg", from: this.id, to: toHost ? this.host : undefined, d });
  }
  setHidden(hidden: boolean): void {
    this.me.hidden = hidden;
    this.beat();
  }
  close(): void {
    clearInterval(this.timer);
    removeEventListener("pagehide", this.bye);
    this.bye();
    this.bus?.close();
  }
}
