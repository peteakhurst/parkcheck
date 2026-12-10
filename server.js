// Tiny server: serves the phone UI from public/ and src/, and proxies sign
// photos to Claude so the API key never reaches the browser.
import http from "node:http";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { readSign } from "./src/extract.js";

const PORT = Number(process.env.PORT) || 5173;
const ROOT = path.dirname(new URL(import.meta.url).pathname);
const STATIC = { "/": "public/index.html", "/rules.js": "src/rules.js" };
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css" };
const MAX_BODY = 12 * 1024 * 1024;

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error("Image too large"), { status: 413 });
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function send(res, status, body, type = "application/json") {
  res.writeHead(status, { "content-type": type });
  res.end(type === "application/json" ? JSON.stringify(body) : body);
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "POST" && req.url === "/api/read-sign") {
      const { image, text } = await readBody(req);
      if (!image && !text) return send(res, 400, { error: "Send an image or text." });
      const started = Date.now();
      const result = await readSign({ image, text });
      console.log(`read sign in ${Date.now() - started}ms:`, result.summary);
      return send(res, 200, result);
    }
    // Sample signs: the same paths the Netlify build publishes
    const urlPath = req.url.split("?")[0];
    const sample = urlPath.match(/^\/samples\/([\w-]+\.png|readings\.json|photos\/[\w-]+\.jpg)$/)?.[1];
    if (req.method === "GET" && sample) {
      const file = sample.endsWith(".png") ? path.join(ROOT, "test/signs", sample) : path.join(ROOT, "samples", sample);
      const type = { ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json" }[path.extname(sample)];
      return send(res, 200, await fs.readFile(file), type);
    }
    const file = STATIC[urlPath];
    if (req.method === "GET" && file) {
      const body = await fs.readFile(path.join(ROOT, file));
      return send(res, 200, body, TYPES[path.extname(file)]);
    }
    send(res, 404, { error: "Not found" });
  } catch (err) {
    console.error(err);
    const status = err.status >= 400 && err.status < 600 ? err.status : 500;
    let message = err.message;
    if (err instanceof Anthropic.AuthenticationError || /authentication method/.test(message)) message = "API key missing or invalid — set ANTHROPIC_API_KEY in .env";
    else if (err instanceof Anthropic.RateLimitError) message = "Rate limited — try again in a moment";
    else if (err instanceof Anthropic.APIConnectionError) message = "Couldn't reach the Claude API";
    send(res, status, { error: message });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  const lan = Object.values(os.networkInterfaces()).flat()
    .find((i) => i && i.family === "IPv4" && !i.internal)?.address;
  console.log(`ParkCheck running:\n  this Mac:   http://localhost:${PORT}`);
  if (lan) console.log(`  your phone: http://${lan}:${PORT}  (same Wi-Fi)`);
  if (!process.env.ANTHROPIC_API_KEY) console.log("\n⚠️  ANTHROPIC_API_KEY isn't set — add it to .env before reading signs.");
});
