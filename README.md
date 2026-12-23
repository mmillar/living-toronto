# Living Toronto

**A miniature Toronto that runs on the real city's data.** Streetcars, buses, GO trains and aircraft move where they
really are, the subway runs in its tunnels, and the light over the lake follows the real sun and weather.

**See it live: [living-toronto.verto.ca](https://living-toronto.verto.ca)**

By [Michael Millar](https://github.com/mmillar). Built on [Living Boston](https://github.com/RealMithrandir/living-boston)
by Philip Anderson, with thanks to Matt Grant, whose [Living Vancouver](https://github.com/mattsname/living-vancouver)
code and ideas were shared along the way. Part of [Living World](https://world.pja.fyi), a globe of places other people
have built. A personal, non-commercial project.

![Downtown Toronto, the CN Tower and the waterfront in late-afternoon light](docs/media/skyline.jpg)

## What we built for Toronto

Everything below was added for Toronto on top of the Living Boston engine. The full list is in
[CHANGELOG.md](CHANGELOG.md).

### The CN Tower and the waterfront

| | |
|---|---|
| ![The CN Tower and the Rogers Centre from Lake Ontario](docs/media/cn-tower.jpg) | ![Downtown at dusk, lit window by window](docs/media/night.jpg) |

- **The CN Tower**, built by hand at its full 553 m: the Y-shaped shaft, the main pod with its two glass bands, the
  SkyPod and the antenna.
- **The Rogers Centre**, with its ribbed wall, dome and roof-panel seams. **Roy Thomson Hall** is a mirrored glass bowl,
  and **One Bloor East** has balcony bands that bulge in and out floor by floor.
- **Towers at their real height.** The engine clipped buildings at 120 m; Toronto's now reach 420 m. Buildings are drawn
  from their OpenStreetMap parts, which gives the ROM's Crystal, the AGO's titanium, Royal Bank Plaza's gold glass and
  the TD towers' dark glass.

### Pearson Airport

| | |
|---|---|
| ![Pearson Terminals 1 and 3 and their roadways](docs/media/pearson.jpg) | ![A widebody at a Pearson gate](docs/media/pearson-gate.jpg) |

- **Terminals 1 and 3**, built by hand: floors, the vaulted roof, piers, jet bridges and the canopy over the departures
  curb. The departures roadway rises to its third level, and all five runways are on the map.
- **Aircraft in fifteen classes**, from the A380 and 747 to the Q400, business jets and helicopters, each built to the
  published dimensions of a typical member and chosen by the aircraft's type.
- **Smooth flight.** Each aircraft is drawn 30 s behind the present on a curve through its last reports. Where it points
  balances the path it flew against its reported heading. If the feed drops, it carries on along its course.

### The TTC, GO and UP Express

| | |
|---|---|
| ![A Flexity Outlook streetcar downtown](docs/media/streetcar.jpg) | ![A Toronto Rocket on the Allen Road](docs/media/allen-road.jpg) |
| ![Two Flexity Freedoms on Line 5 Eglinton](docs/media/line5.jpg) | ![The subway lines in the underground view](docs/media/underground.jpg) |

- **Streetcars, live**, drawn as Flexity Outlooks on all 216 km of the real OpenStreetMap track, with the overhead wire
  up close. Buses are live too, from the TTC's GTFS-realtime feed.
- **The subway, in its tunnels.** The TTC publishes no live subway positions, so Lines 1, 2 and 4 are simulated from the
  timetable's frequency and average speed. They run underground, and surface only where the real lines do: the Allen
  Road, the open cuts at Davisville and Rosedale, the Prince Edward Viaduct, and the Kipling and Warden–Kennedy
  stretches.
- **The real trains.** Toronto Rockets on Lines 1 and 4, T1s on Line 2, in stainless steel and red.
- **Lines 5 Eglinton and 6 Finch West**, the new light rail lines, simulated the same way on their mapped track: two
  coupled Flexity Freedoms on Line 5 and a Citadis Spirit on Line 6.
- **GO trains and UP Express** run from Metrolinx's timetables: an MP40 locomotive with BiLevel coaches and a cab car,
  and the 3-car UP Express, in their line colours. They're marked *scheduled* until a Metrolinx key is set, then they
  switch to live positions.

### The region

| | |
|---|---|
| ![Toronto at night from above, with the TTC, GO and aircraft](docs/media/region.jpg) | ![Downtown in the snow preview](docs/media/snow.jpg) |

- **Burlington to Oshawa**, taking in Brampton, Mississauga, Oakville and Whitby. Past the edge, the land carries on
  instead of turning into open lake.
- **Toronto's 663,411 street trees**, each drawn by species and trunk size, with autumn colours by kind. A Trees layer
  switches them off.
- **Bridges at their real levels**: the Gardiner and the 401/427 interchanges are stacked.
- **Road restrictions** from the City's RODARS feed, drawn along the stretch of road each one covers.
- **Lake Ontario** at its real level, with ships, Great Lakes bulk carriers among them, floating on it.

![The live app, with city activity, the layer buttons and labels](docs/media/app.jpg)

Every item shows its source, its age, and whether it is *observed, scheduled* or *simulated*.

## Run it

Needs Node 22.12 or newer, and [uv](https://docs.astral.sh/uv/) for the bake.

```sh
git clone https://github.com/mmillar/living-toronto && cd living-toronto
npm install
CITY=toronto npm run bake      # builds the map from OpenStreetMap, Overture and the City of Toronto's open data
CITY=toronto npm run build
CITY=toronto npm start         # http://localhost:8787
```

No keys are needed. `CITY=toronto npm run dev` gives hot reload on port 5173. A `METROLINX_KEY` in `.env` turns the GO
and UP trains from scheduled to live.

**Deploy it** on a small server with Docker and Cloudflare: [docs/DEPLOY.md](docs/DEPLOY.md). The live site runs on a
2 GB DigitalOcean Droplet in Toronto behind a Cloudflare Tunnel; `deploy/worker/` sends the old workers.dev address there.
Updates go out with `CITY=toronto sh deploy/push.sh <server> tunnel`.

## Using it

Drag to pan, right-drag to turn and tilt, scroll to zoom. On touch, pinch and twist. Click anything; double-click a
vehicle to ride along.
`/` search · `L` layers · `P` places · `T` time and playback · `U` underground · `M` ambient · `H` hide interface · `?` about

The count beside each layer is a button: click it to follow one of those vehicles, and again for the next. A floating
legend above the vehicle you follow shows its route, destination, model and the age of its last report.

## Data

The City of Toronto's open data (Open Government Licence – Toronto), the TTC, Metrolinx, OpenStreetMap, Overture,
adsb.fi and Open-Meteo. Every source is credited on the map at all times and named with its licence in About.

Not affiliated with or endorsed by the TTC, Metrolinx, the City of Toronto or any data provider. Not for navigation or
safety decisions.

## Known limits

- The subway and Lines 5 and 6 are simulated: the TTC publishes no live positions for them.
- GO and UP Express trains are placed from the timetable until a Metrolinx key is set.
- TTC vehicles show no destination or next stop, because the TTC's live trip and stop ids don't match its timetable.
- Suburban transit (MiWay, Brampton Transit, Durham Region Transit, Burlington Transit) is not on the map yet.

## How it works

Three.js with hand-written shaders, one Node process, SQLite and server-sent events, as in Living Boston. Everything
about Toronto is in `cities/toronto/`; the engine around it names no place. Details:
[ARCHITECTURE.md](ARCHITECTURE.md), [writing an adapter](docs/ADAPTERS.md), [starting a city](docs/NEW_CITY.md).

## Development

`CITY=toronto npm test` · `npm run typecheck` · `tools/dev/` has screenshot, load and film tools (Chromium via
`npx playwright install chromium`).

Code is [MIT](LICENSE). Data keeps its own licences.
