// Assembles the static demo in dist/: the page, the rules engine, and the sample
// signs with their saved readings. Netlify runs this; the API lives in netlify/functions/.
import fs from "node:fs/promises";
import path from "node:path";
import { CASES } from "../test/signs/cases.js";

const OUT = path.resolve("dist");
await fs.rm(OUT, { recursive: true, force: true });
await fs.mkdir(path.join(OUT, "samples/photos"), { recursive: true });
// DEMO_MODE=samples hides live photo reading (no API key on the site)
let html = await fs.readFile("public/index.html", "utf8");
if (process.env.DEMO_MODE === "samples") html = html.replace('<html lang="en-AU">', '<html lang="en-AU" data-mode="samples">');
await fs.writeFile(path.join(OUT, "index.html"), html);
await fs.copyFile("src/rules.js", path.join(OUT, "rules.js"));
await fs.copyFile("samples/readings.json", path.join(OUT, "samples/readings.json"));
for (const { id } of CASES) await fs.copyFile(`test/signs/${id}.png`, path.join(OUT, "samples", `${id}.png`));
for (const f of await fs.readdir("samples/photos")) await fs.copyFile(`samples/photos/${f}`, path.join(OUT, "samples/photos", f));
console.log(`Built dist/ with ${CASES.length} sample signs`);
