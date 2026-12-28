# Living Toronto: change log

Living Toronto is built on [Living Boston](https://github.com/RealMithrandir/living-boston), from its `main` at `a0ba8ba`
(13 December 2026), with thanks to Matt Grant, whose
[Living Vancouver](https://github.com/mattsname/living-vancouver) code and ideas (the floating legend among them) were
shared along the way. Everything below was added on the `toronto` branch on 18 and 19 December 2026.

Live at **https://living-toronto.verto.ca** (a personal, non-commercial project).

Changes to the engine are generic: another city gets them through a setting in its own `cities/<id>/` folder, and Boston
and Seattle are unchanged unless noted.

## The city

- **Toronto, as a city folder**, `cities/toronto/`. It uses metric units and a 24-hour clock, covers Pearson's five
  runways, and runs from **Burlington to Oshawa**, taking in Brampton, Mississauga, Oakville and Whitby
  (43.29–43.97 N, 79.97–78.77 W).
- **Words for Toronto**: Streetcar rather than Trolley, and separate Subway, Streetcars, Buses and "GO trains &
  UP Express" layers. Cities may now rename vehicle kinds (`text.kinds`) and add a note beside a layer (`text.layerNotes`).

## Transit

- **The subway follows its tunnels everywhere.** A timetable's subway line is moved onto the OpenStreetMap track named for
  it from up to 200 m off instead of 60 m (`OWN_SUBWAY` in `tools/bake/levels.py`; light rail stays at 60 m). Four
  stretches had kept the timetable's rough line and jogged off the tunnel: Line 1 south of St Clair West by Casa Loma
  (80 m), between Wilson and Sheppard West (102 m) and north of Sheppard West (128 m), and Line 2 at Kipling (80 m). Every
  line is now within 15 m of its track.
- **Subway and light rail trains stop at stations.** Each leg speeds up at 1 m/s², cruises and brakes to a stop at the
  platform, then waits 25 s (40 s at the interchanges, e.g. Union, St George, Bloor-Yonge, Kennedy). The cruising speed
  is the one that keeps each run as long as the timetable's average says (Line 1 about 47 km/h, Line 2 about 58, Line 5
  about 36), within 80 km/h underground and 60 km/h for light rail. The simulation is sent every second (it computes,
  fetching nothing, so it may) and drawn closely, so the braking shows.
- **A click anywhere on a train selects it**, not only near its front: a six-car subway train is about 120 m long.
- **Subway trains pass each other.** Each subway line is drawn once down its centre, so trains going opposite ways ran
  through each other; each now keeps 1.85 m to the right of its way of travel (half the 3.7 m between the centres of
  the two tracks), on its own track.

- **TTC buses and streetcars**, live from the TTC's GTFS-realtime feed. The engine now accepts timetables larger
  than 30 MB (the TTC's is 52 MB); before that, every vehicle was drawn as a bus.
- **Streetcars on their own rails:**
  - **Track network.** All 216 km of OpenStreetMap tram track is baked into a network (`tracks.json`). The streetcar
    routes are traced over it, one line per direction.
  - **Placement.** Each streetcar is snapped to the rail for its direction of travel. It is replayed about 90 s behind
    the present, moving only between its real reports along the track, through loops and diversions alike. It eases
    in and out of stops, and nothing about its position is guessed.
  - **Model.** A TTC Flexity Outlook in five modules of their own lengths: tapered nose, pillared windows, doors on
    the right only, bellows, roof pods, and a pantograph raised to the overhead wire, with wire and poles along the
    track up close.
  - **Street track.** Drawn as two steel rails set in the pavement, with no sleepers.
  - **Replacement buses.** Buses running on streetcar routes are drawn as buses, told apart by fleet number.
  - **Settings.** A city opts in with `transit[].rails` and `bake.json` `"tram_tracks"`.
- **GO trains and UP Express:**
  - **Lines.** Drawn from Metrolinx's GO and UP timetables.
  - **Models.** An MP40 locomotive with BiLevel coaches and a cab car, and a 3-car UP Express DMU, in their line
    colours. Cities choose these with `transit[].consists`.
  - **Until the Metrolinx key arrives,** trains are placed from the timetable. They are marked *scheduled*, and the
    layer and legend say so. They step aside by themselves once `METROLINX_KEY` is set.
  - **Engine support.** A feed may now take an access key (`transit[].key`), several timetables (`gtfs` as a list),
    a timetable fallback (`schedule`, `note`) and a trip-updates feed (`trips`).
- **The subway, simulated.** The TTC publishes no live subway positions: its GTFS-realtime vehicle and trip feeds
  carry buses and streetcars only (checked 19 December 2026). Lines 1, 2 and 4 are therefore simulated from typical
  service:
  - `cities/toronto/bake/subway.py` boils the TTC timetable down to a 42 kB file: each line's way and stations, its
    average speed (31–38 km/h, stops included) and how many trains leave each terminal in each hour of a weekday, a
    Saturday and a Sunday.
  - The server runs trains from it, spread evenly through each hour, waiting 25 s at each station, with no service
    overnight and Sunday service on Christmas and New Year's Day.
  - They are marked *simulated* on the layer, their cards and the floating legend.
  - Buses and streetcars stay live only.
- **Lines 5 Eglinton and 6 Finch West**, the new light rail lines. The TTC's live feeds don't report them either, so
  they're simulated from the timetable in the same way, as light rail on the Streetcars & LRT layer:
  - **Line 5:** two coupled Flexity Freedoms (about 20 m each), 24 stations, about 25 km/h.
  - **Line 6:** one Citadis Spirit (about 30 m), 18 stations, about 17 km/h.
  - **Track:** their route lines now come from OpenStreetMap's mapped light rail track. Every numbered line
    ("Line 5 ...") is moved onto the track named for it within 60 m. That also pulls the subway lines onto their
    track: Line 1 was a median 14 m off, and up to 55 m off at stations. Line 5 runs underground through its central
    tunnel.
- **The TTC's own trains.** Lines 1 and 4 run Toronto Rockets (six cars and four) and Line 2 runs T1s (six), each
  with a cab car at either end. Rockets are stainless with a red band and a red cab; T1s are stainless with a red
  stripe round a flatter cab. Neither takes the line colour. Set with `transit[].consists`, which now applies to a
  feed's subway trains and its simulated subway as well as its commuter trains.
- **Subway in its tunnels** (all cities on the shared bake). Rail routes take their tunnels and bridges from
  OpenStreetMap (`tools/bake/levels.py`): each point takes the tags of the nearest track named for its own line
  within 60 m, else any track of its kind within 22 m.
  - **Tunnels:** 12 m below ground, drawn as the underground marker.
  - **Bridges:** level between their ends, so trains cross the Prince Edward Viaduct instead of dipping into the Don
    Valley.
  - **Portals:** trains ramp down into tunnels.
  - **Result:** Lines 1, 2 and 4 are now 79 %, 80 % and 96 % underground, and at the surface only on the Allen Road,
    the open cuts at Davisville and Rosedale, the Prince Edward Viaduct, and the Kipling and Warden–Kennedy stretches.
- **Destinations and next stops.** These are named from the timetable only where a feed's trip and stop ids really
  are the timetable's. The TTC's live ids are not (vehicles were a median 13 km from the stop their id named), so
  TTC vehicles show neither rather than show a wrong one.

## Following things

- **Ride along from the driver's seat.** Ride along puts the camera at the front of the vehicle at a driver's eye height
  (a streetcar's or a train's cab, a bus's windscreen, a ferry's bridge, a plane's cockpit), looking the way it goes and
  turning smoothly as it turns; a drag looks round from the seat (`seat` and `driverSeat` in `web/src/live/fleet.ts`,
  `pov` on the camera). A train's cab is at the front of its first car on the track. In a tunnel there is nothing to sit
  in, so the camera follows from behind with the ground opened up, as before, and goes back to the cab when the train
  comes out. The miniature blur is off in a seat. Choosing something else, Stop riding, or the vehicle leaving the map
  ends the ride.
- **Planes from nearly level.** Following a plane in the air, the camera can tilt down to 4° above the horizon instead of
  12°; it goes back to 12° when the plane lands or the camera follows something else.
- **Playback shows the fires, police calls and outages of the time played.** The server already saved each event with
  when it was first and last seen; the playback context (`/api/history/context`) now returns those seen around the time,
  and the map, the Events tab and the cars follow the playback clock (`shared/past.ts`). A police call ends at its
  simulated end and has the cars it had then. Other kinds of event stay live.
- **Playback bar fixes.** With the light, weather and playback drawer open, the range of the recording was asked for on
  every redraw, about 4 times a second; the server refused past 2 a second, the refusal was kept as the range and the
  bar showed "Invalid date, Invalid date" and changed width. It is now asked for at most every 20 s and a refusal keeps
  the last range. Dragging the bar moves the time shown and seeks on release, and a first seek no longer reads the
  recording from time zero. While the bar is dragged, the redraws four times a second leave it and its time alone (they
  had made the time shown flick between the one dragged to and the one playing).
- **An Events tab** (the pulse button, V) for fires, police calls and power outages: each section's switches (they
  left the Layers drawer) and what is happening now, biggest first (alarm level, category, customers out), each a
  click away. The Places tab's views, saved views, neighbourhoods and tours joined the light, weather and playback
  tab, whose button is now a moon and a sun in a dotted square (T, and P as before).

- **A floating legend** hangs above the vehicle you follow. It shows route and car, destination, next stop, motion,
  crowding, the model it is drawn as, and the age of the report. For aircraft it shows flight, type, route, altitude
  and runway; for ships, type, destination, speed and length.
- **Follow from the Layers panel.** The count beside a layer is a button: the first click follows a random one, each
  further click the next. A crosshair shows on hover.
- **Aircraft.** Following one starts at its height rather than at the ground under it, and comes close enough to see
  it. The camera's limits were Boston's, hard-coded. They are now the city's own, and widen to 100 km while
  following, so planes on approach far outside the map can be followed.
- **Smooth aircraft** (all cities):
  - **Queue and delay.** Each aircraft keeps a queue of its last 16 reports and is drawn 30 s behind the present, so
    several real reports always lie on each side of the moment drawn.
  - **Path and orientation.** It moves on a curve through them. How fast it goes at each report comes from the
    reports before and after it (the way it actually flew). Where it points balances that way against the heading
    the report gives: within 15° of each other, it points halfway between; further apart, the reported heading is
    taken to be wrong and the way is used. Each report is pulled halfway to the line between its neighbours, which
    evens out reports whose timing wobbles.
  - **Steady clock.** Aircraft run on a clock that follows real time frame by frame and drifts at most 5 % toward the
    server's time, so network jitter never makes one jump, even on a slow device.
  - **Outages.** If the feed stalls or drops, an aircraft flies on through its queued reports, then carries on along
    its course at its speed and climb, any turn easing out, for up to 60 s. The floating legend then says "No report
    for … s: carrying on along its course".

## Aircraft models

- **Fifteen classes** (all cities), chosen by ICAO type designator, falling back on the size class the transponder
  sends (`web/src/live/aircraft.ts`):

  | Class | Engines | Represents |
  |---|---|---|
  | A380 | 4 | A380, with a full double deck |
  | 747 | 4 | 747, with the upper-deck hump |
  | Four-engine widebody | 4 | A340, Il-96 |
  | Large twin | 2 | 777 |
  | Twin widebody | 2 | 787, A350, A330, 767 |
  | Trijet | 3 | MD-11, DC-10, with the third engine at the foot of the fin |
  | Long narrowbody | 2 | 757, A321, 737-9 |
  | Narrowbody | 2 | A320 family, 737, A220-300 |
  | Regional jet | 2 | E-jets, A220-100 |
  | Rear-engined jet | 2 | CRJ, ERJ-145, MD-80, Fokker 100, with a T-tail |
  | Regional turboprop | 2 | Q400, ATR: high wing, six-bladed propellers, T-tail |
  | Small turboprop | 2 | King Air, Beech 1900, PC-12, Caravan |
  | Business jet | 2 | |
  | Light aircraft | 1 | |
  | Helicopter | – | |
- **One builder for all of them.** Each class is built to the published dimensions of a typical member: length,
  span, fuselage width and height, wing sweep, chord and taper, wingtips (winglets or raked), engine size and where
  the engines hang, propellers, and a low or T tail.
- **Unknown types:** the floating legend says what an aircraft of unknown type is drawn as.
- **Parked aircraft** (all cities with an `airport`): a plane that stops on the ground there and turns its
  transponder off stays where it was last reported, marked *estimated*, until the same aircraft (by ICAO hex)
  reports again, another plane reports within 25 m, or 36 hours pass. Never on a runway, one plane to a stand, never a
  plane withheld for privacy. A restarting server fills the stands from its last 36 hours of saved positions.

## Buildings and landmarks

- **Real heights.** The world bake clipped every building at 120 m. Towers now stand at their real height, and the
  height byte reaches 420 m.
- **Buildings from their OpenStreetMap parts** (`bake.json` `"parts"`):
  - Each part is drawn at its own height with its roof (flat, skillion, pyramidal, dome) and material.
  - A building uses its parts only when they cover most of it; each part has one owner.
  - Heights can be corrected by name (`"heights"`).
  - This gives the ROM's Crystal, the AGO's titanium, Royal Bank Plaza's gold glass and the TD towers' dark glass.
- **Built by hand** (`cities/toronto/bake/landmarks.py`, from published dimensions):
  - the **CN Tower** at 553 m: Y-shaped shaft, main pod with two glass bands, SkyPod, antenna;
  - the **Rogers Centre**, with a ribbed wall, a dome and roof-panel seams;
  - **Pearson Terminals 1 and 3**: floors, vault roof, piers, jet bridges, and a canopy over the departures curb;
  - **Roy Thomson Hall**, a mirrored glass bowl;
  - **One Bloor East**, with balcony bands that bulge in and out floor by floor;
  - lit, colour-changing **screens around Sankofa Square**.

  A model replaces only what it covers and leaves its neighbours standing.
- **The Legislature** in pink-brown sandstone.
- **New materials:** gold and dark glass, titanium, bright metal, concrete, sandstone, and lit screens.
- **Aircraft obstruction lights** on tall towers are blinking points, not a red band (all cities).
- **The GTA's recognisable buildings** (`cities/toronto/bake/skyline.json`): 127 buildings people look for, each
  checked against photos of it, delivered in five batches:
  - **Looks:** 124 colours and finishes (matte, glass, metal, gold) matched to photos (e.g., Scotia Plaza's red
    granite, the TD Centre's black towers, the CBC's red grid, Emerald Park's green glass). A city lists them in
    `bake.json` `"looks"`; tint ids from 32 read them from a small palette texture, and a look's windows take its own
    glass, so dark towers stay dark (all cities).
  - **Built by hand where the map data lacks the shape** (`cities/toronto/bake/skyline.py`): the twisting Absolute
    World towers, M City's stepping towers, SkyTower at Pinnacle One Yonge, Aura's crown, Exchange District EX1,
    Festival Tower A, the Cinesphere, the Dunlap Observatory's dome, Pearson's control tower, the Port Credit
    Lighthouse, Vaughan City Hall's clock tower, the Ismaili Centre's glass roof and the Humber Bay Arch Bridge.
  - **Every model has near, mid and far versions** (at most 5,000, 1,500 and 200 triangles), and each batch passed a
    frame-time gate on the high and low settings before it shipped: the busiest view stayed under its 9.2 ms baseline.
  - **Corrections:** an entry may name the other towers of its group, and correct a drawn height (e.g., The Palace
    Pier, drawn about 30 m tall, is 138 m).
  - **Shape builders** (twist, setback stack, taper) and a partial rebake of the 4 km blocks that hold named
    buildings (`tools/bake/rebake.py`).

## The edge of the map

- **Land past the edge** (all cities). Past the baked area, the engine drew open water everywhere, which suits a coast
  but put Toronto's north, east and west edges in a lake. Now the land carries on at the edge's own height, and the
  water outside stands at the lowest point of the edge: Lake Ontario's surface, not the sea (`web/src/engine/beyond.ts`).
  The ring of land starts at the city's bounds, where the ground is clipped, so no strip of water is left.
- **No labels past the edge.** Places outside the bounds are no longer labelled. A "Northglen" in north Oshawa had been
  floating on that water just past Whitby (Oshawa is now on the map).

## Roads and airports

- **Bridges at their tagged level**: 6 m per OpenStreetMap layer, easing at most 6 % to the roads they meet, with
  joined ends at one shared height. Pearson's departures roadway rises to its third level, and the Gardiner and the
  401/427 interchanges are stacked (all cities on the shared bake).
- **Runways graded to an even slope** (all cities on the shared bake, `tools/bake/grade.py`): one straight slope
  along each runway, level across it and its shoulders, with crossing runways meeting at one height. Runways and
  taxiways are cut along the ground's own triangles and meet cleanly at tile edges (`tools/bake/conform.py`).
- **Road restrictions (RODARS):** the City's live closures and significant lane restrictions, drawn along the
  stretch of road each covers, with cause, contractor, impact and today's hours.
- **Power outages (local testing only)**, from Toronto Hydro's outage map (a KUBRA Storm Center map,
  `cities/toronto/adapters/power/toronto-hydro.ts`): each outage's area outlined, with its customers affected, cause,
  estimated restoration and crew status, and a dark orange lightning bolt floating and turning over as many buildings
  inside the area as it has customers out (at most 1,000 an outage, chosen at random but the same each time; larger
  further away), and its own dark orange bolt icon at the size of the fire and police icons. At night the windows and
  street lamps inside an outage go dark: the areas are drawn into a map of where the power is out, covering just the
  outages' areas so even a narrow one is sharp, which the building, ground and lamp shaders read. The
  "Outage areas shaded" layer tints each area in Toronto Hydro's colour for its size, dimmer at night. The map's data is public but
  not open data, so the adapter stays off unless `TORONTO_HYDRO_OK` is set; it is set only in `.env.local`, which the
  server now reads first and the deploy does not send.
- **Police calls, in general categories**, from Toronto Police's public map of calls (`cities/toronto/adapters/safety/police.ts`).
  Only one of five categories leaves the server, never the kind of call: urgent risk to public safety (5 cars), person
  at risk (4), property at risk (3), road safety (2) and public assistance (1, and anything not recognised). The two
  most serious are placed at the middle of a 250 m square, without cross streets. Each call wears a badge whose detail
  rises with its seriousness (a plain shield up to a gold-starred, crowned badge), with the usual number of white
  police cars beside it. The layer's count jumps between calls. Kinds of call that are neither distressing nor
  personal are named (collisions, hazards, impaired drivers, thefts, break and enters, fraud, trespass, fires, fire
  alarms, see ambulance), with the category on the card; any other kind, any new kind, and everything in the two most
  serious categories show only the category.
  - **The cars** are Toronto Police's SUVs (the Ford Police Interceptor Utility) in the 2017 livery: grey, white doors,
    dark windows, a black push bar and a wide light bar across the front of the roof, red one side and blue the other,
    flashing in turn. Highway Patrol (Traffic Services, Toronto Police's own) gets darker grey ones with a white
    reflective stripe. Exactly the call's number stand in the free lane spots nearest it on the streets the
    server sends with the call (the fire adapter's Centreline streets), lined up with them. A call on an expressway
    (its cross streets naming one, e.g. "Don Valley Parkway S at Bayview Bloor Dvp S Ramp") comes with its point at
    the nearest ordinary corner, so it is moved onto that expressway (within 500 m), and its cars stand on it.
  - **Traffic round a call** thickens and slows (within 85 m for one car, up to 185 m for five): the flow thins and a
    slow, close queue appears, two sets of cars each at one speed (a speed varying along the road smeared them into
    streaks). The calls are drawn
    into a city-wide map of where traffic is slowed (`web/src/live/citymap.ts`, beside the power-out map).
  - **How long a call lasts is simulated.** The feed has no end time, so the server learns it: a call that leaves the
    feed while newer calls are still listed has closed, and its length is kept for its category (one that only ages
    out of the window is not). Each call lasts a length drawn from those of its category (starting guesses of 90 down
    to 35 minutes until 15 are measured), and leaves the map then or when it leaves the feed. Its cars leave one by
    one over the second half. A gap between looks (a restart) teaches nothing: what left in it may have closed any time.
- **Fires now**, live from Toronto Fire Services' active incidents (`cities/toronto/adapters/emergency/fire.ts`):
  - **Placement.** The feed gives a street and two cross streets, not coordinates, so each fire is placed midway along
    its block with the City's Centreline intersection file, read once a day. It leaves the map when the call closes.
  - **Icon.** Full size close in, shrinking to half size over the whole city. An orange flame with a yellow alarm bell in front of it for each alarm the fire has reached (up to five),
    over the roof of the likeliest building on the block (the tallest one for a highrise fire). Grass, rubbish and
    vehicle fires stay at street level.
  - **Trucks.** One for each unit sent (pumper, aerial, rescue or command, by call sign; fireboats aside), with red
    and white lights flashing in turn. At a fire in a building each truck takes the free spot nearest it, the
    pumpers and aerials choosing first, from three kinds of place:
    - the two lanes of the streets round the block: the server sends each fire the City's street centrelines within
      260 m (Centreline, read once a day), and the browser casts a line every 5° from the building to the nearest
      street to make the block's polygon (the far lane costs a little more, so the near one fills first);
    - alleys, driveways and other service roads, and
    - parking lots, on a 3 m grid lined up with each lot's long side. These two come from OpenStreetMap
      (`cities/toronto/bake/lots.py` writes `adapters/emergency/lots.json.gz`, 1.8 MB) and are sent within 160 m.
    No truck overlaps another or stands in a building. Each fire's layout is worked out once (about 20 ms) and kept
    until the fire or the buildings round it change. Outdoor fires line their street.
  - **Water.** Pumpers and aerials within reach pour water on the building: each stream a thin tube along an arc with
    bands running along it, bent on the graphics card (about 160 triangles a stream, one draw call for all).
  - **Jumping between fires.** The count beside the "Fires now" layer goes to a fire, then the next with each click,
    and each fire's card has a "Next fire" button. The camera comes in to about 380 m, close enough to see the trucks.
    Any layer can offer this for its events (`jump` in `web/src/live/layers.ts`).

## Water and ships

- **Ships float on the lake.** They were placed at sea level, 75 m under Lake Ontario's surface; they now float on
  the water wherever it stands (all cities).
- **Ship models.** A Great Lakes bulk carrier joins the ship models, and cities choose a model per kind of ship
  (`ships`). Toronto's cargo ships are lakers.

## Trees

- **Toronto's street tree inventory**: 663,411 trees with species and trunk diameter.
  - Each is drawn in its kind's shape and size: broad, oak, airy, columnar, spruce, pine or flowering.
  - Height comes from trunk diameter, and autumn colours follow the kind.
  - Cities can supply their own inventory with `cities/<id>/bake/trees.py`.
- **A Trees layer** under Nature in the Layers panel switches the trees off and on (all cities). The street lamps,
  which share the trees' tiles, stay lit, and the choice is kept for the next visit.

## Running it

- **Deployment** as Living Boston is deployed:
  - a 2 GB DigitalOcean Droplet in Toronto, with the Docker image behind a Cloudflare Tunnel and no open ports;
  - `living-toronto.verto.ca` is a Cloudflare Tunnel in the account that holds `verto.ca`, with no Worker in front, so
    there is no daily request limit and Cloudflare caches the map tiles.
- **The old address** on `workers.dev` is a Worker (`deploy/worker/`) that sends visitors on to `living-toronto.verto.ca`.
  Workers used to carry every request, and the free plan's 100,000 a day ran out on 23 December 2026.
- **Updates:** `sh deploy/push.sh <server> tunnel`.
- **Access keys** are blanked in error text.

## Credit

- **A credit line on the map at all times**, in every screenshot: OpenStreetMap, Overture, the City of Toronto (Open
  Government Licence – Toronto), the TTC, Metrolinx, adsb.fi and Open-Meteo, then "Built on Living Boston" and "Part of
  Living World", with thanks to Matt Grant for Living Vancouver. It is also on the fallback page shown to browsers without a graphics card, and it wraps on phones.
  Cities opt in with `text.attribution`.
- **"by Michael Millar · Part of Living World"** under the title, and a "Who made this" section in About with the
  source on GitHub.
- **Every data provider** named in About, with its licence. The disclaimer now names the TTC, Metrolinx and the City of
  Toronto as not affiliated.

## Reviews and tests

Every change was built test-first and checked in a real browser. Three whole-branch reviews found 16 serious
issues, all of them fixed. Tests: 194 in Vitest, plus the bake's own Python suites (geometry, track, tunnel levels,
landmarks and trees).

## Known and left for later

- Live GO and UP data waits on the Metrolinx key, after which the "timetable" layer note can be removed.
- **Not connected yet:**
  - Brampton Transit, MiWay and Durham Region Transit buses;
  - the City's 3D massing data;
  - rail bridges at their tagged level.
- **Boston's own bake** still writes the old height format.
- **Terms to read** before any promotion: the TTC and Metrolinx data terms, and the street tree inventory's licence.
