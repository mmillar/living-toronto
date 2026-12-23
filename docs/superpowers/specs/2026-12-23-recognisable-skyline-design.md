# Recognisable skyline: the GTA's 100 most recognisable buildings

## Intent

Someone looking for a building they know should find it and recognise it. A building is recognised by its signature
features (e.g., the Absolute towers' twist, L Tower's curve, Scotia Plaza's red granite and notched top, the gold of
Royal Bank Plaza), not by exact dimensions. Today almost every building is its OpenStreetMap footprint extruded to its
height, coloured from 17 hard-coded tints, so most signature features are lost.

## Goals

- Pick the 100 most recognisable buildings and structures in the GTA, within the baked city's extent.
- For each, decide whether its drawn shape differs substantially from the real one; where it does, build it by hand.
- Give each one a colour and finish matched to photos of it.

## Non-goals

- Exact floor counts, interiors, photo textures or facade detail below what is visible from about 300 m.
- Buildings outside the 100, and anything outside the baked extent.
- New animation or lighting effects beyond what the existing tints already do (e.g., the Sankofa screens).

## Anti-goals (a failure even if it works)

- Shipping a photo or a third-party 3D model in any form. Photos are reference only; models are our own work.
- Colours that stand out from the rest of the city (over-saturated, flat, unlit at night).
- A noticeable drop in frame rate downtown.

## Constraints

- The height byte reaches 420 m; taller models are split into pieces, as the CN Tower is.
- Vertex attributes stay 4 bytes (style, random, height, tint), so no tile format change.
- Tints 0 to 17 are taken; values 32 to 255 are free.
- Rebakes run as forked workers, `Pool(2)`, at nice 10 (the procedure that did not freeze the machine).

## Approaches considered

- **Shape**
  - *Chosen:* reusable shape builders in `tools/bake/solids.py` (twist, taper, setback stack, curved face, crown or
    spire) and one short entry per building. This extends how the CN Tower is already built.
  - *Rejected:* importing 3D models (e.g., Google 3D tiles, Sketchfab): licences forbid it and they would not match
    the city's look.
  - *Rejected:* fixing OpenStreetMap parts only: it fixes setbacks but cannot make a twist or a curve.
- **Colour**
  - *Chosen:* a city palette of "looks". Tint values from 32 up index a palette written to `meta.json`; the shader
    reads it. No change to tiles or vertex size.
  - *Rejected:* an RGB attribute per vertex: makes every tile in the city larger to serve about 100 buildings.
  - *Rejected:* more hard-coded tints: does not scale to 100.
- **Selection** (the user chose): the 100 most recognisable, not the 100 tallest.

## Design

### 1. The list

Candidates come from the tallest-building lists for Toronto, Mississauga and Vaughan, plus well-known landmarks of any
height (e.g., the ROM's crystal, the Flatiron, Old and New City Hall, the Royal York, Union Station, the AGO). Each
candidate is ranked by how often it is the subject of photos and how distinctive it is; the top 100 go into a
catalogue. **The user reviews the list before any modelling starts.**

Catalogue: `cities/toronto/bake/skyline.json`, one entry per building:

```json
{ "name": "Scotia Plaza", "lat": 43.6489, "lon": -79.3795, "batch": 1,
  "verdict": "reshape", "why": "notched chevron top",
  "look": "scotia-red", "refs": ["https://..."] }
```

- `verdict` is `ok` (the drawn shape reads as the building), `look` (colour only) or `reshape` (hand-built).
- A shape counts as substantially different when a feature visible from about 1 km is missing or wrong: a twist,
  curve, taper, crown, spire, notch, cantilever, a wrong setback stack, or a height off by more than 10%.
- `refs` are links to the photos and sources used. They are links only; no images are stored.

### 2. Shape builders

New functions in `tools/bake/solids.py`, each returning `(vertices, triangles)` like `lathe`, `loft` and `extrude`:

- `twist(plan, z0, z1, turn, floors)`: floor plates of `plan` rotated progressively by `turn` degrees in total.
- `stack(tiers)`: a setback stack, each tier a plan and a height range.
- `taper(plan0, plan1, z0, z1)`: one plan blended into another (a thin wrapper on `loft`).
- `crown(...)` and spire profiles use the existing `lathe` and `loft`.

Hand-built buildings go in a new `cities/toronto/bake/skyline.py`, which exports `MODELS` in the existing landmark
form (name, lat, lon, radius, outline, pieces) and is read by `bake.py` alongside `landmarks.py`. Each model has a
budget of 5,000 triangles, as a ceiling, not a target.

### 3. Looks

`cities/toronto/bake.json` gains `"looks"`: a name per look, each with:

- `wall`: the main facade colour (hex)
- `glass`: whether the facade is glazed (reflective, lit windows at night) or solid with punched windows
- `grid`: floor height and window width in metres, and the window fraction
- `spandrel`: the colour between window rows (optional)
- `roof`: the roof colour (optional)
- `finish`: `matte`, `glass`, `metal` or `gold`, which sets reflection and specular the way tints 10 to 13 do today
  (builder's call: finishes cover what the signature buildings need, e.g., Royal Bank Plaza's gold, Scotia Plaza's
  polished granite)
- night lighting keeps following the style byte (office, home, shop), so a look sets colour and finish, not use

The bake gives each look a tint id from 32 up and writes the palette to `meta.json` as `"looks"`. A building gets a
look either from its catalogue entry (the building whose footprint holds the entry's point; the bake keeps no OSM
ids, and re-extracting to get them would refresh the inputs) or, for hand-built pieces, by naming
the look in place of a tint. A catalogue look covers every part of the building, overriding the OSM material; an
entry may also give `"parts": [[lat, lon, "look-name"]]` for a podium or crown that differs, matched the same way
(builder's call: two looks on one building should not force a hand-built model). The shader reads the palette for any tint of 32 or more; the 18 existing tints keep
their current behaviour.

### 4. Process per building

1. Research: shape, height and photos of the building looked up on the web (daylight from more than one side, and
   night), recorded in the catalogue's `refs`. The photos are what colours are picked from and validated against.
2. Screenshot what is drawn today from a fixed camera (GPU-enabled headless Chromium, as before).
3. Decide the verdict, write the look, and build the model if `reshape`.
4. Screenshot again from the same camera; put the web photos, our render before and our render after side by side on
   a contact sheet, and check the colours against the photos before the batch is reviewed.

Research is split across a few parallel research agents (more tokens, faster); modelling and review stay in this
session.

### 5. Delivery

Batches of about 25 buildings, downtown core first. Each batch is a partial rebake of the tiles that hold those
buildings, a city release, and a contact sheet for the user.

- **Partial rebake** becomes a tool in the repo (`tools/bake/rebake.py`), replacing the one-off scratch script used
  for the runways: it rebakes the building tiles (`g`, `f`) that hold the given buildings and the far blocks (`l`)
  that contain them, merges them into the existing `meta.json` tile list rather than rewriting it, and runs with
  forked workers, `Pool(2)`, at nice 10. It reuses the inputs in `.geo/toronto`, unchanged since 19 December, which
  built release 0afd3a9a86; a refreshed download would mean a full rebake instead.
- **A release** is the existing procedure: pack the tarball, pin it in `cities/toronto/tiles.env`, deploy with
  `deploy/push.sh`, push to GitHub.
- **Each batch deploys as soon as it is done** (the user's decision), and its contact sheet goes to the user
  afterwards. Corrections from a sheet go into the next batch, or into a palette-only update when only a look's
  colours change. The palette lives in `meta.json`, so a look can be
tuned without rebaking tiles if its tint id is unchanged.

## Performance

Frame rate in the browser comes first (the user's requirement). Every model has a full, a mid and a far version
(at most 5,000, 1,500 and 200 triangles). Frame time is measured on the user's Mac at three fixed views, on the high
and low quality tiers, before batch 1 and after each batch. A batch that adds more than 5% to frame time, or takes the
triangles drawn more than 10% over the baseline, is simplified before it deploys.

The next stage, correcting the general shape of other large buildings at low polygon cost, reuses the shape builders
and these level-of-detail rules.

## Testing

- Each shape builder: closed mesh, expected height and footprint, triangle count within budget.
- Looks: tint ids are stable across bakes (same name, same id), the palette in `meta.json` matches `bake.json`, and
  bad entries (unknown look, malformed hex) fail the bake with a clear message.
- The catalogue: every entry has a verdict; every `reshape` has a model; every model's look exists.
- Visual: the contact sheet per batch, reviewed by the user.

## Left to the builder

- How the shader reads the palette (a uniform array or a small data texture).
- The exact parameters of each shape builder, as long as each is tested as above.
- How the 100 are ranked, as long as the list is reviewed before modelling.
