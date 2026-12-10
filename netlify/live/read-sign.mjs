// The live demo's one server route: POST a sign photo (or typed sign text), get Claude's reading back.
// Every read costs real money, so there are two caps, counted per Melbourne day in Netlify Blobs:
//   DAILY_LIVE_READS  across all visitors (default 30)
//   PER_VISITOR_READS per IP address        (default 3)
// The sample signs on the page never come here: their readings are saved with the site.
import { getStore } from "@netlify/blobs";
import { readSign } from "../../src/extract.js";

const DAILY = Number(process.env.DAILY_LIVE_READS) || 30;
const PER_VISITOR = Number(process.env.PER_VISITOR_READS) || 3;
const MAX_BODY = 5 * 1024 * 1024; // a ~1568px JPEG is well under this
const MAX_TEXT = 600;

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

// Melbourne date, so the cap resets at local midnight
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Melbourne" });

// Hash the IP so raw addresses are never stored
async function visitorKey(ip) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`parkcheck:${ip}`));
  return [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export default async (req, context) => {
  if (req.method !== "POST") return json(405, { error: "POST a sign photo." });

  const raw = await req.text();
  if (raw.length > MAX_BODY) return json(413, { error: "That photo is too large." });
  let image, text;
  try {
    ({ image, text } = JSON.parse(raw));
  } catch {
    return json(400, { error: "Send an image or text." });
  }
  if (!image && !text) return json(400, { error: "Send an image or text." });
  if (text && text.length > MAX_TEXT) return json(400, { error: "That sign text is too long." });
  if (image && !/^image\/(jpeg|png|webp|gif)$/.test(image.mediaType ?? "")) {
    return json(400, { error: "Send a JPEG, PNG or WebP photo." });
  }

  // Count before calling Claude, so a burst of parallel requests can't slip past the cap.
  const store = getStore({ name: "parkcheck-quota", consistency: "strong" });
  const day = today();
  const who = await visitorKey(context.ip ?? "unknown");
  const [total, mine] = await Promise.all([
    store.get(`${day}/total`).then(Number),
    store.get(`${day}/${who}`).then(Number),
  ]);
  if (total >= DAILY) {
    return json(429, { error: "The live demo has used today’s reads. Try a sample sign, or come back tomorrow.", remaining: 0 });
  }
  if (mine >= PER_VISITOR) {
    return json(429, { error: `That’s your ${PER_VISITOR} live reads for today. The sample signs still work.`, remaining: 0 });
  }
  await Promise.all([store.set(`${day}/total`, String(total + 1)), store.set(`${day}/${who}`, String(mine + 1))]);
  const remaining = Math.max(0, Math.min(DAILY - total - 1, PER_VISITOR - mine - 1));

  try {
    const started = Date.now();
    const result = await readSign({ image, text });
    console.log(`read sign in ${Date.now() - started}ms:`, result.summary);
    delete result.usage;
    return json(200, { ...result, remaining });
  } catch (err) {
    console.error(err);
    return json(502, { error: "Couldn’t read the sign just now. Try again in a moment.", remaining });
  }
};

export const config = { path: "/api/read-sign" };
