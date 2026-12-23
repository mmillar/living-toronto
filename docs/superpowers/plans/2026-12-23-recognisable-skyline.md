# Recognisable Skyline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The GTA's 100 most recognisable buildings drawn with their signature shapes and photo-matched colours, shipped in four batches.

**Architecture:** A palette of named "looks" in `bake.json` gets tint ids from 32 up; the bake writes it to `meta.json` and the building shader reads it from a small data texture. A catalogue (`skyline.json`) lists the 100 buildings with a point, a verdict and a look; the bake gives the building whose footprint holds that point its look. New shape builders in `solids.py` and hand-built models in `skyline.py` cover the buildings whose shape is wrong. A partial rebake tool rebuilds only the 4 km blocks that hold a batch.

**Tech Stack:** Python 3 bake (numpy, shapely), three.js / GLSL ES 3.0, vitest, playwright screenshots.

**Spec:** `docs/superpowers/specs/2026-12-23-recognisable-skyline-design.md`

## Global Constraints

- Colours are validated against photos of each building looked up on the web. Photos are reference only: `refs`
  hold their links; copies are downloaded to the session scratchpad to view and sample, never into the repo or a
  release.
- No third-party 3D models; every model is our own geometry.
- Vertex attributes stay 4 bytes (style, random, height, tint); tints 0 to 17 keep their current behaviour.
- Look tint ids are 32 + position in the `looks` list; the list is append-only (an id never changes once shipped).
- Height byte reaches 420 m; a taller model is split into pieces.
- Frame rate comes first. Every model has three levels of detail: full (near tiles, at most 5,000 triangles, typically
  1,000 to 2,500), mid (the mid tiles, at most 1,500) and far (the 4 km far tiles, at most 200, by default the model's
  outline extruded to its height). The far version is the one seen across the whole city, so it is the cheapest.
- Triangle budget for all 100: at most 10% more triangles than today at each of the three perf poses (Task 8). A model
  replaces the generic building it stands on, so its net cost is its triangles minus the ones it removes; the perf
  tool reports the difference.
- Frame-time gate per batch: median frame time at each perf pose, on the high and the low quality tier, no more than
  5% above the baseline taken before batch 1. A batch over the gate is simplified before it deploys, never shipped
  over it.
- The look shader branch runs only for pixels with tint 32 or more and costs 4 texel fetches there; no new texture
  sampling for other buildings.
- Out of scope, planned as the next stage: correcting the general shape of other large buildings at low polygon cost.
  The shape builders and level-of-detail rules here are written to be reused by it.
- Rebakes: forked workers, `Pool(2)`, `nice -n 10`, `OMP_NUM_THREADS=1`, `OBJC_DISABLE_INITIALIZE_FORK_SAFETY=YES`, inputs from `.geo/toronto` as they are (dated 19 December).
- Each batch deploys as soon as it is done; its contact sheet goes to the user afterwards.
- User-facing text (commit messages, sheet captions): plain literal wording, no em or en dashes.

## Rulings against the spec

- Ruling: buildings match the catalogue by point-in-footprint, not OSM id. The extract keeps no OSM ids and re-running it would refresh the inputs, which the spec rules out for partial rebakes. A catalogue point inside a footprint (or within 15 m of it) picks the building; `parts` entries pick a part the same way. Cost if wrong: a point placed on the wrong building, caught on the contact sheet.
- Ruling: a partial rebake rebuilds whole 4 by 4 km blocks of building tiles, because each far tile (`l/`) is built from the tall pieces of all 16 building tiles in its block.

## Review Focus

1. A look id shifting after a new look is inserted mid-list: every shipped building with a later look changes colour. Pinned by the append-only test in Task 1.
2. `meta.json` from an old release has no `looks`: the client must draw exactly as today. Pinned in Task 2.
3. A catalogue point that falls in no footprint (moved building, typo): the bake must fail loudly, not ship a building without its look. Pinned in Task 3.
4. The partial rebake dropping tiles from the manifest outside its blocks (today's bake rewrites meta.json from scratch). Pinned in Task 6.
5. A twisted or stacked model with open seams (holes visible at the top or between tiers). Pinned by the closed-mesh tests in Task 4.

---

### Task 1: Looks palette in the bake

**Files:**
- Create: `tools/bake/looks.py`
- Create: `tools/bake/test_looks.py`
- Modify: `tools/bake/bake.py` (load looks after `BAKE`; add `looks=` to the `meta.json` dump at line 762)

**Interfaces:**
- Produces: `load_looks(cfg: dict) -> dict[str, int]` (name to tint id); `palette(cfg: dict) -> list[dict]` (one entry per look, in id order, as written to meta.json: `{"id", "wall", "roof", "spandrel", "grid": [fh, ww, wf, wfh], "finish"}` with colours as `[r, g, b]` floats 0 to 1); `LookError(ValueError)`.

A look in `bake.json`: `{"name": "scotia-red", "wall": "#8a2c24", "finish": "matte", "grid": [3.9, 1.6, 0.5, 0.6], "spandrel": "#5a1d18", "roof": "#3a3a3a"}`. `finish` is one of `matte`, `glass`, `metal`, `gold`; `grid` is floor height, window width (m), window fraction across, window fraction up. Defaults: `roof` = wall darkened by 0.7, `spandrel` = none (encoded as wall), `grid` = `[3.6, 1.6, 0.6, 0.6]`.

- [ ] **Step 1: Write the failing tests** in `tools/bake/test_looks.py`, in the style of `test_solids.py` (functions run by the file's own `__main__` loop):

```python
def test_ids_from_32_in_list_order():
    cfg = {'looks': [{'name': 'a', 'wall': '#ff0000'}, {'name': 'b', 'wall': '#00ff00'}]}
    assert L.load_looks(cfg) == {'a': 32, 'b': 33}

def test_appending_keeps_ids():
    one = {'looks': [{'name': 'a', 'wall': '#ff0000'}]}
    two = {'looks': one['looks'] + [{'name': 'b', 'wall': '#00ff00'}]}
    assert L.load_looks(two)['a'] == L.load_looks(one)['a']

def test_palette_entry():
    p = L.palette({'looks': [{'name': 'a', 'wall': '#ff8000', 'finish': 'gold', 'grid': [4, 2, .5, .7]}]})[0]
    assert p['id'] == 32 and p['finish'] == 'gold' and p['grid'] == [4, 2, .5, .7]
    assert [round(c, 3) for c in p['wall']] == [1.0, 0.502, 0.0]
    assert [round(c, 3) for c in p['roof']] == [0.7, 0.351, 0.0]

def test_bad_entries_fail_with_the_name():
    for bad in ({'name': 'x', 'wall': 'red-ish'}, {'name': 'x', 'wall': '#fff', 'finish': 'shiny'}, {'wall': '#fff'}):
        try: L.load_looks({'looks': [bad]}); assert False
        except L.LookError as e: assert 'x' in str(e) or 'name' in str(e)
    try: L.load_looks({'looks': [{'name': 'x', 'wall': '#fff'}] * 2}); assert False
    except L.LookError as e: assert 'twice' in str(e)

def test_at_most_224_looks():
    try: L.load_looks({'looks': [{'name': f'l{i}', 'wall': '#fff'} for i in range(225)]}); assert False
    except L.LookError: pass

def test_no_looks_is_empty():
    assert L.load_looks({}) == {} and L.palette({}) == []
```

- [ ] **Step 2: Run to verify it fails.** Run: `.geo/venv-world/bin/python tools/bake/test_looks.py` Expected: `ModuleNotFoundError: No module named 'looks'`.
- [ ] **Step 3: Implement `tools/bake/looks.py`.** Hex accepts `#rgb` and `#rrggbb` (reuse `solids._rgb` if it accepts both, else parse here).
- [ ] **Step 4: Run to verify it passes.** Same command. Expected: every line `ok`, exit 0.
- [ ] **Step 5: Wire into `bake.py`:** `LOOKS = load_looks(BAKE)` beside `LANDMARKS`; add `looks=palette(BAKE)` to the `meta.json` dump. Run: `.geo/venv-world/bin/python -m py_compile tools/bake/bake.py`. Expected: no output.
- [ ] **Step 6: Commit** `tools/bake/looks.py tools/bake/test_looks.py tools/bake/bake.py`: "Bake: a palette of named looks, tint ids from 32".

### Task 2: The shader reads looks

**Files:**
- Create: `web/src/engine/looks.ts`
- Create: `tests/looks.test.ts`
- Modify: `web/src/engine/buildings.ts` (uniform `uLooks`; a branch for `tint>=32` after the existing tint overrides at lines 30 to 40 and 74 to 84)
- Modify: `web/src/engine/tiles.ts:14` (`CityMeta.looks?: Look[]`) and `:52` (after the meta fetch, `setLooks(this.meta.looks ?? [])`)

**Interfaces:**
- Consumes: the palette entry shape from Task 1.
- Produces: `type Look = { id: number; wall: number[]; roof: number[]; spandrel: number[]; grid: number[]; finish: 'matte' | 'glass' | 'metal' | 'gold' }`; `packLooks(looks: Look[]): Float32Array` (224 rows × 4 texels × RGBA); `LOOKS: { value: THREE.DataTexture }` (shared uniform, starts as an empty 4×224 texture); `setLooks(looks: Look[]): void`.

Texel layout per row `id - 32`: `[wall.rgb, finish code]`, `[roof.rgb, 1]`, `[spandrel.rgb, 1]`, `[fh, ww, wf, wfh]`. Finish codes: matte 0, glass 1, metal 2, gold 3. In the shader, `tint>=32` reads the row with `texelFetch(uLooks, ivec2(k, tint-32), 0)`, sets `wall`, `roof`, `fh, ww, wf, wfh`; glass sets `glass=1.` and `spec` as tint 13 does; metal as tint 12's `spec=.65; emit*=.12` but keeping `alb` from the look; gold as tint 10's `alb*=vec3(1.06,.96,.74); spec=max(spec,.55)`. The spandrel colour replaces the wall colour in the band between window rows (where the existing window mask is 0 within a floor). Night window lighting stays driven by the style byte.

- [ ] **Step 1: Write the failing tests** in `tests/looks.test.ts`:

```ts
it('packs a look into its row: wall and finish, roof, spandrel, grid', () => {
  const a = packLooks([{ id: 33, wall: [1, .5, 0], roof: [.7, .35, 0], spandrel: [.2, .2, .2], grid: [4, 2, .5, .7], finish: 'gold' }]);
  const r = 1 * 16; // row 1 (id 33), 4 texels of 4 floats
  expect([...a.slice(r, r + 16)]).toEqual([1, .5, 0, 3, .7, .35, 0, 1, .2, .2, .2, 1, 4, 2, .5, .7].map(Math.fround));
  expect(a.length).toBe(224 * 16);
});
it('an old city with no looks leaves the texture empty', () => { setLooks([]); expect([...(LOOKS.value.image.data as Float32Array)].every((v) => v === 0)).toBe(true); });
it('ignores a look outside 32 to 255', () => { expect([...packLooks([{ id: 300, wall: [1, 1, 1], roof: [1, 1, 1], spandrel: [1, 1, 1], grid: [1, 1, 1, 1], finish: 'matte' }])].every((v) => v === 0)).toBe(true); });
```

- [ ] **Step 2: Run to verify it fails.** Run: `npx vitest run tests/looks.test.ts` Expected: FAIL, cannot resolve `../web/src/engine/looks.ts`.
- [ ] **Step 3: Implement `looks.ts`** (`THREE.DataTexture(data, 4, 224, THREE.RGBAFormat, THREE.FloatType)`, `needsUpdate = true` in `setLooks`), then the uniform and the shader branch in `buildings.ts`, and the meta hook in `tiles.ts`.
- [ ] **Step 4: Run to verify it passes.** `npx vitest run tests/looks.test.ts` → PASS; `npx vitest run` → all pass; `npx tsc --noEmit` → no output.
- [ ] **Step 5: Check the shader compiles in a browser.** Start `npm run dev`, run `node tools/dev/look.mjs looks-smoke`; Expected: a screenshot with buildings and no `error` lines in the output.
- [ ] **Step 6: Commit** `web/src/engine/looks.ts web/src/engine/buildings.ts web/src/engine/tiles.ts tests/looks.test.ts`: "Buildings: draw looks from the city palette".

### Task 3: The catalogue and matching buildings to it

**Files:**
- Create: `cities/toronto/bake/skyline.json` (starts as `[]`; Task 7 fills it)
- Create: `tools/bake/catalogue.py`
- Create: `tools/bake/test_catalogue.py`
- Modify: `tools/bake/bake.py` (load the catalogue; in `building_tile`, after `lm = landmark(nm)` at line 609, a catalogue match overrides `lm`; per part, a `parts` match overrides `part_material`)

**Interfaces:**
- Consumes: `load_looks` from Task 1.
- Produces: `load_catalogue(path: str, looks: dict[str, int], models: set[str]) -> list[Entry]` where `Entry = dict(name, x, n, verdict, look_id, parts=[(x, n, look_id)])` in local metres (the caller passes `fwd`); `class Matcher(entries)` with `building(geom) -> Entry | None` (an entry whose point lies in `geom` buffered 15 m; the nearest point wins when several) and `part(entry, geom) -> int | None`; `Matcher.unused() -> list[str]` (entries no building claimed in the tiles baked).

Entry style: `sty` for a look is `glass` when the finish is `glass`, else `modern`; tint is the look id.

- [ ] **Step 1: Write the failing tests:**
  - `test_load_checks_every_entry`: an entry with an unknown look, a `reshape` verdict without a model of that name, a missing verdict, or a verdict outside `ok|look|reshape` raises `CatalogueError` naming the entry.
  - `test_point_in_footprint_picks_the_building`: two 20 m squares 30 m apart; the point inside the second picks the second; a point 10 m outside the first still picks it; a point 40 m from both picks none.
  - `test_part_override`: an entry with `parts` at a point inside the podium square returns that look id for the podium and `None` for the tower square.
  - `test_unused_lists_unclaimed_entries`.
- [ ] **Step 2: Run to verify it fails.** `.geo/venv-world/bin/python tools/bake/test_catalogue.py` Expected: `ModuleNotFoundError`.
- [ ] **Step 3: Implement `catalogue.py`** with a shapely STRtree over the entry points.
- [ ] **Step 4: Run to verify it passes.** Expected: every line `ok`.
- [ ] **Step 5: Wire into `bake.py`.** After the full or partial bake, if `Matcher.unused()` lists any entry whose point lies in a baked tile, exit non-zero naming them (this is the loud failure from the Review Focus; workers return their claimed names with the tile result so the main process can check).
- [ ] **Step 6: Commit**: "Bake: a catalogue of named buildings, matched by their point".

### Task 4: Shape builders

**Files:**
- Modify: `tools/bake/solids.py` (add `twist`, `stack`, `taper`)
- Modify: `tools/bake/test_solids.py`

**Interfaces:**
- Produces, each returning `(vertices Nx3 [x, n, z], triangles Mx3)` like `extrude`:
  - `twist(plan: Polygon, z0: float, z1: float, turn: float, floors: int) -> (v, t)`: `floors` slabs, slab k rotated by `turn * k / floors` degrees about the plan's centroid; side walls between slab outlines, caps at bottom and top.
  - `stack(tiers: list[tuple[Polygon, float, float]]) -> (v, t)`: one closed prism per tier (`extrude` each), tiers listed bottom up.
  - `taper(plan0: Polygon, plan1: Polygon, z0: float, z1: float) -> (v, t)`: `loft` between the two outlines resampled to the same vertex count.

- [ ] **Step 1: Write the failing tests:**
  - `test_twist_closed_height_and_turn`: a 30×20 rectangle, `twist(.., 0, 180, 200, 50)`: every edge shared by exactly two triangles (closed); z range is 0 to 180; the top cap's corners are the base corners rotated 200° about the centroid (within 0.01 m).
  - `test_stack_tiers`: three tiers; z range matches; each tier's footprint contains its vertices (use `inside`).
  - `test_taper_closed`: square to smaller square, closed, z range right.
  - `test_triangle_budget`: `twist` with 60 floors on a 12-sided plan stays under 5,000 triangles.
- [ ] **Step 2: Run to verify it fails.** `.geo/venv-world/bin/python tools/bake/test_solids.py` Expected: FAIL lines for the four new tests (`AttributeError`).
- [ ] **Step 3: Implement** the three functions.
- [ ] **Step 4: Run to verify it passes.** Expected: all `ok`.
- [ ] **Step 5: Level of detail.** Each builder takes `detail: float = 1.0` (1 full, 0.3 mid): `twist` scales its
  floor count (at least 6), `taper` its resampled vertex count; add `test_detail_cuts_triangles` (`twist` at 0.3 has
  at most 35% of the triangles at 1.0 and the same z range), run it failing first, then implement.
- [ ] **Step 6: Commit**: "Solids: twist, setback stack and taper builders, with level of detail".

### Task 5: Hand-built models file and named looks on model pieces

**Files:**
- Create: `cities/toronto/bake/skyline.py` (`MODELS = []` to start; same module header style as `landmarks.py`)
- Modify: `tools/bake/bake.py:463-472` (load `MODELS` from both `landmarks.py` and `skyline.py`; a piece's tint may be a look name, mapped through `LOOKS`)
- Test: `tools/bake/test_catalogue.py`

**Interfaces:**
- Consumes: `LOOKS` (Task 1), `load_catalogue(..., models=...)` (Task 3) gets the set of model names from both files.
- Produces: `piece_tint(tint: int | str, looks: dict[str, int]) -> int` in `catalogue.py` (raises `CatalogueError` for an unknown name).
- Produces: model dicts in `skyline.py` take `pieces(x, n, g, detail=1.0)`; the bake calls it with 1.0 for the
  building tile, 0.3 for the mid tile, and builds the far tile's version with `far_pieces(model, x, n, g)` in
  `catalogue.py`: the model's `far` function if it has one, else its `outline` extruded to its top, in the style and
  tint of its tallest piece (at most 200 triangles). `landmarks.py` models, which take no `detail`, keep using the same
  pieces at every level, as today.

- [ ] **Step 1: Failing test** `test_piece_tint`: `piece_tint(13, {}) == 13`, `piece_tint('gold-rbc', {'gold-rbc': 40}) == 40`, unknown name raises.
- [ ] **Step 2: Run, expect FAIL** (`AttributeError: piece_tint`).
- [ ] **Step 1b: Failing tests** `test_far_pieces_default_is_the_outline` (a model with an outline and two pieces
  topping out at 120 m gives one piece with z range ground to 120 and at most 200 triangles) and
  `test_models_within_budget` (every model in `skyline.py` at detail 1.0, 0.3 and far stays within 5,000, 1,500 and
  200 triangles; it passes trivially while `MODELS` is empty and guards every model added in the batches).
- [ ] **Step 3: Implement** and wire into the model loop at `bake.py:643-650`: `B` gets detail 1.0, `M` detail 0.3,
  `tall` gets `far_pieces`.
- [ ] **Step 4: Run** the catalogue tests and `python -m py_compile tools/bake/bake.py`. Expected: all `ok`, no output.
- [ ] **Step 5: Commit**: "Bake: hand-built skyline models, pieces may name a look".

### Task 6: Partial rebake tool

**Files:**
- Create: `tools/bake/rebake.py`
- Create: `tools/bake/test_rebake.py`

**Interfaces:**
- Consumes: `bake.run`, `bake.BMesh`, `bake.write`, `palette` (Task 1), the catalogue (Task 3).
- Produces: CLI `rebake.py <geo dir> <out dir> <current city dir> <name>...` (catalogue names; their points decide the blocks); `blocks_for(points: list[tuple[float, float]]) -> set[tuple[int, int]]` (4 km block of each point, `floor(x / 4000)`); `merge_manifest(old: dict, blocks: set, built: dict) -> dict` (removes every `b`, `m`, `t` tile inside the blocks and every `l` tile of the blocks from `old`, then adds `built`'s; leaves `g`, `f` and everything outside untouched).

Behaviour: bakes all 16 `b` jobs of each block with `mp.get_context('fork').Pool(2)` (as the runway rebake did), builds each block's `l` tile from the returned tall pieces exactly as `bake.py`'s `__main__` does, then writes a `meta.json` that is the current city's with `tiles` merged and `looks` replaced by `palette(BAKE)`. Output then goes through the existing steps: `codec.py` on the out dir, copy into `web/public/city`, `codec.py web/public/city` to bump `v`. Fails if the catalogue check from Task 3 fails.

- [ ] **Step 1: Failing tests:** `test_blocks_for` (points at (100, 100) and (-100, 4100) → `{(0, 0), (-1, 1)}`); `test_merge_keeps_outside_and_replaces_inside` (old with `b` tiles in and out of block (0, 0), an `l` tile for (0, 0) and one for (1, 0), `g` tiles; built with a subset: result has the outside ones untouched, the inside ones exactly `built`'s, `g` unchanged).
- [ ] **Step 2: Run, expect FAIL** (`ModuleNotFoundError: rebake`). The tests import only the two pure functions, so the module must not import `bake` at import time (import it inside `main`).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, expect all `ok`.**
- [ ] **Step 5: Dry run on one downtown block** with an empty catalogue entry list replaced by `--block 0,0`: `OMP_NUM_THREADS=1 OBJC_DISABLE_INITIALIZE_FORK_SAFETY=YES nice -n 10 .geo/venv-world/bin/python tools/bake/rebake.py .geo/toronto <scratch>/rb web/public/city --block 0,0` Expected: 16 building jobs, 1 far tile, a `meta.json` whose tile counts equal the current city's within that block's changes; the machine stays responsive. Add the `--block` option for this.
- [ ] **Step 6: Commit**: "Bake: rebake the building blocks that hold named buildings".

### Task 7: The list of 100

**Files:**
- Modify: `cities/toronto/bake/skyline.json`

No code. Research the candidates (tallest lists for Toronto, Mississauga, Vaughan, North York; well-known landmarks of any height) with 3 to 4 parallel research agents, each given a slice (e.g., downtown core, rest of old Toronto, Mississauga and west, north and east). Each returns per building: name, lat/lon of a point inside the main tower's footprint, a one-line reason it is recognisable, and reference links: 3 to 5 direct image links to photos that show the building clearly (at least two in daylight
from different sides, one at night where available, recent enough to show its current cladding) and a source for
height and shape.

- [ ] **Step 1:** Dispatch the agents; merge and rank to 100 by distinctiveness and how often the building is photographed.
- [ ] **Step 2:** Write the 100 into `skyline.json` with `verdict` left as `"tbd"` (the loader accepts `tbd` only when `SKYLINE_DRAFT=1` is set; add that to Task 3's loader in this step with a test), grouped into four batches by a `"batch": 1..4` field (downtown core first).
- [ ] **Step 3:** Send the user the list (name, batch, one-line reason) and wait for their review. **This is a stop: no modelling starts until the user has reviewed the list.**
- [ ] **Step 4:** Apply their changes and commit: "Skyline: the 100 most recognisable buildings".

### Task 8: Contact sheet and frame time tool

**Files:**
- Create: `tools/dev/skyline.mjs`

**Interfaces:**
- Consumes: `tools/dev/browser.mjs` `launch`, the pose format of `tools/dev/look.mjs` (`[x, z, dist, az, tilt]`, `z` is minus north).
- Produces: `node tools/dev/skyline.mjs <batch> <before|after>` → `shots/skyline/<batch>/<slug>-<before|after>.png` per building (two poses: 900 m away at 20° tilt from the south-west, and 350 m away at 8° tilt from the south-east, both in daylight; plus one night pose) and `node tools/dev/skyline.mjs sheet <batch>` → `shots/skyline/<batch>/sheet.html`: per building, its web photos (linked from `refs`, not copied), then our render before and after, from a pose close to the photo's viewpoint, with the building name, in Poppins. The sheet is a local review page, never shipped; `node tools/dev/skyline.mjs perf` → at three poses (the skyline from the lake `[260, -400, 4300, 58, 24]`, downtown at street height looking north up Bay Street, and Mississauga City Centre from 2 km), on the `high` and `low` quality tiers with the frame-rate limit off (`perf` launch flags of `look.mjs`): median frame time over 10 s, triangles drawn and draw calls, printed and appended to `shots/skyline/perf.txt`; `perf --gate` exits non-zero when any pose and tier is over the frame-time gate or the triangle budget against the first (baseline) entry.

On macOS the launch uses `--use-angle=metal --enable-gpu --ignore-gpu-blocklist` (software rendering otherwise). No unit test: this is a dev tool; Step 2 is its check.

- [ ] **Step 1: Write the tool.**
- [ ] **Step 2: Run** `node tools/dev/skyline.mjs perf` with the dev server up. Expected: a frame time printed and written to `shots/skyline/perf.txt` (the baseline for every batch).
- [ ] **Step 3: Commit**: "Dev: skyline contact sheets and frame time".

### Task 9 to 12: Batches 1 to 4

Each batch repeats these steps for its 25 or so buildings. Batch 1 also sets the palette's general level (how saturated looks are next to the generic city); later batches match it.

- [ ] **Step 1: Before shots.** `node tools/dev/skyline.mjs <n> before`.
- [ ] **Step 2: Verdicts.** Compare each before shot with its refs. Set `verdict` and `why` per the spec's rule (a feature visible from about 1 km missing or wrong, or height off by more than 10%).
- [ ] **Step 3: Looks from the photos.** For each building, download its photo links to the scratchpad and view
  them. Pick the facade, spandrel and roof colours from the daylight photos (sample a crop of a sunlit and a shaded
  face with a short script and take the colour between them, since a photo's lighting is not the render's) and the
  finish (matte, glass, metal, gold) from how the facade reflects. Append the look to `bake.json` `looks` and set
  `look` (and `parts` where a podium or crown differs).
- [ ] **Step 4: Models.** For each `reshape`, write its function in `skyline.py` from the shape builders and `lathe`/`loft`/`extrude`, with published dimensions; add a test in `cities/toronto/tests/` (or the existing city test location) that its triangle count is at most 5,000 and its top is within 2% of the published height.
- [ ] **Step 5: Rebake.** `rebake.py ... <the batch's names>` per Task 6, then the codec and copy steps. Expected: no catalogue failures.
- [ ] **Step 6: After shots and frame time.** `skyline.mjs <n> after`, then `skyline.mjs perf --gate`. Expected: exit 0. If it fails, simplify the batch's heaviest models (lower `detail` at mid, fewer lathe segments, a plainer far version) and repeat Step 5. The batch does not deploy until the gate passes.
- [ ] **Step 7: Release and deploy.** Pack with macOS tar as before (`find city -type f | LC_ALL=C sort > list; COPYFILE_DISABLE=1 tar --no-xattrs --no-mac-metadata --uid 0 --gid 0 --numeric-owner -cf release/living-toronto-city-$V.tar -T list`), write `cities/toronto/tiles.env`, `CITY=toronto sh deploy/push.sh root@167.99.178.171 tunnel`, check `/api/health`, commit and push to GitHub: "Skyline batch <n>: <count> buildings".
- [ ] **Step 7b: Colour check.** Open the sheet and compare each after render with its photos. A look that is
  visibly off in hue or lightness, or wrong at night, is corrected and goes into a palette-only update before Step 8.
- [ ] **Step 8: Contact sheet to the user.** `skyline.mjs sheet <n>`; send the sheet. Their corrections go into the next batch, or into a palette-only update (edit `looks`, `codec.py web/public/city`, release) when only colours change.

Batch 4 also adds a CHANGELOG entry for the skyline.
