// Synthetic Victorian sign poles with known answers. `npm run make-signs`
// renders each to a PNG; `npm run eval` sends the PNGs to Claude and checks
// what comes back against `expect`.
//
// Plates are drawn top to bottom. Each plate: { color, lines[], symbol? }.
// `expect` lists the restrictions the reader should produce (order ignored).

const WD = [1, 2, 3, 4, 5];
const r = (kind, extra = {}) => ({ kind, minutes: null, days: [], start: null, end: null, permit_zone: null, ...extra });

export const CASES = [
  {
    id: "01-2p-weekdays",
    plates: [{ color: "green", big: "2P", lines: ["8AM-6PM", "MON-FRI"] }],
    expect: [r("time_limit", { minutes: 120, days: WD, start: "08:00", end: "18:00" })],
  },
  {
    id: "02-2p-meter-with-saturday",
    plates: [{ color: "green", big: "2P", lines: ["METER", "7.30AM-6.30PM", "MON-FRI", "7.30AM-12.30PM", "SAT"] }],
    expect: [
      r("time_limit", { minutes: 120, days: WD, start: "07:30", end: "18:30" }),
      r("time_limit", { minutes: 120, days: [6], start: "07:30", end: "12:30" }),
    ],
  },
  {
    id: "03-meter-over-clearway",
    plates: [
      { color: "red", big: "CLEARWAY", lines: ["4.30PM-6.30PM", "MON-FRI", "TOW AWAY AREA"] },
      { color: "green", big: "1P", lines: ["METER", "9.30AM-4.30PM", "MON-FRI"] },
    ],
    expect: [
      r("clearway", { days: WD, start: "16:30", end: "18:30" }),
      r("time_limit", { minutes: 60, days: WD, start: "09:30", end: "16:30" }),
    ],
  },
  {
    id: "04-no-stopping",
    plates: [{ color: "red", symbol: "S", lines: [] }],
    expect: [r("no_stopping")],
  },
  {
    id: "05-quarter-p",
    plates: [{ color: "green", big: "¼P", lines: ["7AM-7PM"] }],
    expect: [r("time_limit", { minutes: 15, start: "07:00", end: "19:00" })],
  },
  {
    id: "06-loading-zone-then-2p",
    plates: [
      { color: "red", big: "LOADING ZONE", lines: ["30 MIN", "7AM-6PM", "MON-FRI"] },
      { color: "green", big: "2P", lines: ["6PM-10PM"] },
    ],
    expect: [
      r("loading_zone", { minutes: 30, days: WD, start: "07:00", end: "18:00" }),
      r("time_limit", { minutes: 120, start: "18:00", end: "22:00" }),
    ],
  },
  {
    id: "07-permit-exempt",
    plates: [{ color: "green", big: "2P", lines: ["8AM-6PM", "MON-SAT", "AREA B PERMITS", "EXCEPTED"] }],
    expect: [r("time_limit", { minutes: 120, days: [1, 2, 3, 4, 5, 6], start: "08:00", end: "18:00", permit_zone: "B" })],
  },
  {
    id: "08-no-parking-morning",
    plates: [{ color: "red", symbol: "P", lines: ["7AM-9AM", "MON-FRI"] }],
    expect: [r("no_parking", { days: WD, start: "07:00", end: "09:00" })],
  },
  {
    // Same as 03 but photographed badly: tilted, low contrast, slight blur.
    id: "09-meter-over-clearway-messy",
    messy: true,
    plates: [
      { color: "red", big: "CLEARWAY", lines: ["4.30PM-6.30PM", "MON-FRI", "TOW AWAY AREA"] },
      { color: "green", big: "1P", lines: ["METER", "9.30AM-4.30PM", "MON-FRI"] },
    ],
    expect: [
      r("clearway", { days: WD, start: "16:30", end: "18:30" }),
      r("time_limit", { minutes: 60, days: WD, start: "09:30", end: "16:30" }),
    ],
  },
];
