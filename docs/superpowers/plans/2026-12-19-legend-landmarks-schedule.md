# Floating Legend, Four More Landmarks, Timetable Trains: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** A floating legend beside a followed vehicle; Roy Thomson Hall, Yonge-Dundas (Sankofa) Square, the Legislature and
One Bloor rendered truly; GO trains and UP Express placed from their timetables until a Metrolinx key exists.

**Architecture:** Pure, tested helpers for each piece (timetable lookups and positions on the server, legend rows on the
client, model geometry in the bake), thin wiring around them. Approved in conversation on 19 Dec 2026 (owner: "yes, go for it").

**Tech Stack:** TypeScript, Three.js, Vitest; Python bake (numpy, shapely).

## Global Constraints
- Nothing guessed in the legend: a row appears only when its value is known.
- Timetable trains have `basis: 'scheduled'`, never `observed`; they stop when the live feed's key is set.
- Footnote wherever they show: layer note "timetable"; legend and card: the feed's `note` from city.json.
- Engine changes generic (city.json settings); Toronto's in `cities/toronto/`.

## Review Focus
1. A trip past midnight (GTFS times over 24:00) and a service that runs only on some dates (calendar_dates).
2. A followed vehicle that leaves the screen or is dropped: the legend hides, never sticks at a stale place.
3. The legend for a kind with almost nothing known (a private aircraft): still sensible, no empty rows.
4. Live key arrives while timetable trains are showing: they stop at the next poll; no doubles.
5. Screens at Yonge-Dundas at noon: not glowing like night.

### Task 1: Destination and next stop names from the timetable
- `server/src/adapters/transit/_gtfs.ts`: `headsigns(tripsTxt) -> Record<trip_id, headsign>`, `stopNames(stopsTxt) -> Record<stop_id, name>`;
  `gtfsRoutes` callers also load these; `gtfs-rt.ts` sets `props.to` and `props.next`.
- Tests (`tests/gtfs-rt.test.ts`): parse a 3-line trips.txt and stops.txt (quoted names with commas).

### Task 2: Floating legend
- `web/src/ui/legend.ts`: `legendRows(e: Entity, extra: { model?: string; delayS?: number; note?: string; now: number }) -> { title: string; rows: string[]; foot?: string }`
  and `class Legend` (a DOM element moved each frame to the projected position of the followed vehicle, hidden when not following,
  off-screen or dropped). Wired in `main.ts`/`app.ts` from the rig's follow state.
- Tests (`tests/legend.test.ts`): streetcar, aircraft (no route), private aircraft (type only), vessel, scheduled GO train (foot note).

### Task 3: Timetable trains
- `server/src/adapters/transit/_schedule.ts`: `activeServices(calendar, calendarDates, yyyymmdd, weekday) -> Set<string>`;
  `positionAt(stops: {t: seconds, d: metres}[], t) -> { d, next, stopped } | undefined`; `loadSchedule(zips, routeTypes) -> Trip[]`.
- `server/src/adapters/transit/schedule.ts`: one adapter `schedule-<id>` per transit entry with `"schedule": true`; dormant output
  when the entry's key is set (`optional: [key]`); kind from route type; `basis: 'scheduled'`; positions along the trip's shape.
- `shared/city.ts`: `transit[].schedule?: boolean`, `transit[].note?: string`; `text.layerNotes?: Record<layer, note>`.
- Tests (`tests/schedule.test.ts`): services by weekday and by date exceptions; position between two stops, at a stop (dwell), past
  midnight (25:10:00), before first and after last stop (undefined).
- Toronto: `go` entry `schedule: true`, `note`, layer note "timetable", registry record `schedule-go`.

### Task 4: Landmarks
- Shader tints 16 sandstone (pink-brown, small arched windows), 17 screen (emissive colour cycling, night-weighted).
- `cities/toronto/bake/landmarks.py`: Roy Thomson Hall (round hall under a mirrored glass bowl sloping in, concrete base),
  One Bloor East (257 m elliptical tower, balcony bands bulging in and out floor by floor), Yonge-Dundas screens (panels on the
  façades around the square, from fixed positions, tint screen). `bake.json` landmarks: Legislature → stone, sandstone tint.
- Tests (`test_landmarks.py`): RTH height ≤ 32 m, radius ≤ 60 m; One Bloor 257 ± 3 m; screens tint 17 and within 120 m of the square.

### Task 5: Review fixes, bake, look, push
- Fix Critical/Important findings from the previous branch review, each with a failing test first.
- Re-bake, screenshots of the four landmarks, a followed streetcar's legend, a timetable GO train; push.
