// Builds samples/readings.json from the answer keys in test/signs/cases.js, in the same
// shape Claude returns, so the demo works with no API key. Each reading is what the sign
// actually says, which is what a perfect read would give.
// For real readings from Claude instead: npm run read-samples (needs ANTHROPIC_API_KEY).
import fs from "node:fs/promises";
import { CASES } from "../test/signs/cases.js";

// Short labels for the synthetic signs
const NAMES = {
  "01-2p-weekdays": "2P weekdays",
  "02-2p-meter-with-saturday": "2P meter, Saturday",
  "03-meter-over-clearway": "Clearway over 1P meter",
  "04-no-stopping": "No stopping",
  "05-quarter-p": "¼P",
  "06-loading-zone-then-2p": "Loading zone, then 2P",
  "07-permit-exempt": "Permit zone exempt",
  "08-no-parking-morning": "No parking mornings",
  "09-meter-over-clearway-messy": "Clearway, messy photo",
};

const plateText = (p) => [p.big ?? (p.symbol === "S" ? "NO STOPPING" : p.symbol === "P" ? "NO PARKING" : ""), ...p.lines]
  .filter(Boolean).join(" ");

// Real photos first (samples/photos.json: hand-read, with licence credits), then the synthetic signs
const { photos } = JSON.parse(await fs.readFile("samples/photos.json", "utf8"));
const readings = {};
for (const p of photos) {
  readings[p.id] = { name: p.name, image: `/samples/photos/${p.id}.jpg`, focus: p.focus, credit: p.credit, ...p.reading };
}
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
    name: NAMES[c.id] ?? c.id,
    image: `/samples/${c.id}.png`,
    readable: true,
    summary: c.plates.map(plateText).join(" / "),
    uncertain: [],
    signs,
  };
}
await fs.mkdir("samples", { recursive: true });
await fs.writeFile("samples/readings.json", JSON.stringify({ mock: true, readings }, null, 2) + "\n");
console.log(`Wrote ${Object.keys(readings).length} readings (${photos.length} photos, ${CASES.length} synthetic) to samples/readings.json`);
