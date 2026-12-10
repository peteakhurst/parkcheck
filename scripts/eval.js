// Sends every sign image in test/signs/ to Claude and checks the result.
//
// Expected answers come from test/signs/cases.js (synthetic signs) or, for
// your own photos, a JSON file next to the image with the same name:
//   test/signs/lygon-st.jpg  +  test/signs/lygon-st.json  ({ "expect": [...] })
//
// Two scores per image:
//   read    – did it transcribe every restriction exactly (kind, limit, days, times, permit)?
//   verdict – does the app give the same "can I park / until when" answer as the
//             true signs would, across a spread of times through the week?
//
// Usage: npm run eval [-- filter]
import fs from "node:fs/promises";
import path from "node:path";
import { readSign, MODEL } from "../src/extract.js";
import { evaluate } from "../src/rules.js";
import { CASES } from "../test/signs/cases.js";

const DIR = path.resolve("test/signs");
const filter = process.argv[2] ?? "";
const TYPES = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

// Check times: every 30 min across one week (Mon 19 Oct 2026 onward).
const PROBES = Array.from({ length: 7 * 48 }, (_, i) => new Date(2026, 9, 19, 0, i * 30));

const key = (s) => [s.kind, s.minutes ?? "-", [...(s.days?.length ? s.days : [0, 1, 2, 3, 4, 5, 6])].sort().join(""),
  s.start ?? "-", s.end ?? "-", (s.permit_zone ?? "-").toUpperCase()].join("|");

function compareRead(expected, got) {
  const want = expected.map(key).sort();
  const have = got.map(key).sort();
  const missing = want.filter((k) => !have.includes(k));
  const extra = have.filter((k) => !want.includes(k));
  return { ok: !missing.length && !extra.length, missing, extra };
}

function compareVerdicts(expected, got) {
  const full = (s) => ({ payment: "none", tow_away: false, arrow: "none", raw_text: "", ...s });
  const wrong = [];
  for (const t of PROBES) {
    const a = evaluate(expected.map(full), t);
    const b = evaluate(got, t);
    if (a.canPark !== b.canPark || a.leaveBy?.getTime() !== b.leaveBy?.getTime()) wrong.push(t);
  }
  return { agree: PROBES.length - wrong.length, wrong };
}

const files = (await fs.readdir(DIR)).filter((f) => TYPES[path.extname(f).toLowerCase()] && f.includes(filter)).sort();
if (!files.length) {
  console.log("No images found. Run `npm run make-signs` or add photos to test/signs/.");
  process.exit(1);
}

console.log(`Model: ${MODEL}\n`);
let readOk = 0, verdictOk = 0, scored = 0, inTok = 0, outTok = 0;

for (const file of files) {
  const id = path.basename(file, path.extname(file));
  let expect = CASES.find((c) => c.id === id)?.expect;
  if (!expect) {
    try { expect = JSON.parse(await fs.readFile(path.join(DIR, `${id}.json`), "utf8")).expect; } catch {}
  }

  const data = (await fs.readFile(path.join(DIR, file))).toString("base64");
  const started = Date.now();
  let result;
  try {
    result = await readSign({ image: { data, mediaType: TYPES[path.extname(file).toLowerCase()] } });
  } catch (err) {
    console.log(`✗ ${id}: ${err.message}`);
    continue;
  }
  inTok += result.usage.input_tokens;
  outTok += result.usage.output_tokens;
  const secs = ((Date.now() - started) / 1000).toFixed(1);

  if (!expect) {
    console.log(`? ${id} (${secs}s, no expected answer): ${result.summary}`);
    continue;
  }
  scored++;
  const read = compareRead(expect, result.signs);
  const verdict = compareVerdicts(expect, result.signs);
  if (read.ok) readOk++;
  if (!verdict.wrong.length) verdictOk++;

  const mark = read.ok ? "✓" : verdict.wrong.length ? "✗" : "~";
  console.log(`${mark} ${id} (${secs}s) verdicts ${verdict.agree}/${PROBES.length} — ${result.summary}`);
  for (const m of read.missing) console.log(`    missing: ${m}`);
  for (const e of read.extra) console.log(`    extra:   ${e}`);
  if (result.uncertain.length) console.log(`    unsure:  ${result.uncertain.join("; ")}`);
  if (verdict.wrong.length) {
    const t = verdict.wrong[0];
    console.log(`    first wrong verdict: ${t.toLocaleString("en-AU", { weekday: "short", hour: "numeric", minute: "2-digit" })}`);
  }
}

console.log(`\nExact reads: ${readOk}/${scored}   Correct verdicts all week: ${verdictOk}/${scored}`);
console.log(`Tokens: ${inTok} in / ${outTok} out`);
