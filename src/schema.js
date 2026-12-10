// What we ask Claude to return when it reads a photo of a sign pole.
// Kept deliberately close to what's physically printed on Victorian signs;
// all the "so can I park?" reasoning happens in rules.js, not in the model.

export const SIGN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["readable", "signs", "summary", "uncertain"],
  properties: {
    readable: {
      type: "boolean",
      description: "False if no parking sign is legible in the photo.",
    },
    summary: {
      type: "string",
      description: "One short line restating the signs in plain English.",
    },
    uncertain: {
      type: "array",
      items: { type: "string" },
      description: "Anything you could not read or had to guess.",
    },
    signs: {
      type: "array",
      description: "One entry per time window per plate, top to bottom.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "minutes", "payment", "days", "start", "end", "permit_zone", "tow_away", "arrow", "raw_text"],
        properties: {
          kind: {
            type: "string",
            enum: [
              "time_limit", "no_stopping", "clearway", "no_parking", "loading_zone",
              "permit_zone", "disabled", "bus_zone", "taxi_zone", "tram_stop", "other_reserved",
            ],
          },
          minutes: {
            type: ["integer", "null"],
            description: "Time limit in minutes: 1P=60, 2P=120, 1/2P=30, 1/4P=15. Null if none.",
          },
          payment: { type: "string", enum: ["meter", "ticket", "none"] },
          days: {
            type: "array",
            items: { type: "integer" },
            description: "Days it applies, 0=Sunday … 6=Saturday. Empty means every day.",
          },
          start: { type: ["string", "null"], description: "24h HH:MM, or null if it applies at all times." },
          end: { type: ["string", "null"], description: "24h HH:MM, or null if it applies at all times." },
          permit_zone: { type: ["string", "null"], description: "Permit area letter/code if 'permit holders excepted' or a permit zone." },
          tow_away: { type: "boolean" },
          arrow: { type: "string", enum: ["left", "right", "both", "none"] },
          raw_text: { type: "string", description: "Text on this plate, as printed." },
        },
      },
    },
  },
};

export const SYSTEM_PROMPT = `You read street parking signs in Victoria, Australia (mostly Melbourne) from photos and transcribe them into structured data. Another program decides whether the driver can park, so report exactly what the signs say rather than giving advice.

How Victorian signs work:
- "2P" means 2-hour parking, "1P" 1 hour, "1/2P" 30 minutes, "1/4P" 15 minutes, "P5" or "5 MIN" means 5 minutes. A plain "P" with times and no number is parking with no time limit (use minutes: null, kind time_limit).
- "METER" or "TICKET" on the plate means paid parking during those hours.
- Green plates are permissive (time limits). Red plates are prohibitions: "NO STOPPING" (red S in a circle crossed out), "NO PARKING" (P in a circle crossed out), "CLEARWAY" (often with "TOW AWAY AREA" — set tow_away).
- "Permit zone", "residents excepted", or "Area X permits excepted": use kind permit_zone with the code when the plate reserves the space for permit holders only; when it's a time limit that permit holders are exempt from, keep kind time_limit and set permit_zone.
- Each line of times on a plate is its own entry: "2P 8AM-6PM MON-FRI / 8AM-12:30PM SAT" becomes two entries with the same kind and minutes.
- No days printed means every day. No times printed means at all times (start and end null).
- Signs on a pole are stacked; list every plate you can see, top to bottom. Note the arrow direction on each plate.
- "12AM" or "MIDNIGHT" as an end time is 00:00.

If a plate is blurry, cut off, or covered, still record what you can and say what is missing in "uncertain". Never invent a time or limit you cannot see.`;
