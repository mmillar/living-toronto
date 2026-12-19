# Landmarks, Levels, Airports and GO Trains: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Toronto's skyline at real heights with buildings drawn from their OSM parts, hand-built CN Tower, Rogers Centre and
Pearson terminals, roads stacked at their tagged levels, and GO trains and UP Express as their own models.

**Architecture:** New pure-geometry Python module `tools/bake/solids.py` (tested) that `bake.py` calls for height encoding,
building parts, roofs and bridge levels; a city hook `cities/<id>/bake/landmarks.py` returning hand-built pieces that replace
the buildings under them; new building tints in the shader; generic transit settings for a feed key and per-route consists.

**Tech Stack:** Python 3.12 (numpy, shapely, mapbox_earcut as `earcut`), TypeScript, Three.js, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-19-toronto-landmarks-design.md`, `docs/superpowers/specs/2026-12-19-go-up-express-design.md`

## Global Constraints

- Height byte: exact to 200 m, then 4 m steps: `byte = h if h <= 200 else 200 + (h − 200) / 4`, max 255 (420 m). Height cap 700 m.
- Parts only where `bake.json` has `"parts": true`; a building uses its parts only if every part has a height and the parts'
  top ≥ 80 % of the building's height. `bake.json` → `"heights": [[regex, metres]]` overrides by name.
- Bridge deck at `layer × 6 m` above ground, ramping to a lower connected road at ≤ 6 % grade. All cities on `tools/bake`.
- No Google-derived data; no textures. Liveries are approximations.
- Engine changes generic, each in its own commit; Toronto's in `cities/toronto/`.
- `npm test`, `npm run typecheck` clean; Python tests via `.geo/venv-world/bin/python <test file>`.

## Review Focus

1. A building with parts that overlap its neighbours' footprints: each part drawn once, by the building that contains it.
2. A model's replacement area that also covers unrelated small buildings (Rogers Centre's neighbours): only buildings whose
   centroid lies inside the replaced footprint are removed.
3. A layer-tagged bridge with no lower neighbour at either end (an isolated ramp in the data): stays at its level, no cliff
   to ground in the middle of a road.
4. The far skyline (`l` tiles) and mid tiles (`m`): the CN Tower and tall parts appear there, not only up close.
5. Boston's published tiles under the new height decoding: buildings ≤ 200 m unchanged.

---

### Task 1: Height encoding and the 120 m cap

**Files:** Create `tools/bake/solids.py`, `tools/bake/test_solids.py`; modify `tools/bake/bake.py` (BMesh.add, `np.clip(h, 2.6, 120)`),
`web/src/engine/buildings.ts` (decode).

**Interfaces:** Produces `hbyte(h: float) -> int` in solids.py; shader `H` decoded as `Hb<=200 ? Hb : 200+(Hb-200)*4`.

- [ ] Test `hbyte`: `[0, 120, 200, 204, 292, 420, 900] → [0, 120, 200, 201, 223, 255, 255]`.
- [ ] Run: fails (no module). Implement; `BMesh.add` uses `hbyte(top - base)`; clip becomes `np.clip(h, 2.6, 700)`.
- [ ] Shader decodes; tests pass; typecheck clean. Commit (engine) "Heights beyond 120 m, and a height byte that reaches 420 m".

### Task 2: Building parts and roofs

**Files:** solids.py, test_solids.py; bake.py (`building_tile`, part index, `bake.json` parts/heights); `cities/toronto/bake.json`.

**Interfaces:** `part_solid(poly, base, top, roof: str) -> (V (k,3) [x, n, z], tris)` with roofs `flat|skillion|pyramidal|dome|gabled`;
`parts_usable(parts: list[(poly, base, top)], h: float|None) -> bool`; `part_material(tags) -> (style, tint)`.

- [ ] Tests: flat part spans exactly base..top; pyramidal apex at top over the centroid; dome top at `top`, eaves at
  `top − min(radius, height)·0.5`; skillion high edge at top, low edge ≥ base; every vertex inside the footprint (±0.01 m);
  `parts_usable` false when a part lacks height or parts top < 0.8 h; `part_material({'building:material':'glass','building:colour':'#FFD700'})`
  is gold-glass tint.
- [ ] Implement; bake.py: when `BAKE.get('parts')`, index `L['part']` (local coords), give each part to the Overture building
  containing its representative point, and emit parts instead of the footprint when usable. `heights` overrides apply first.
- [ ] Toronto bake.json: `"parts": true`, `"heights": [["St\\.? Regis", 277], ["^Toronto City Hall$", 99], ["Union Station", 27]]`.
- [ ] Tests pass. Commit (engine) "Draw buildings from their OSM parts where a city asks"; (city) Toronto settings.

### Task 3: Tints for Toronto's materials

**Files:** `web/src/engine/buildings.ts`; solids.py `TINT`.

**Interfaces:** `TINT = {'goldglass': 10, 'titanium': 11, 'metal': 12, 'darkglass': 13, 'concrete': 14, 'stadium': 15}`;
shader branches per tint (albedo, spec, glass windows, night emission).

- [ ] Python test: `TINT` values unique and not in the engine's existing `{1,2,3,5,6,9}`.
- [ ] Implement shader branches. Screenshot check in Task 8. Commit (engine) "Building tints for gold and dark glass, titanium, metal, concrete".

### Task 4: Roads at their tagged level

**Files:** solids.py, test_solids.py; bake.py `profile()` and the road loop (layer from `ROADS[i][5]`).

**Interfaces:** `level_profile(s: ndarray, ground: ndarray, level: float, z_start: float|None, z_end: float|None) -> ndarray`:
deck at `ground + level·6`, easing to `z_start`/`z_end` at the ends at ≤ 6 % grade; `None` end stays at level.

- [ ] Tests: layer 3 bridge of 600 m meeting ground at the start: mid-span 18 ± 0.5 m above ground, start within 0.5 m of
  ground, grade ≤ 6.1 %; both ends `None`: flat at 18 m; a 100 m bridge too short for its ramp reaches as high as 6 % allows.
- [ ] Implement; bake.py: for each bridge road, ends meet the highest-layer road touching that end (endpoint STRtree, 1 m);
  `z_end` = that road's deck height if lower, else None. Commit (engine) "Bridges at their tagged level, ramping to the roads they meet".

### Task 5: City landmark models hook

**Files:** bake.py; solids.py `replaces(models, centroid) -> bool`; test_solids.py.

**Interfaces:** `cities/<id>/bake/landmarks.py` optional, exports `MODELS: list[dict(name, lat, lon, footprint_radius_m, pieces(ground: float) -> list[(V, tris, style, tint)])]`.
Each piece's base is its own min z. Buildings whose centroid lies within `footprint_radius_m` of a model are skipped; pieces go to
`B`, simplified (same pieces) to `M` and to `tall` for far tiles.

- [ ] Test `replaces`. Implement hook. Commit (engine) "Hand-built landmark models from a city's bake folder".

### Task 6: CN Tower and Rogers Centre

**Files:** Create `cities/toronto/bake/landmarks.py`, `cities/toronto/bake/test_landmarks.py`.

- [ ] Tests: CN Tower top 553 ± 2 m above ground, pod between 330 and 370 m, base within 40 m of 43.6426 N 79.3871 W; Rogers
  Centre radius ≤ 110 m, top ≤ 90 m, centre within 30 m of 43.6414 N 79.3894 W; all pieces watertight enough (every edge used twice) .
- [ ] Implement: CN Tower — Y-shaped hexagonal shaft tapering from ~30 m legs to ~10 m, main pod (two discs + glass band, tint
  concrete/darkglass), SkyPod at 447 m, antenna to 553 m (metal); Rogers Centre — 210 m drum with arched wall, four-panel
  segmented roof (stadium tint).
- [ ] Commit (city) "Toronto: the CN Tower and Rogers Centre, built by hand".

### Task 7: Pearson Terminals 1 and 3

**Files:** `cities/toronto/bake/landmarks.py`, test_landmarks.py.

- [ ] Tests: T1 and T3 centres within 60 m of their OSM building centroids (read at test time from a constant list in the
  module), departures canopy at 18 ± 1 m, jet bridges at 4.5 ± 0.5 m, nothing taller than 50 m.
- [ ] Implement from the OSM footprints' outlines (kept as constants in the module, local frame from geo.fwd): terminal mass
  with three floor bands and glass walls, curved roof on T1, canopy over the departures curb, piers, jet bridges at gates.
- [ ] Commit (city) "Toronto: Pearson's terminals, with their levels".

### Task 8: GO trains and UP Express

**Files:** `shared/city.ts` (transit `key`, `consists`), `server/src/adapters/transit/gtfs-rt.ts`, `web/src/live/models.ts`,
`web/src/live/fleet.ts`, `cities/toronto/city.json`, `cities/toronto/bake.json`, `cities/toronto/registry/sources.json`, tests.

**Interfaces:** `transit[].key?: string` (secret name, appended as `key=`; feed `requires` it); `transit[].consists?: [string, string, number][]`
(route regex, model, cars); models `mp40` (21.5 m), `bilevel` (25.9 m, 4.8 m), `bilevelcab`, `updmu` (26 m, cab both ends via
`updmucab`); `consistOf(route, consists) -> {model, cars} | undefined`.

- [ ] Tests: URL gets `?key=` / `&key=`; feed dormant without the secret; `consistOf('UP', …)` → updmu 3, `consistOf('LW', …)` → gotrain 12;
  model lengths and heights.
- [ ] Implement; Toronto: GO GTFS in bake.json gtfs, transit entry `go` with `key: "METROLINX_KEY"`, consists, registry record,
  layer `commuter` renamed "GO trains & UP Express".
- [ ] Commits: (engine) key + consists + models; (city) Toronto GO.

### Task 9: Bake, look, push

- [ ] `CITY=toronto npm run bake` under 15 minutes; tiles grow < 10 %.
- [ ] Screenshots: CN/Rogers, ROM, AGO, Financial District, Pearson T1 frontage, 401/427, from across the harbour.
- [ ] `npm test`, typecheck; restart server; push.
