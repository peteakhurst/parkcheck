// Reads each sample sign in test/signs/ once with Claude and saves the answers to
// samples/readings.json. The demo shows these for the sample signs, so tapping one
// costs nothing. Re-run after changing the prompt or schema: npm run read-samples
import fs from "node:fs/promises";
import path from "node:path";
import { readSign, MODEL } from "../src/extract.js";
import { CASES } from "../test/signs/cases.js";

const DIR = path.resolve("test/signs");
const OUT = path.resolve("samples/readings.json");

const readings = {};
for (const { id } of CASES) {
  const data = (await fs.readFile(path.join(DIR, `${id}.png`))).toString("base64");
  const started = Date.now();
  const result = await readSign({ image: { mediaType: "image/png", data } });
  const ms = Date.now() - started;
  delete result.usage;
  readings[id] = result;
  console.log(`${id}  ${ms}ms  ${result.summary}`);
}
await fs.writeFile(OUT, JSON.stringify({ model: MODEL, readAt: new Date().toISOString(), readings }, null, 2) + "\n");
console.log(`\nSaved ${Object.keys(readings).length} readings to ${path.relative(process.cwd(), OUT)}`);
