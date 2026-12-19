# TTC streetcars on their own rails

Living Toronto, 18 December 2026.

## Why

Living Toronto is a fork of Living Boston. The thing that should set it apart is the streetcar: pick any of the 140 or so TTC
streetcars on the street and follow it along King, Queen or Spadina, looking like a TTC Flexity and moving the way a streetcar
moves. Today they are drawn as Boston's generic trolley, slide along the schedule's route line, and lurch.

## What exists

- `transit-ttc` (the engine's `server/src/adapters/transit/gtfs-rt.ts`, configured in `cities/toronto/city.json`) reads
  `https://bustime.ttc.ca/gtfsrt/vehicles`. Routes 501–512 have GTFS `route_type` 0 and arrive as kind `lightrail`, with
  `props.route` = route_id ("504"), fleet number as `props.vehicle`, trip, heading and speed.
- Measured 18 Dec 2026 over 150 s: 141 streetcars; seconds between a car's position reports: p10 22, median 30, p90 36, max 72.
- The bake (`tools/bake/shapes.py`) writes `city/shapes.json`: `rail[route_id] = { color, type, lines: [flat x,z,y,u arrays] }`,
  from the most common GTFS shape per route and direction. The client (`web/src/live/fleet.ts`, `snap`) projects each report onto
  the nearest line of its route and slides along it.
- `osm_extract.py` already keeps `railway=tram` ways (layer `rail`), and `bake.py` draws them as rails on the ground tiles.
- `fleet.ts consist()` draws multi-car trains car by car along the path, so they bend through curves. Light rail shows at most 2
  cars of the 21 m `trolley` model.
- Replay timing: the slide to a new report takes `min(22000, max(3000, gap × 1.08))` ms, and `gap` is a running mean capped at
  30 s. With TTC's 30 s reports a car arrives about 8 s early, stands still, then jumps off again.

## Decisions made with the owner

1. **Replay, not prediction.** A streetcar shows where it was, never a guess about where it is now. Endpoints are always real
   reports; only the motion between two reports is drawn.
2. **A fixed delay of about 90 seconds is accepted** for streetcars, so that every car always moves between two real reports
   and never runs out (car gaps up to ~72 s plus up to 15 s of polling lag). The owner first found 90 s too long, then chose it
   over a shorter delay that stalls cars.
3. **Approach B**: a TTC Flexity model, smooth pacing, and movement on the actual OpenStreetMap track, with overhead wire.
4. **All streetcar track is mapped, and a car snaps to the nearest mapped rail.** Diversions, short turns and carhouse runs are
   normal in Toronto, so a car is not tied to its route's usual line: it is placed on the closest rail and moves between
   reports along the track network.
5. Approach A (keep the GTFS route line) and C (time stop dwells from the trip-updates feed) were rejected: A cuts corners where the
   GTFS line does, and C adds little for a replay because trip updates describe future stops.

## Goals

- **Track-true paths.** Each streetcar route's lines in `shapes.json` follow the OSM `railway=tram` geometry, including the
  curves at intersections and the turn on to and off the route. The car should visibly run on the rails drawn on the street.
- **Flexity Outlook look.** About 30.2 m long, 2.54 m wide, about 3.8 m tall, five modules, TTC red body with white and black
  bands, black window band, pantograph, route number on the destination sign. Drawn as five modules through `consist()` so
  it bends on curves.
- **Smooth, timestamped replay.** Each streetcar is drawn at a fixed delay (~90 s) behind the present, positioned between the
  two buffered reports that bracket that moment by their timestamps. A car is always moving or genuinely stopped, never
  waiting for its next report.
- **Speeding up and slowing down.** Where the car was stopped at either end of a segment (GTFS-RT `current_status` = STOPPED_AT,
  or two reports at the same spot), it eases out of or into that end. Otherwise speed is even. No dwell is invented: a car
  stands still only for as long as consecutive reports show it standing still.
- **Never off the rails.** A streetcar inside the mapped network is always drawn on a rail, on the track for its direction,
  including on diversions.
- **Overhead wire.** A thin wire about 5.5 m above each streetcar track, with poles at a plausible spacing, drawn only at
  close range.

## Non-goals

- Predicting the present position, or any position not between two real reports.
- Subway trains and Lines 5 and 6: not in the live feed. Lines 5 and 6 are `route_type` 0 in the GTFS but are excluded from
  tracing and overhead wire (builder's call, confirmed).
- Changing replay for buses, other vehicle kinds, or other cities.
- Exact dwell times from trip updates.
- Car traffic, signals, or other streetcars interacting.
- Buses: unchanged.

## Anti-goals

- A car shown somewhere it was not reported, or stopped where it did not stop. That breaks decision 1.
- A streetcar shown off its rails on a straight street, or cutting across a corner the rails go around.
- Toronto-specific code in engine files, beyond small generic changes. Upstream pulls must stay quiet (`docs/NEW_CITY.md`,
  "Staying up to date").

## Constraints

- Engine changes are kept generic, each in its own commit, so they could be sent upstream:
  - timestamped, delayed replay on the track network, switched on per city for light rail only (Boston and Seattle unchanged);
  - passing GTFS-RT `current_status`, stop and direction through as props in `gtfs-rt.ts`;
  - a bake step that writes the tram track network and traces tram routes over it, only where a city asks for it;
  - a way for a city to choose its streetcar model and switch on overhead wire.
- Toronto's choices go in `cities/toronto/` (`city.json`, `bake.json`).
- `shapes.json` keeps its format, with one addition: rail lines may carry a direction, as bus lines already do. The track network
  is a new file beside it (name is the builder's call). Playback mode (`dur` argument in `fleet.ts set()`) must keep working.
- No new runtime dependencies. Bake code is Python (numpy, shapely, scipy available); client is TypeScript and Three.js with the
  existing `B` model builder in `models.ts`.
- Report from the source with `basis: 'observed'` as today; nothing labelled as observed that is not.

## The design

### Bake: the track network, and routes traced over it

For a city that opts in (`bake.json`, e.g. `"tram_tracks": true`):

1. **Track network.** Build a graph from the OSM `railway=tram` ways in the bake area (already in the OSM layers file),
   excluding Lines 5 and 6. Nodes at junctions and ends; edges keep geometry at curve-preserving resolution (not the 40 m
   resampling `shapes.py` uses for buses). Record each edge's direction of travel where OSM or the traced routes establish it
   (double track is one-way per rail). Write it to a new file the client loads; this is what cars snap to and move along.
2. **Traced routes.** For every GTFS shape of each streetcar route above a small trip share (not only the most common one),
   find the path through the graph that best follows it (map-matching: densify the GTFS line, candidate edges near each
   point, shortest path through the candidates). Junction moves must be ones the track allows: no reversing and no turns
   sharper than the track's own curves. Write the matched lines into `shapes.json` with their direction, in place of the GTFS
   ones. These draw the route ribbons and are the preferred path for a car on its usual route.
3. Where matching fails for part of a route (track missing in OSM, or too far from the GTFS line), keep the GTFS line for that
   part and print which route and where.

### Server: status and direction

`gtfs-rt.ts` adds `props.status` from `current_status` ("stopped", "arriving", "moving"), `props.stop` where present, and
`props.dir` from the trip's `direction_id` (from the feed, or looked up in the static GTFS `trips.txt`). Generic GTFS-RT, useful to
every city.

### Client: snapping and delayed replay (light rail, opted-in cities only)

- **Snapping.** Each report is placed on the nearest rail: first the traced lines of its own route and direction, then any
  track in the network, choosing the rail whose direction matches `props.dir` or the reported heading. GPS error (larger than
  the 3.5 m between tracks) must not flip a car between rails.
- **Buffer and delay.** Keep each car's recent reports, ordered by provider timestamp. Draw the car at `now − D` (D ≈ 90 s,
  a city setting), between the two reports bracketing that time.
- **Between two reports**, the car moves along the shortest track path between their snapped points that respects direction
  and allowed junction moves. If none exists within a sensible length, it holds and then jumps, rather than leaving the rails.
- **Easing.** If the earlier report was stopped, accelerate from rest; if the later one is stopped, decelerate to rest (gentle
  profile such as smoothstep). Endpoints and their times are exact.
- A new car appears once it has two reports; a car whose reports stop is dropped as today, after its last segment plays.

### Client: the Flexity

- A new `flexity` module in `models.ts`: one fifth of a Flexity, with the cab on the end module. The consist draws five,
  the first and last with cabs facing out. If the builder prefers distinct end and middle modules, that is their call.
- The city chooses it. Proposed: `"transit": [{ "id": "ttc", …, "lightrail": { "model": "flexity" } }]` in `city.json`, with
  validation in `shared/city.ts`, and the default staying Boston's `trolley`. The exact field shape is the builder's call.
- Colour comes from the model (TTC red), not from the GTFS route colour.

### Client: overhead wire

From the lightrail lines in `shapes.json`, draw a wire 5.5 m above the line and a pole every ~35 m, shown only when the camera is
close, at low cost. A city switches it on (for example `"wire": true` beside the model choice).

## Testing

- Bake: for every TTC streetcar route, the share of its matched line within 3 m of OSM tram track (expect ~100%) and the
  largest gap from its GTFS line (flag over 60 m). Print both per route.
- Server: `npm run probe -- '^transit-ttc'` shows `status` on streetcars.
- Client: screenshots (`tools/dev/shot.mjs`) at King and Spadina and Queen and Broadview, following one car through a turn.
- Unit tests for the matcher on a small synthetic track (a junction with a curve), for snapping on double track (noisy points
  stay on their direction's rail), for track routing between two reports through a junction, and for the easing (endpoints
  and times exact).
- A soak check: over 30 minutes, no streetcar is ever drawn more than 1 m from a rail inside the network.
- `npm test` and `npm run typecheck` stay clean, for Boston and Seattle too.

## Left to the builder

- The map-matching and track-routing algorithms and their thresholds, and the network file's format.
- The light-rail car limit in `consist()` (now 2) and where the model's colour comes from.
- Module geometry detail, as long as it reads as a Flexity at ride-along distance.
- The exact easing curve and pole spacing.
- Names of the new settings.
