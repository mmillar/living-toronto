# Toronto's landmarks in their real shapes

Living Toronto, 19 December 2026.

## Why

Living Toronto's skyline should be recognisable at a glance. Today every building is its footprint pushed straight up to one
height, with the same procedural windows. The CN Tower is a short windowed cylinder, the Rogers Centre a flat drum, the ROM a
slab without its Crystal, the bank towers identical grey boxes. The owner wants the CN Tower, Rogers Centre, ROM, AGO and the
main downtown towers in real detail.

## What exists

- The world bake (`tools/bake/bake.py`, `building_tile`) builds each building from its Overture footprint, takes the tallest
  intersecting OSM `height`, and extrudes it from ground to that height. Small houses get a pitched roof.
- **Heights are clipped to 120 m** (`h = float(np.clip(h, 2.6, 120))`), so First Canadian Place (292 m), Scotia Plaza (275 m)
  and the CN Tower (553 m) are all 120 m. Boston never met this: its heights come from LiDAR and its city model.
- `osm_extract.py` already keeps every `building:part` with all its tags (`L['part']`); the bake never reads them.
- `B.add(v, z0, style, r, tris, top, ox, on, tint)` takes any triangle mesh, so a hand-built model can go into the ordinary
  building tiles. Mid and far tiles (`emit_mid`) carry simplified forms for the skyline.
- Materials are a style (10 kinds) and a `tint`, a small integer the building shader treats as a special case (gilded dome,
  white steeple, white structure…), set per building name by `bake.json` → `"landmarks": [[regex, style, tint]]`.
- OSM in the core (Overpass, 19 Dec 2026): CN Tower 38 parts (pod 330–370 m, SkyPod 440–457 m, antenna to 553 m); ROM
  Crystal as skillion metal parts 33–39 m; AGO blue metal and glass parts; Rogers Centre a `roof:shape=dome` part at 86 m;
  493 parts in the Financial District with heights and colours (Royal Bank Plaza `#FFD700` glass). Weak: St. Regis (h 1),
  City Hall (h 8), Union Station (no height).

## Decision made with the owner

Approach 2: **OpenStreetMap building parts throughout the bake, plus hand-built CN Tower and Rogers Centre.** Rejected:
parts alone (the two biggest icons deserve more than OSM's simplified stacks), and imported Sketchfab models (only a CN Tower
exists, needs an account and an on-screen credit, and loses its look to the scene's shading anyway).

## Goals

- Towers at their real heights: the 120 m clip goes, for every city (cap at 700 m as a sanity bound).
- Where a building has OSM `building:part`s, it is drawn as its parts: each from `min_height` to `height`, with its
  `roof:shape` (flat, skillion, pyramidal, dome, gabled where the engine already can) instead of one extrusion of the
  footprint. Parts carry their own material: glass, metal, concrete, from `building:material` and `building:colour`.
- Materials enough for Toronto's icons: gold glass (Royal Bank Plaza), blue titanium (AGO), bright metal (ROM Crystal),
  and dark glass (TD Centre), as new tints the building shader draws, chosen from OSM colour/material, overridable in
  `bake.json` → `"landmarks"`.
- A hand-built **CN Tower**: the tapering Y-shaped concrete shaft with its three legs, the main pod with its observation
  decks and glass band, the SkyPod, the antenna to 553 m, and lights at night (the tower's coloured night lighting is a
  later idea, not this). Placed at the tower's OSM position, replacing its footprint and parts.
- A hand-built **Rogers Centre**: the circular stadium wall with its arches and the segmented retractable roof (shown
  closed), placed and sized to its footprint.
- The skyline holds from afar: mid and far tiles carry the parts and the two models in simplified form, so the CN Tower is
  there from across the lake.

## Non-goals

- Textures, photoreal models, Google or Google-Earth-derived data in any form.
- Animated roof or lights; interiors; every building in the city hand-modelled.
- The City's 3D massing data (possible later for buildings OSM tags badly).

## Anti-goals

- A landmark drawn twice (its footprint extrusion as well as its parts or model).
- Parts misplaced or floating (wrong `min_height`), or a tower poking through a model.
- Boston or Seattle looking different, other than taller towers where their data says so.

## Constraints

- Licences: OSM (ODbL, already credited). Hand models are our own work, from published dimensions.
- Engine changes generic and in their own commits (parts, height cap, tints); Toronto's choices in `cities/toronto/`
  (`bake.json` landmarks, and a `cities/toronto/bake/` module for the two models, picked up by the bake).
- Tile vertex format unchanged (style, r, H, tint per vertex); the city version changes, so tiles are re-baked.
- Bake time and tile size: parts and models add little; check the Toronto bake stays under 15 minutes and tiles grow < 10 %.

## The design

### Bake: building parts
- Index `L['part']` in local coordinates (STRtree). For each Overture building, collect the parts that lie inside it
  (part area mostly within the footprint). If there are any, emit the parts instead of the footprint extrusion.
- Each part: `min_height` (or `building:min_level` × 3.2) to `height` (or levels), roof shape mapped to existing generators
  (flat, gabled) or new ones (skillion, pyramidal, dome: a lathe of the footprint toward its centre).
- Material: `building:material` glass/metal/concrete and `building:colour` mapped to the nearest style and tint.
- Records (`rec`) and names keep pointing at the building, not each part.

### Bake: hand-built models
- `cities/<id>/bake/landmarks.py` (optional) exports `MODELS = [{ name, lat, lon, build() -> (vertices, tris, style, tint) }]`
  and replaces the building or buildings it covers. Toronto ships the CN Tower and Rogers Centre.
- Dimensions from published figures: CN Tower total 553.3 m, main pod about 335–360 m, SkyPod 447 m, shaft base about
  a Y of three legs each ~30 m; Rogers Centre diameter ~210 m, roof height 86 m.

### Shader: tints
- New tints for gold glass, blue titanium, bright metal, dark glass and the CN Tower's concrete with lit pod band.

## Testing
- Bake unit tests (Python, like `test_tracks.py`): a building with parts yields part meshes at the right heights and no
  footprint extrusion; roof shapes are watertight and within their part's bounds; the height cap is 700 m.
- Model tests: CN Tower top at 553 ± 2 m, its base within its footprint; Rogers Centre within its footprint, roof ≤ 90 m.
- Screenshots at the four views used to find the problem (CN/Rogers, ROM, AGO, Financial District), before and after, and
  from across the harbour.
- `npm test`, `npm run typecheck`, and a Toronto re-bake under 15 minutes.

## Addition (19 Dec, approved approach A): levels and airports

The owner wants elevation in structures, Pearson's departures and arrivals levels above all.

- **Roads at their tagged level.** Today every bridge is the same gentle arch, at most 3.8 m up (`profile()` in bake.py), so
  Pearson's departures roadway (OSM `layer=3`, "Terminal 1 Departures", 42 segments) lies at ground level, and so do the
  Gardiner and the 401/427 interchanges. A bridge's deck now stands at its `layer` × 6 m above the ground (layer 1 at 6 m,
  layer 3 at 18 m), and a bridge that meets a lower road at one end ramps down to it over its length (grade ≤ 6 %, longer
  ramps where the bridge is longer). For every city using `tools/bake`; decks keep their side skirts and piers.
- **Pearson Terminals 1 and 3 by hand** (OSM has 8 parts at T1, none at T3), in `cities/toronto/bake/landmarks.py` with the
  CN Tower and Rogers Centre: the terminal at its real levels with glass curtain walls and floor bands, the departures
  canopy over the upper curb, T1's curved roof, the piers at their heights and jet bridges reaching out at gate level
  (~4.5 m). Placed on the OSM footprints they replace.
- Tests: a layer-3 bridge's deck is 18 ± 0.5 m above ground mid-span and meets a ground road at the ramp end within 0.5 m;
  screenshots of T1 and T3 frontage, and of the 401/427.

## Decisions made in review (builder's calls, recorded for the owner)

1. **Heights above 255 m.** The per-vertex height byte (H) becomes exact to 200 m, then 4 m steps to 420 m
   (`H' = H ≤ 200 ? H : 200 + (H − 200) / 4`), decoded the same way in the shader. Boston's published tiles keep working;
   its two towers above 200 m lose their roof beacon. Pieces of a hand model each carry their own base, so the CN Tower is
   not bound by this.
2. **Seattle.** Building parts are opt-in per city: `bake.json` → `"parts": true` (Toronto only). The 120 m clip goes for every
   city using `tools/bake` (cap 700 m); Boston's own bake is untouched.
3. **Badly tagged parts.** A building is drawn from its parts only if every part has a height and the parts' top is at least
   80 % of the building's known height; otherwise it keeps its footprint extrusion. `bake.json` → `"heights": [[regex, height]]`
   overrides a building's height by name (St. Regis, City Hall, Union Station).
4. **Hand models** return a list of pieces, each `(vertices, tris, style, tint)` with its own base, so concrete shaft, glass
   band, pod and antenna are separate materials and the shader stays generic.

## Left to the builder
- The roof generators, the matching of parts to buildings, the tint numbers and their colours.
- The exact modelling of the two landmarks, within the dimensions above.
