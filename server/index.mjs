import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { attachRelay } from "./relay.mjs";

/** Production server: the built game and the relay on one port. */
const root = fileURLToPath(new URL("../dist", import.meta.url));
const port = Number(process.env.PORT) || 8787;
const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
  ".woff2": "font/woff2", ".woff": "font/woff", ".svg": "image/svg+xml", ".png": "image/png",
};

const server = createServer((req, res) => {
  let path;
  try {
    path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
  } catch {
    return res.writeHead(400).end();
  }
  const file = normalize(join(root, path === "/" ? "index.html" : path));
  if (path.includes("\0") || !file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile())
    return res.writeHead(404).end("Not found");
  res.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
});
attachRelay(server);
server.listen(port, () => {
  if (!existsSync(join(root, "index.html"))) console.warn("No build found. Run `npm run build` first.");
  console.log(`Ward Gauntlet on http://localhost:${port}`);
});
