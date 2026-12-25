import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, it } from "vitest";
import WebSocket from "ws";
// @ts-expect-error plain JS module
import { attachRelay } from "../server/relay.mjs";

let server: Server;
let url: string;
const open: WebSocket[] = [];
beforeEach(async () => {
  server = createServer();
  attachRelay(server);
  await new Promise<void>((r) => server.listen(0, r));
  url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/ws`;
});
afterEach(() => {
  open.splice(0).forEach((w) => w.terminate());
  server.close();
});

async function client(join: object) {
  const ws = new WebSocket(url);
  open.push(ws);
  const log: any[] = [];
  ws.on("message", (d) => log.push(JSON.parse(d.toString())));
  await new Promise((r) => ws.on("open", r));
  const send = (m: object) => ws.send(JSON.stringify(m));
  const wait = async (f: (m: any) => boolean) => {
    for (let i = 0; i < 100; i++) {
      const hit = log.find(f);
      if (hit) return hit;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error("timeout: " + JSON.stringify(log));
  };
  send({ t: "join", ...join });
  const first = await wait((m) => m.t === "joined" || m.t === "err");
  return { ws, log, send, wait, first };
}

it("creates, joins, routes, and reports bad codes", async () => {
  const a = await client({ code: "MED26", create: true, token: "a" });
  const b = await client({ code: "med26", token: "b" });
  expect(b.first.host).toBe(a.first.id);
  b.send({ t: "msg", to: "host", d: { hi: 1 } });
  expect(await a.wait((m) => m.t === "msg")).toMatchObject({ from: b.first.id, d: { hi: 1 } });
  expect((await client({ code: "ZZZZ" })).first.code).toBe("NOT_FOUND");
  expect((await client({ code: "MED26", create: true })).first.code).toBe("TAKEN");
  expect((await client({ code: "A!", create: true })).first.code).toBe("BAD_CODE");
});

it("moves the host when it hides or leaves, and gives returning players their id", async () => {
  const a = await client({ code: "WARD", create: true, token: "a" });
  const b = await client({ code: "WARD", token: "b" });
  a.send({ t: "vis", hidden: true });
  await b.wait((m) => m.t === "peers" && m.host === b.first.id);
  a.send({ t: "vis", hidden: false });
  b.ws.close();
  await a.wait((m) => m.t === "peers" && m.host === a.first.id && m.peers.length === 1);
  expect((await client({ code: "WARD", token: "b" })).first.id).toBe(b.first.id);
});

it("caps a room at 24, spectators included", async () => {
  await client({ code: "FULL", create: true });
  for (let i = 0; i < 23; i++) await client({ code: "FULL" });
  expect((await client({ code: "FULL" })).first.code).toBe("FULL");
});
