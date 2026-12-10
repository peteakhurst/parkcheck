// Melbourne-style sign scenarios for the parking logic. Run with `npm test`
// (which pins TZ=Australia/Melbourne).
import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluate } from "../src/rules.js";

const WEEKDAYS = [1, 2, 3, 4, 5];

// A wall-clock moment in a fixed week: at("Mon", "10:00").
const MONDAY = new Date(2026, 9, 19); // 19 Oct 2026
function at(day, hhmm) {
  const offset = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(day);
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(2026, 9, 19 + offset, h, m);
}
const hhmm = (d) => d.toTimeString().slice(0, 5);

function plate(kind, extra = {}) {
  return { kind, minutes: null, payment: "none", days: [], start: null, end: null,
    permit_zone: null, tow_away: false, arrow: "none", raw_text: "", ...extra };
}

test("sanity: test week starts on a Monday", () => {
  assert.equal(MONDAY.getDay(), 1);
});

test("2P weekdays: parking at 10am means moving by noon", () => {
  const signs = [plate("time_limit", { minutes: 120, days: WEEKDAYS, start: "08:00", end: "18:00" })];
  const r = evaluate(signs, at("Mon", "10:00"));
  assert.equal(r.canPark, true);
  assert.equal(hhmm(r.leaveBy), "12:00");
});

test("2P ending at 6:30pm: park at 5pm and the limit stops counting", () => {
  // The restriction ends before 2 hours are up, so you're unrestricted after
  // 6:30pm — free until the next morning's window runs out.
  const signs = [plate("time_limit", { minutes: 120, days: WEEKDAYS, start: "07:30", end: "18:30" })];
  const r = evaluate(signs, at("Mon", "17:00"));
  assert.equal(r.canPark, true);
  assert.equal(r.leaveBy.getDay(), 2);
  assert.equal(hhmm(r.leaveBy), "09:30");
});

test("outside signed hours on the weekend: free until Monday's window fills", () => {
  const signs = [plate("time_limit", { minutes: 60, days: WEEKDAYS, start: "08:00", end: "18:00" })];
  const r = evaluate(signs, at("Sat", "11:00"));
  assert.equal(r.leaveBy.getDay(), 1);
  assert.equal(hhmm(r.leaveBy), "09:00");
});

test("Hoddle St style: 2P meter with a 4:30pm clearway cuts the stay short", () => {
  const signs = [
    plate("time_limit", { minutes: 120, payment: "meter", days: WEEKDAYS, start: "09:30", end: "16:30" }),
    plate("clearway", { days: WEEKDAYS, start: "16:30", end: "18:30", tow_away: true }),
  ];
  const r = evaluate(signs, at("Tue", "15:30"));
  assert.equal(r.canPark, true);
  assert.equal(hhmm(r.leaveBy), "16:30");
  assert.match(r.reason, /Clearway/);
  assert.ok(r.notes.some((n) => /Meter/.test(n)));
  assert.ok(r.notes.some((n) => /Tow-away/.test(n)));
});

test("during the clearway you can't park, and it says when it ends", () => {
  const signs = [plate("clearway", { days: WEEKDAYS, start: "16:30", end: "18:30", tow_away: true })];
  const r = evaluate(signs, at("Wed", "17:00"));
  assert.equal(r.canPark, false);
  assert.match(r.reason, /until 6:30/);
});

test("No Stopping at all times is never OK", () => {
  const r = evaluate([plate("no_stopping")], at("Sun", "03:00"));
  assert.equal(r.canPark, false);
});

test("No Parking explains the 2-minute drop-off rule", () => {
  const r = evaluate([plate("no_parking", { start: "07:00", end: "09:00", days: WEEKDAYS })], at("Thu", "08:00"));
  assert.equal(r.canPark, false);
  assert.ok(r.notes.some((n) => /2 minutes/.test(n)));
});

test("Saturday half-day line on the same plate", () => {
  const signs = [
    plate("time_limit", { minutes: 60, days: WEEKDAYS, start: "08:00", end: "18:00" }),
    plate("time_limit", { minutes: 60, days: [6], start: "08:00", end: "12:30" }),
  ];
  const r = evaluate(signs, at("Sat", "12:00"));
  // Window ends at 12:30 before the hour is up → free until Monday 9am.
  assert.equal(r.leaveBy.getDay(), 1);
  assert.equal(hhmm(r.leaveBy), "09:00");
});

test("1/4P loading-style short stay", () => {
  const r = evaluate([plate("time_limit", { minutes: 15, start: "07:00", end: "19:00" })], at("Fri", "12:00"));
  assert.equal(hhmm(r.leaveBy), "12:15");
});

test("resident permit exemption lifts the time limit", () => {
  const signs = [plate("time_limit", { minutes: 120, days: WEEKDAYS, start: "08:00", end: "18:00", permit_zone: "B" })];
  assert.equal(hhmm(evaluate(signs, at("Mon", "10:00")).leaveBy), "12:00");
  assert.equal(evaluate(signs, at("Mon", "10:00"), { permitZone: "b" }).leaveBy, null);
});

test("permit-only zone blocks non-holders", () => {
  const signs = [plate("permit_zone", { permit_zone: "C", start: "08:00", end: "23:00" })];
  assert.equal(evaluate(signs, at("Mon", "20:00")).canPark, false);
  assert.equal(evaluate(signs, at("Mon", "20:00"), { permitZone: "C" }).canPark, true);
});

test("loading zone blocks private cars", () => {
  const r = evaluate([plate("loading_zone", { minutes: 30, days: WEEKDAYS, start: "07:00", end: "18:00" })], at("Mon", "09:00"));
  assert.equal(r.canPark, false);
  assert.ok(r.notes.some((n) => /commercial/.test(n)));
});

test("overnight window (10pm–6am) applies after midnight", () => {
  const signs = [plate("no_parking", { days: [5], start: "22:00", end: "06:00" })];
  assert.equal(evaluate(signs, at("Sat", "02:00")).canPark, false); // Fri night into Sat
  assert.equal(evaluate(signs, at("Sat", "07:00")).canPark, true);
});

test("window ending at midnight", () => {
  const signs = [plate("time_limit", { minutes: 60, start: "18:00", end: "00:00" })];
  assert.equal(hhmm(evaluate(signs, at("Mon", "18:30")).leaveBy), "19:30");
  // Parked at 11:30pm: the window closes at midnight, so free until 7pm Tuesday.
  const late = evaluate(signs, at("Mon", "23:30")).leaveBy;
  assert.equal(late.getDay(), 2);
  assert.equal(hhmm(late), "19:00");
});

test("no signs: unrestricted for the week", () => {
  const r = evaluate([], at("Mon", "10:00"));
  assert.equal(r.canPark, true);
  assert.equal(r.leaveBy, null);
});
