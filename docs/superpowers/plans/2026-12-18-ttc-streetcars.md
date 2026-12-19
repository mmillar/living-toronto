# TTC Streetcars on Their Own Rails: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** TTC streetcars drawn as Flexity Outlooks that replay their real reports ~90 s behind, always on the OSM rails, with overhead wire.

**Architecture:** The bake builds a tram track network from OSM (`city/tracks.json`) and traces streetcar routes over it (`shapes.json`).
A pure, Three-free client module (`web/src/live/rails.ts`) snaps reports to rails, routes between them along the network, and
replays each car at `now − delay` with easing. `fleet.ts` uses it for light rail in cities that opt in through `city.json`.

**Tech Stack:** Python 3.12 (numpy, shapely) bake; TypeScript, Three.js, Vitest client and server.

**Spec:** `docs/superpowers/specs/2026-12-18-ttc-streetcars-design.md`

## Global Constraints

- Replay, never prediction: every drawn position lies on the track path between two real reports, at a time between them.
- Delay: `delayS` default 90.
- Only kind `lightrail` from a transit feed whose `city.json` entry has `"rails"`; Boston and Seattle behave exactly as before.
- Only OSM `railway=tram` ways go into the network (Lines 5 and 6 are `light_rail` in OSM and stay out).
- Engine changes generic and in their own commits; Toronto's choices only in `cities/toronto/`.
- No new runtime dependencies. `npm test` and `npm run typecheck` clean for `CITY=toronto` and `CITY=boston`.

## Review Focus

1. Page load and "go live" after playback: streetcars visible within seconds, not after 2 minutes (prefill from history, Task 5).
2. A car whose report falls off every rail (yard not in OSM, GPS spike): it must not be drawn off the rails or vanish forever.
3. Feed goes quiet (provider down): cars hold at their last report, then leave when the server drops them, after their replay ends.
4. Reports arriving out of order or duplicated (same `t`): ignored, buffer stays sorted.
5. Turnaround at a loop (car reverses direction through a loop between two reports): routing finds the loop, not a U-turn.

---

### Task 1: GTFS-RT status and stop as props

**Files:**
- Modify: `server/src/adapters/transit/gtfs-rt.ts`, `server/src/adapters/transit/_gtfs.ts`
- Test: `tests/gtfs-rt.test.ts`

**Interfaces:**
- Produces: `export function statusName(n?: number): 'arriving' | 'stopped' | 'moving' | undefined` in `_gtfs.ts`
  (GTFS-RT VehicleStopStatus 0 INCOMING_AT → arriving, 1 STOPPED_AT → stopped, 2 IN_TRANSIT_TO → moving).
  Entities gain `props.status` and `props.stop`.

- [ ] Test `statusName`: `[0,1,2,undefined,7].map(statusName)` equals `['arriving','stopped','moving',undefined,undefined]`.
- [ ] Run `npx vitest run tests/gtfs-rt.test.ts`: fails (not exported).
- [ ] Implement; set `status: statusName(v.status)`, `stop: v.stop` in the entity props in `gtfs-rt.ts`.
- [ ] Test passes; `CITY=toronto npm run probe -- '^transit-ttc' 3` shows `"status"` on samples.
- [ ] Commit: "Pass GTFS-realtime stop status through to vehicles".

### Task 2: Bake the tram track network and trace routes over it

**Files:**
- Create: `tools/bake/tracks.py`, `tools/bake/test_tracks.py`
- Modify: `tools/bake/world.sh` (run `tracks.py` after `shapes.py` when `bake.json` has `"tram_tracks": true`)

**Interfaces:**
- Consumes: `.geo/<city>/osm/layers.pkl` (`L['rail']` tuples `(geom, railway, bridge, tunnel, layer, name, service, usage)`,
  geometry in local (x east, n north) metres), `.geo/<city>/misc/gtfs_*.zip`, `OUT/shapes.json`.
- Produces `OUT/tracks.json`:
  `{ "v": 1, "nodes": [[x, z], …], "edges": [[a, b, oneway, tunnel, x0, z0, x1, z1, …]] }`
  where z = −n, coordinates rounded to 0.1 m, simplified with Douglas–Peucker 0.3 m, `oneway` 0 = both ways,
  1 = a→b only, −1 = b→a only, `tunnel` 0 or 1.
- Rewrites `shapes.json` `rail[route_id]` for tram routes: `lines` replaced with traced lines (same flat `x,z,y,u` format,
  points ≤ 5 m on curves), and a new parallel array `dirs: number[]` (GTFS direction_id per line). Routes for every shape with
  ≥ 5 % of the route's trips, deduplicated as `shapes.py` does.
- Functions (tested): `build_graph(lines) -> (nodes, edges)` noding all tram ways with `shapely.unary_union`;
  `match(graph, coords) -> list[edge_ref] | None` map-matching; `turn_ok(t_in, t_out) -> bool` (angle ≤ 40°).

Matching algorithm: densify the GTFS line every 10 m; candidate directed edges within 25 m of each point; Viterbi over
candidates with emission cost = distance and transition cost = network path length between candidates minus straight-line
distance, paths restricted to `turn_ok` transitions; stop on gaps > 60 m from track and keep the GTFS piece there, printing
`route, direction, x, z`. Edge direction: count traversals by traced routes per direction; an edge traversed only one way gets
that `oneway`, otherwise 0.

- [ ] `test_tracks.py`: a synthetic double track with a 90° curve to the right and a plain diamond crossing:
  `turn_ok` is False through the diamond and True along the curve; `match` of a noisy (±3 m) line along the right-hand rail
  returns only that rail's edges; a route traced around a loop returns the loop. Run with `.geo/venv-world/bin/python tools/bake/test_tracks.py`.
- [ ] Run it: fails (no module).
- [ ] Implement `tracks.py`; per route it prints share of traced length within 3 m of track and the largest gap from GTFS.
- [ ] Tests pass. Run on Toronto: `CITY=toronto .geo/venv-world/bin/python tools/bake/tracks.py .geo/toronto web/public/city`.
  Expected: every 5xx route ≥ 95 % on track; `tracks.json` under 2 MB.
- [ ] Commit (engine): "Bake a tram track network and trace streetcar routes over it". Commit (city): `"tram_tracks": true` in
  `cities/toronto/bake.json`.

### Task 3: Rails logic in the client (pure)

**Files:**
- Create: `web/src/live/path.ts` (move `Path` out of `fleet.ts` unchanged; `fleet.ts` re-exports it)
- Create: `web/src/live/rails.ts`
- Test: `tests/rails.test.ts`

**Interfaces:**
- Consumes: `Path` (`new Path(Float32Array of x,z,y,u)`, `.at(s, o)`, `.project(x, z)`, `.len`).
- Produces:
  - `class TrackNet { constructor(d: TracksFile); snap(x: number, z: number, hd?: number, prev?: Snap): Snap | null; route(a: Snap, b: Snap, maxLen: number): Path | null }`
  - `interface Snap { edge: number; s: number; fwd: boolean; d: number }` (`fwd`: travelling a→b).
  - `interface Fix { t: number; x: number; z: number; hd?: number; stopped: boolean }`
  - `class Replay { push(f: Fix): void; at(t: number, net: TrackNet): { path: Path; s: number; sgn: 1 | -1 } | null; last?: Fix; ended(t: number): boolean }`
  - `function ease(k: number, fromRest: boolean, toRest: boolean): number`

Rules: `snap` takes rails within 25 m; cost = distance + 30 if the travel direction is against `hd` by > 90° (when `hd` given)
+ 1000 if it violates `oneway`; ties favour edges connected to `prev.edge`. `route` is Dijkstra over directed edges with
`turn_ok` (40°) at nodes, returns the joined polyline from `a` to `b`, or null beyond `maxLen` (= 3 × straight distance +
300 m). `Replay` keeps fixes sorted, drops a fix with an already-seen `t`, keeps 12; `at(t)` picks the bracketing pair, caches
its routed path, and returns null before two fixes exist; past the last fix it holds there. If `route` is null it holds at the
earlier fix and jumps at the later one's time. `ease`: neither → k; fromRest → k²; toRest → 1−(1−k)²; both → smoothstep.

- [ ] Tests (synthetic network as in Task 2, built in TS): snapping 20 noisy points (±3 m) along the eastbound rail with
  heading 90 always returns the eastbound edge; `route` through a 90° curve returns length ≈ curve length (±2 %), and through a
  diamond returns null; `ease(0,…)=0`, `ease(1,…)=1` for all four cases, `ease(0.5,false,false)=0.5`; `Replay.at` at a fix's
  `t` is exactly at that fix; out-of-order and duplicate pushes keep order; before 2 fixes `at` is null.
- [ ] Run `npx vitest run tests/rails.test.ts`: fails.
- [ ] Implement.
- [ ] Tests pass; `npm run typecheck` clean.
- [ ] Commit (engine): "Rail network snapping, routing and delayed replay".

### Task 4: City setting and the Flexity model

**Files:**
- Modify: `shared/city.ts` (type, validation), `web/src/live/models.ts` (model), `cities/toronto/city.json`
- Test: `tests/city.test.ts` (validation case)

**Interfaces:**
- Produces: `transit[].rails?: { model?: string; wire?: boolean; delayS?: number }`; `check()` rejects `delayS` outside 10–300,
  `model` not in `MODELS` keys is rejected at runtime in `fleet.ts` with a console warning and the `trolley` fallback.
  `MODELS.flexity` = one module, `len` 6.04 m, width 2.54 m, height 3.8 m; module index 0 and 4 drawn as cabs.
  Add `MODELS.flexcab` for the end module (cab front, destination sign) so `consist()` can draw `flexcab, flexity×3, flexcab(reversed)`.
- Toronto: `"rails": { "model": "flexity", "wire": true, "delayS": 90 }` on the `ttc` entry.

- [ ] Test: `check` accepts the Toronto entry and rejects `delayS: 5`.
- [ ] Run: fails.
- [ ] Implement validation; build the two modules with the existing `B` builder: TTC red `#da251d` body, white lower band,
  black window band with glow glass, grey roof with pantograph on the middle module only, black cab front with lit sign.
- [ ] Tests pass. Commit (engine) "City setting for streetcar rails" and (engine) "Flexity Outlook model", (city) Toronto setting.

### Task 5: Wire replay into the fleet

**Files:**
- Modify: `web/src/live/fleet.ts`, `web/src/main.ts`

**Interfaces:**
- Consumes: Tasks 3 and 4.
- `Fleet.load()` also fetches `/city/tracks.json` (404 → feature off). `Fleet.set(e, dur)`: if `dur === undefined`,
  `this.playback === 1`, kind `lightrail`, and the entity's feed (`e.source` = `transit-<id>`) has `rails`, push a `Fix`
  into the track's `Replay` instead of the old slide (`stopped` = `props.status === 'stopped'`). `update()`: for such tracks
  get `at(srvNow − delay)`; set `t.path/t.s/t.sgn`; draw with `consist()`; if `at` is null, skip drawing.
  `Fleet.drop(id)` for a replay track defers removal until `Replay.ended(srvNow − delay)`.
  `consist()` for model `flexity`: five modules, step 6.04 m, always all five.
  `Fleet.prefill(): Promise<void>`: called from `main.ts` after `load()` and from `clock.goLive()`; fetches the 5-minute history blocks
  covering the last 180 s and pushes each lightrail row whose position changed as a `Fix` (t = frame time; basis historical).

- [ ] Manual verification (no WebGL in tests): `CITY=toronto npm run dev`, open http://localhost:5173, follow a 504 car
  through King and Spadina: stays on the rail, bends, never waits or lurches; streetcars visible within 5 s of load.
- [ ] `node tools/dev/shot.mjs` screenshots at King/Spadina; `npm test`, `npm run typecheck` clean for toronto and boston.
- [ ] Commit (engine): "Replay light rail on the track network, delayed, in cities that ask for it".

### Task 6: Overhead wire

**Files:**
- Create: `web/src/live/wire.ts`
- Modify: `web/src/main.ts` (construct when any feed has `rails.wire`)

**Interfaces:**
- `class Wire { constructor(en: Engine, net: TracksFile); update(): void }`: one `LineSegments` for contact wires at 5.5 m
  above ground (`en.city.height`) along every edge, and one `InstancedMesh` of poles (0.25 m, 7 m tall) every 35 m on alternate
  sides, shown only when `en.mpp < 0.6` (close range), built once.

- [ ] Manual verification at ride-along distance; frame time unchanged at city-wide view (`tools/dev/perf.mjs`).
- [ ] Commit (engine): "Overhead wire over tram track".

### Task 7: Validate end to end and host locally

- [ ] `CITY=toronto npm run bake` stages through tracks (or re-run `tracks.py` alone), `npm run build`, `npm start`.
- [ ] Soak 30 minutes with a script that samples every drawn streetcar's position from the page each second and checks the
  distance to the nearest rail is ≤ 1 m (`tools/dev/` playwright pattern).
- [ ] Push `toronto`; hand the local URL to the owner.
