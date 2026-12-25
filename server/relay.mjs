import { randomUUID } from "node:crypto";
import { WebSocketServer } from "ws";

/**
 * Room relay. It knows nothing about the game: it groups sockets by room code,
 * names one of them host, and forwards messages.
 *
 * Client to server: {t:"join",code,create,resume,token} {t:"msg",to?:"host",d} {t:"vis",hidden}
 * Server to client: {t:"joined",...} {t:"peers",host,peers} {t:"msg",from,d} {t:"err",code}
 */

const CODE = /^[A-Z0-9]{4,6}$/;
/** Ten play. Everyone past that watches or queues, which the host decides. */
const MAX_PEERS = 24;
const MAX_ROOMS = 2000;
const MAX_MSGS_PER_SECOND = 150;
const MAX_BUFFER = 256 * 1024;

/**
 * @param {import("node:http").Server} httpServer
 * @param {{path?: string, emptyRoomMs?: number}} [opts]
 */
export function attachRelay(httpServer, { path = "/ws", emptyRoomMs = 60_000 } = {}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 48 * 1024 });
  /** @type {Map<string, any>} */
  const rooms = new Map();

  httpServer.on("upgrade", (req, socket, head) => {
    // Other paths belong to someone else, such as Vite's own reload socket.
    if (new URL(req.url ?? "/", "http://x").pathname !== path) return;
    wss.handleUpgrade(req, socket, head, (ws) => connect(ws));
  });

  const send = (ws, msg) => {
    if (ws.readyState === ws.OPEN) ws.send(typeof msg === "string" ? msg : JSON.stringify(msg));
  };

  const announce = (room) => {
    const msg = JSON.stringify({ t: "peers", host: room.host, peers: [...room.peers.keys()] });
    for (const p of room.peers.values()) send(p.ws, msg);
  };

  /** Keeps the current host unless it left, or is in the background while someone else is not. */
  const elect = (room) => {
    const host = room.peers.get(room.host);
    if (host && !host.hidden) return;
    const next = [...room.peers.values()].find((p) => !p.hidden);
    if (next) room.host = next.id;
    else if (!host) room.host = room.peers.keys().next().value ?? null;
  };

  function connect(ws) {
    let room = null;
    let me = null;
    let budget = MAX_MSGS_PER_SECOND;
    let budgetAt = Date.now();
    ws.alive = true;
    ws.on("pong", () => (ws.alive = true));
    ws.on("error", () => ws.terminate());

    ws.on("message", (raw) => {
      const now = Date.now();
      if (now - budgetAt > 1000) {
        budget = MAX_MSGS_PER_SECOND;
        budgetAt = now;
      }
      if (--budget < 0) return;
      let m;
      try {
        m = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!m || typeof m !== "object") return;
      if (m.t === "join" && !me) return join(m);
      if (!me || room.peers.get(me.id) !== me) return;
      if (m.t === "vis") {
        me.hidden = !!m.hidden;
        elect(room);
        announce(room);
      } else if (m.t === "msg") {
        const out = JSON.stringify({ t: "msg", from: me.id, d: m.d });
        for (const p of room.peers.values()) {
          if (p === me || (m.to === "host" && p.id !== room.host)) continue;
          // A phone on bad Wi-Fi skips stale snapshots instead of queueing them.
          if (p.ws.bufferedAmount < MAX_BUFFER) send(p.ws, out);
        }
      }
    });

    function join(m) {
      const code = String(m.code ?? "").toUpperCase();
      if (!CODE.test(code)) return send(ws, { t: "err", code: "BAD_CODE" });
      const found = rooms.get(code);
      const id = found?.tokens.get(m.token);
      if (!found && !m.create) return send(ws, { t: "err", code: "NOT_FOUND" });
      if (found && m.create && !m.resume && !id && found.peers.size) return send(ws, { t: "err", code: "TAKEN" });
      if (found && !found.peers.has(id) && found.peers.size >= MAX_PEERS) return send(ws, { t: "err", code: "FULL" });
      if (!found && rooms.size >= MAX_ROOMS) return send(ws, { t: "err", code: "FULL" });
      room = found ?? { code, peers: new Map(), tokens: new Map(), host: null, timer: null };
      rooms.set(code, room);
      clearTimeout(room.timer);
      // A returning token gets its old id back, so a dropped guest keeps their stats.
      me = { id: id ?? "p" + randomUUID().slice(0, 8), ws, hidden: false };
      if (typeof m.token === "string") room.tokens.set(m.token.slice(0, 64), me.id);
      const stale = room.peers.get(me.id);
      room.peers.set(me.id, me);
      stale?.ws.close(4001, "replaced");
      elect(room);
      send(ws, { t: "joined", id: me.id, code, host: room.host, peers: [...room.peers.keys()] });
      announce(room);
    }

    ws.on("close", () => {
      if (!me || room.peers.get(me.id) !== me) return;
      room.peers.delete(me.id);
      if (room.peers.size) {
        elect(room);
        announce(room);
      } else {
        const r = room;
        r.timer = setTimeout(() => rooms.get(r.code) === r && !r.peers.size && rooms.delete(r.code), emptyRoomMs);
        r.timer.unref?.();
      }
    });
  }

  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) ws.terminate();
      else {
        ws.alive = false;
        ws.ping();
      }
    }
  }, 5000);
  beat.unref?.();
  httpServer.on("close", () => clearInterval(beat));
  return { rooms, wss };
}
