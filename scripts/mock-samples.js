// Builds samples/readings.json from the answer keys in test/signs/cases.js, in the same
// shape Claude returns, so the demo works with no API key. Each reading is what the sign
// actually says, which is what a perfect read would give.
// For real readings from Claude instead: npm run read-samples (needs ANTHROPIC_API_KEY).
import fs from "node:fs/promises";
import { CASES } from "../test/signs/cases.js";

const plateText = (p) => [p.big ?? (p.symbol === "S" ? "NO STOPPING" : p.symbol === "P" ? "NO PARKING" : ""), ...p.lines]
  .filter(Boolean).join(" ");

const readings = {};
for (const c of CASES) {
  const signs = c.expect.map((e, i) => {
    // One plate can hold several time windows (02); otherwise entries follow the plates top to bottom.
    const plate = c.plates.length === 1 ? c.plates[0] : c.plates[i];
    const text = plateText(plate);
    return {
      ...e,
      payment: /METER/.test(text) ? "meter" : /TICKET/.test(text) ? "ticket" : "none",
      tow_away: /TOW AWAY/.test(text),
      arrow: "none",
      raw_text: text,
    };
  });
  readings[c.id] = {
    readable: true,
    summary: c.plates.map(plateText).join(" / "),
    uncertain: [],
    signs,
  };
}
await fs.mkdir("samples", { recursive: true });
await fs.writeFile("samples/readings.json", JSON.stringify({ mock: true, readings }, null, 2) + "\n");
console.log(`Wrote ${CASES.length} mock readings to samples/readings.json`);
