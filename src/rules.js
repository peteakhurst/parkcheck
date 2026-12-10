// Decides "can I park here, and until when?" from the signs read off a pole.
// Pure and dependency-free so it runs in the browser and under `node --test`.
//
// Times are wall-clock in the device's timezone (Melbourne for real use;
// the test script pins TZ=Australia/Melbourne).

// Restrictions that mean you can't leave the car here at all while active.
const PROHIBITED = new Set([
  "no_stopping",
  "clearway",
  "no_parking",
  "bus_zone",
  "taxi_zone",
  "tram_stop",
]);

// Restrictions that only certain vehicles/people may use.
const RESERVED = new Set(["loading_zone", "permit_zone", "disabled", "other_reserved"]);

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LOOKAHEAD_MIN = 7 * 24 * 60;

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

// Is `sign` in force at this wall-clock moment?
// A window whose end is at or before its start runs past midnight
// (e.g. 10PM–6AM), and belongs to the day it started on.
export function isActive(sign, date) {
  if (!sign.start || !sign.end) return sign.days.includes(date.getDay()) || sign.days.length === 0;
  const start = toMinutes(sign.start);
  let end = toMinutes(sign.end);
  if (end === 0) end = 24 * 60; // "8AM-12AM" means until midnight
  const now = date.getHours() * 60 + date.getMinutes();
  const today = date.getDay();
  const yesterday = (today + 6) % 7;
  const days = sign.days.length ? sign.days : [0, 1, 2, 3, 4, 5, 6];
  if (end > start) return days.includes(today) && now >= start && now < end;
  // Overnight window.
  return (days.includes(today) && now >= start) || (days.includes(yesterday) && now < end);
}

function permitExempt(sign, profile) {
  return Boolean(profile.permitZone && sign.permit_zone &&
    profile.permitZone.toUpperCase() === sign.permit_zone.toUpperCase());
}

function blocks(sign, profile) {
  if (PROHIBITED.has(sign.kind)) return true;
  if (sign.kind === "permit_zone") return !permitExempt(sign, profile);
  if (sign.kind === "disabled") return !profile.disabledPermit;
  if (sign.kind === "loading_zone") return !profile.commercialVehicle;
  if (RESERVED.has(sign.kind)) return true;
  return false;
}

function describe(sign) {
  const labels = {
    no_stopping: "No Stopping",
    clearway: "Clearway (tow-away)",
    no_parking: "No Parking",
    bus_zone: "Bus Zone",
    taxi_zone: "Taxi Zone",
    tram_stop: "Tram stop",
    loading_zone: "Loading Zone",
    permit_zone: sign.permit_zone ? `Permit Zone ${sign.permit_zone}` : "Permit Zone",
    disabled: "Disabled parking",
    other_reserved: "Reserved",
    time_limit: sign.minutes ? `${formatLimit(sign.minutes)} limit` : "Parking",
  };
  return labels[sign.kind] ?? sign.kind;
}

export function formatLimit(minutes) {
  if (minutes % 60 === 0) return `${minutes / 60}P`;
  if (minutes === 30) return "½P";
  if (minutes === 15) return "¼P";
  return `${minutes} min`;
}

export function formatTime(date, from) {
  const t = date.toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" });
  const sameDay = from && date.toDateString() === from.toDateString();
  return sameDay ? t : `${DAY_NAMES[date.getDay()]} ${t}`;
}

function addMinutes(date, n) {
  return new Date(date.getTime() + n * 60_000);
}

// Main entry point.
//   signs:   the restrictions read off the pole (see src/schema.js)
//   now:     a Date
//   profile: { permitZone?: "B", disabledPermit?: bool, commercialVehicle?: bool }
// Returns { canPark, leaveBy, reason, notes[] }.
//   leaveBy is a Date, or null when nothing restricts you for the next week.
export function evaluate(signs, now = new Date(), profile = {}) {
  const notes = [];
  const start = new Date(now);
  start.setSeconds(0, 0);

  // Step through the coming week a minute at a time. Cheap (≈10k steps) and
  // much easier to get right than interval algebra for stacked signs.
  let limitStartedAt = null; // when the current time-limit window began counting
  for (let i = 0; i <= LOOKAHEAD_MIN; i++) {
    const t = addMinutes(start, i);
    const active = signs.filter((s) => isActive(s, t));

    const blocker = active.find((s) => blocks(s, profile));
    if (blocker) {
      if (i === 0) {
        const end = nextChange(signs, t, (x) => !blocks(x, profile) || !isActive(x, t));
        return {
          canPark: false,
          leaveBy: null,
          reason: `${describe(blocker)} now` + (end ? ` — until ${formatTime(end.at, now)}` : ""),
          blocker,
          notes: blockerNotes(blocker),
        };
      }
      return withPayNotes(signs, now, {
        canPark: true,
        leaveBy: t,
        reason: `${describe(blocker)} starts ${formatTime(t, now)}`,
        notes: [...notes, ...blockerNotes(blocker)],
      });
    }

    const limits = active.filter((s) => s.kind === "time_limit" && s.minutes && !permitExempt(s, profile));
    if (limits.length) {
      const limit = Math.min(...limits.map((s) => s.minutes));
      if (limitStartedAt === null) limitStartedAt = i;
      if (i - limitStartedAt >= limit) {
        return withPayNotes(signs, now, {
          canPark: true,
          leaveBy: t,
          reason: `${formatLimit(limit)} limit — move by ${formatTime(t, now)}`,
          notes,
        });
      }
    } else {
      limitStartedAt = null;
    }
  }

  return withPayNotes(signs, now, {
    canPark: true,
    leaveBy: null,
    reason: "No restrictions apply for the next 7 days",
    notes,
  });
}

// Next minute (within a day) at which the active blocker set stops blocking.
function nextChange(signs, from, isClear) {
  for (let i = 1; i <= 24 * 60; i++) {
    const t = addMinutes(from, i);
    const stillBlocked = signs.some((s) => isActive(s, t) && !isClear(s));
    if (!stillBlocked) return { at: t };
  }
  return null;
}

function blockerNotes(sign) {
  const notes = [];
  if (sign.kind === "clearway" || sign.tow_away) notes.push("Tow-away area — cars are towed, not just fined.");
  if (sign.kind === "no_parking") notes.push("You may stop for up to 2 minutes to drop off or pick up, staying within 3 m of the car.");
  if (sign.kind === "loading_zone") notes.push("Loading zones are for commercial vehicles loading goods.");
  return notes;
}

function withPayNotes(signs, now, result) {
  const paid = signs.find((s) => isActive(s, now) && (s.payment === "meter" || s.payment === "ticket"));
  if (paid) result.notes.unshift(paid.payment === "meter" ? "Meter parking — pay now (app or machine)." : "Ticket parking — display a ticket.");
  return result;
}
