import { defineConfig } from "vite";
import { attachRelay } from "./server/relay.mjs";

/** Runs the room relay inside the dev/preview server, so one command is enough. */
const relayPlugin = {
  name: "ward-relay",
  configureServer(server) {
    if (server.httpServer) attachRelay(server.httpServer);
  },
  configurePreviewServer(server) {
    attachRelay(server.httpServer);
  },
};

export default defineConfig({
  base: "./",
  plugins: [relayPlugin],
  test: { include: ["tests/**/*.test.ts"] },
});
