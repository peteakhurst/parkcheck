// Renders test/signs/cases.js to PNGs with headless Chrome.
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { CASES } from "../test/signs/cases.js";

const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT = path.resolve("test/signs");
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "parkcheck-"));

const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);

function plateHtml(p) {
  const symbol = p.symbol
    ? `<div class="sym"><span>${p.symbol}</span><i></i></div>`
    : `<div class="big ${p.big.length > 3 ? "word" : ""}">${esc(p.big)}</div>`;
  return `<div class="plate ${p.color}">${symbol}${p.lines.map((l) => `<div>${esc(l)}</div>`).join("")}</div>`;
}

function pageHtml(c) {
  return `<!doctype html><meta charset="utf-8"><style>
  body { margin:0; width:600px; height:900px; background: linear-gradient(#9fb7c9, #c9d3cf 60%, #8a8f86);
         display:flex; justify-content:center; align-items:flex-start; font-family: Helvetica, Arial, sans-serif; }
  .pole { position:relative; margin-top:60px; display:flex; flex-direction:column; gap:14px; align-items:center;
          ${c.messy ? "transform: perspective(700px) rotateY(24deg) rotate(-5deg); filter: blur(1.1px) contrast(.7) brightness(1.08);" : ""} }
  .pole::before { content:""; position:absolute; top:-60px; bottom:-400px; width:22px; background:#777; z-index:-1; }
  .plate { width:230px; background:#fff; border:5px solid; border-radius:10px; padding:14px 10px; text-align:center;
           font-weight:700; font-size:26px; line-height:1.2; box-shadow: 0 3px 6px #0004; }
  .green { color:#0a7a3a; border-color:#0a7a3a; } .red { color:#c3161c; border-color:#c3161c; }
  .big { font-size:92px; line-height:1; margin-bottom:6px; } .big.word { font-size:36px; }
  .sym { position:relative; width:110px; height:110px; margin:0 auto 8px; border:10px solid #c3161c; border-radius:50%;
         box-sizing:border-box; display:flex; align-items:center; justify-content:center; }
  .sym span { font-size:70px; color:#c3161c; }
  .sym i { position:absolute; width:120%; height:10px; background:#c3161c; transform: rotate(-45deg); }
  </style><div class="pole">${c.plates.map(plateHtml).join("")}</div>`;
}

for (const c of CASES) {
  const html = path.join(tmp, `${c.id}.html`);
  await fs.writeFile(html, pageHtml(c));
  const png = path.join(OUT, `${c.id}.png`);
  execFileSync(CHROME, ["--headless", "--disable-gpu", "--hide-scrollbars", `--screenshot=${png}`,
    "--window-size=600,900", `file://${html}`], { stdio: "ignore" });
  console.log("wrote", path.relative(process.cwd(), png));
}
await fs.rm(tmp, { recursive: true });
