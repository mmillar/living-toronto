# Parked Aircraft Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aircraft that park at the city's airport and turn their transponders off stay on the map, from their last ADS-B report, until they report again.

**Architecture:** A pure `Parked` tracker beside the aircraft adapter watches each poll's live aircraft, parks the ones that drop out after stopping on the ground at the airport, and clears them by the design's rules. The adapter publishes them in their own entity scope. On boot the tracker is seeded from the server's saved frames, which gain the aircraft type and on-the-ground flag. The browser draws a parked plane standing still, hides it while the live plane of the same id is still drawn, and leaves it out of follow-a-random-one and the moving count.

**Tech Stack:** TypeScript, Node (tsx), better-sqlite3, Three.js, vitest.

**Spec:** `docs/superpowers/specs/2026-12-23-parked-aircraft-design.md`

## Global Constraints

- Parked: last report within **4,000 m** of `CITY.airport`, on the ground (`props.onGround === true`), speed under **1.5 m/s** (3 knots).
- Cleared by the first of: the same live id reporting again; a live aircraft reporting within **25 m**; **36 h** since its last report.
- Warm start reads the last **48 h** of frames (`FRAME_HOURS` default).
- Parked entity: `kind: 'aircraft'`, `basis: 'estimated'`, id `parked:` + the live id (e.g. `parked:aircraft:c01e11`), `props.parked: true`, `props.live` = the live id, `props.since` = its last report time (ms).
- A plane withheld by `_privacy.ts` never appears in the live list, so it is never parked; nothing reads the feed's raw list for parking.
- User-visible text follows the writing adapter: no em or en dashes, plain literal wording.
- Tests: `CITY=toronto npx vitest run`; typecheck: `npm run typecheck`.

## Review Focus

- **Private aircraft after a restart:** `privateId` is salted per process, so a private plane parked from saved frames has an id its live self will not match. The 25 m rule must clear it when it moves off. (Task 1 test: "clears a parked plane when another reports within 25 m".)
- **Flicker at a gate:** a plane whose transponder blinks in and out must not leave a parked copy behind each time; it is cleared on each return and re-parked on each drop, never doubled. (Task 1 test: "parks, clears and parks again without a second copy".)
- **The 30 s flight delay:** the browser draws a live aircraft 30 s behind and keeps drawing it after it is dropped (`dying`), so the parked plane must stay hidden until that track is gone. (Task 4 test on `parkedHidden`.)
- **Restart while parked:** parked entities are not written to frames, so a warm start rebuilds them only from live rows; a plane parked more than 48 h ago is lost, inside the 36 h limit anyway.
- **Playback:** frames skip parked entities, so time playback shows no parked planes (accepted; not in scope).

---

### Task 1: The parked tracker

**Files:**
- Create: `server/src/adapters/air/_parked.ts`
- Test: `tests/parked.test.ts`

**Interfaces:**
- Produces:
  - `interface ParkedRow { t: number; id: string; lat: number; lon: number; alt: number; heading: number; speed: number; label: string; type?: string; ground: boolean }`
  - `class Parked { constructor(airport: { lat: number; lon: number }, o?: { radiusM?: number; stillMps?: number; clearM?: number; maxAgeMs?: number }); update(live: Entity[], now: number): Entity[]; seed(rows: ParkedRow[], now: number): void }`
  - `update` returns every currently parked entity (the full set, for `setEntities`).

- [ ] **Step 1: Write the failing tests** in `tests/parked.test.ts`, with a helper `ac(id, { lat, lon, speed, onGround, alt, type, t })` building a live aircraft `Entity` (`kind: 'aircraft'`, `props: { onGround, type, typeName: 'Boeing 737-800', callsign }`). Airport `{ lat: 43.6777, lon: -79.6248 }`.
  - `parks a plane that drops out after stopping on the ground at the airport`: update([still plane at the airport], t0); update([], t0 + 5e3) → one entity, `id === 'parked:' + liveId`, `basis === 'estimated'`, `props.parked === true`, `props.live === liveId`, `props.since === t0`, same lat, lon, heading, label and `props.type`.
  - `does not park a plane that drops out in the air, while taxiing, or away from the airport`: three cases (onGround false at 900 m; onGround with speed 8; onGround still 6 km away) → `update([], …)` returns `[]`.
  - `clears a parked plane when the same plane reports again`: after parking, `update([same id moving], t)` → `[]`.
  - `clears a parked plane when another reports within 25 m, not at 40 m`: a different id 20 m away → cleared; a different id 40 m away → still parked.
  - `clears a parked plane 36 hours after its last report`: `update([], since + 36 * 3600e3 + 1)` → `[]`; one ms before → still there.
  - `parks, clears and parks again without a second copy`: drop, return, drop → exactly one parked entity.
  - `seeds from saved rows`: rows for plane A (last row still on the ground at the airport, 2 h ago), plane B (last row in the air), plane C (still on the ground 40 h ago) → after `seed(rows, now)`, `update([], now)` returns only A, with `props.since` = A's last row `t`.

- [ ] **Step 2: Run them to verify they fail**
  Run: `CITY=toronto npx vitest run tests/parked.test.ts`
  Expected: FAIL, cannot find module `_parked.ts`.

- [ ] **Step 3: Implement `Parked`** in `_parked.ts`. Keep a map of each live id's last entity from the previous `update`; an id in it but missing from `live` whose last entity qualifies becomes parked. Use `distM` from `core/adapter.ts` for distances. `seed` keeps each id's last row (rows arrive oldest first) and parks those that qualify and are younger than `maxAgeMs`; `props.type` comes from the row's `type`, `props.onGround` true.

- [ ] **Step 4: Run them to verify they pass**
  Run: `CITY=toronto npx vitest run tests/parked.test.ts`
  Expected: PASS (7 tests).

- [ ] **Step 5: Commit**
  `git add server/src/adapters/air/_parked.ts tests/parked.test.ts && git commit -m "Parked aircraft: the rules for parking and clearing"`

### Task 2: Frames carry type and on-ground, skip parked, and stream

**Files:**
- Modify: `server/src/core/db.ts` (`FrameRow`, `writeFrame`, new `eachFrame`)
- Test: `tests/core.test.ts` (beside "records frames of moving things and prunes them")

**Interfaces:**
- Produces: `FrameRow` gains index 9 `type: string` ('' when unknown) and index 10 `ground: 0 | 1`; `Db.eachFrame(fromMs: number, toMs: number, fn: (t: number, rows: FrameRow[]) => void): void`, oldest first, one frame decoded at a time.

- [ ] **Step 1: Write the failing test** `it('frames carry the aircraft type and on-the-ground flag, skip parked planes, and stream oldest first', …)`: a store with a live aircraft (`props: { type: 'B738', onGround: true }`) and a parked one (`props.parked: true`); `writeFrame` twice at t and t + 15e3; `eachFrame(t - 1, t + 20e3, fn)` calls fn twice in time order; each frame has exactly one row, with `row[9] === 'B738'` and `row[10] === 1`.
- [ ] **Step 2: Run it to verify it fails**
  Run: `CITY=toronto npx vitest run tests/core.test.ts`
  Expected: FAIL (`eachFrame` is not a function).
- [ ] **Step 3: Implement**: extend `FrameRow`, append the two fields in `writeFrame`, skip `e.props.parked`; `eachFrame` uses `prepare(...).iterate()` over `frames where t between ? and ? order by t`.
- [ ] **Step 4: Run all tests** (`CITY=toronto npx vitest run`) and `npm run typecheck`
  Expected: all PASS; the playback client reads rows by index 0 to 8, so the two new fields change nothing there.
- [ ] **Step 5: Commit** `git commit -m "Frames carry the aircraft type and on-the-ground flag, and stream"`

### Task 3: The adapter publishes parked planes, seeded on boot

**Files:**
- Modify: `server/src/core/adapter.ts` (`AdapterContext.frames`), `server/src/core/runtime.ts` (provide it), `server/src/adapters/air/aircraft.ts`

**Interfaces:**
- Consumes: `Parked` (Task 1), `Db.eachFrame` and `FrameRow` (Task 2).
- Produces: `AdapterContext.frames?(fromMs: number, toMs: number, fn: (t: number, rows: FrameRow[]) => void): void`, undefined when history is off.

- [ ] **Step 1: Add `frames` to `AdapterContext`** and provide it in `runtime.ts` from the runtime's `db` (as `cacheGet` does).
- [ ] **Step 2: In `aircraft.ts`**, when `AIRPORT` is set: one module-level `Parked(AIRPORT)`; on the first poll, seed it from `ctx.frames?.(now - 48 h, now, …)` (rows with `kind === 'aircraft'` mapped to `ParkedRow`, `ground: row[10] === 1`, `type: row[9] || undefined`); after `ctx.setEntities(out)`, call `ctx.setEntities(parked.update(out, Date.now()), 'parked')`.
- [ ] **Step 3: Run all tests and the typecheck**
  Expected: all PASS.
- [ ] **Step 4: Verify on the running server.** `CITY=toronto npm start`, wait for two aircraft polls, then read the stream for 10 s: `curl -sN --max-time 10 localhost:8787/api/stream | grep -o '"id":"parked:[^"]*"' | sort -u | head`
  Expected: one or more `parked:aircraft:…` ids if the local history or the feed has a plane parked at Pearson. If none, leave it running 15 minutes and check again; say which in the ledger.
- [ ] **Step 5: Commit** `git commit -m "Aircraft adapter publishes parked planes, seeded from saved frames"`

### Task 4: The browser draws parked planes standing still

**Files:**
- Modify: `web/src/live/fleet.ts`, `web/src/live/layers.ts`, `web/src/ui/app.ts`
- Test: `tests/layer-follow.test.ts`, `tests/flight.test.ts`

**Interfaces:**
- Produces: `canFollow(e: Entity): boolean` in `layers.ts` (false for `props.parked`); `parkedHidden(e: Entity, drawn: (id: string) => boolean): boolean` in `fleet.ts` (true while the live id in `props.live` is still drawn).

- [ ] **Step 1: Write the failing tests**
  - `layer-follow.test.ts`: `it('never follows a parked plane from a layer count')`: `canFollow` false for a parked aircraft, true for a live one.
  - `flight.test.ts`: `it('hides a parked plane while its live self is still drawn')`: `parkedHidden(parked, (id) => id === parked.props.live)` is true; with `() => false` it is false; for a live aircraft it is false.
- [ ] **Step 2: Run them to verify they fail**
  Run: `CITY=toronto npx vitest run tests/layer-follow.test.ts tests/flight.test.ts`
  Expected: FAIL (no such exports).
- [ ] **Step 3: Implement**
  - `fleet.ts` `set()`: a parked entity gets a track placed at its position on the ground (`y = -2`), heading from `e.heading`, speed 0, and never goes through `fly()` or the flight delay. In the draw loop, skip a track when `parkedHidden(t.e, (id) => this.tracks.has(id) || this.dying.has(id))`.
  - `app.ts`: `followable()` also requires `canFollow(e)`; the status bar's moving count leaves out parked tracks; the aircraft panel shows a row "Parked, transponder off since" with the time of `props.since` (the panel's own time format), and the provenance line shows *estimated*.
- [ ] **Step 4: Run all tests and the typecheck.** Expected: all PASS.
- [ ] **Step 5: Look at it.** Run the local server, open Pearson at the terminals (`lb.e.rig.snap({ x: -19200, z: -2300, dist: 900, az: 0, tilt: 30 })`) with `tools/dev/look.mjs`, and click a parked plane.
  Expected: planes standing at the gates; the panel says parked and estimated. Save the screenshot under `shots/`.
- [ ] **Step 6: Commit** `git commit -m "Parked planes drawn standing still, never followed at random"`

### Task 5: Ship it

- [ ] **Step 1:** Add a line to `CHANGELOG.md` under Pearson: parked aircraft, from their last ADS-B report.
- [ ] **Step 2:** Commit, push to `toronto`, deploy with `CITY=toronto sh deploy/push.sh root@167.99.178.171 tunnel`.
- [ ] **Step 3:** Check the live stream for `parked:` ids (as in Task 3, Step 4, against `https://living-toronto.verto.ca/api/stream`).
  Expected: parked planes within a minute of the deploy, seeded from the server's saved frames.
