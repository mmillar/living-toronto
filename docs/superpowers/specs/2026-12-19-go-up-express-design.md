# GO trains and UP Express

Living Toronto, 19 December 2026. A small change; short design.

## Why
The owner wants GO trains and UP Express on the map, live, as semi-realistic models, beside the TTC.

## Data
- **Lines:** Metrolinx GO GTFS (`https://assets.metrolinx.com/raw/upload/Documents/Metrolinx/Open%20Data/GO-GTFS.zip`,
  11 MB, public; GO rail, GO bus, UP Express) added to `bake.json` → `gtfs`, so the lines are drawn and trains follow them.
- **Live positions:** Metrolinx Open Data API GTFS-realtime VehiclePosition
  (`https://api.openmetrolinx.com/OpenDataAPI/api/V1/Gtfs/Feed/VehiclePosition?key=…`), which needs a free key (HTTP 401
  without one). The owner registers; the key lives in `.env` as `METROLINX_KEY`. Until then the feed is dormant and only the
  lines show. No scheduled ("ghost") positions.
- Engine change, generic: a transit entry may name a secret, `"key": "METROLINX_KEY"`, appended as `key=` to the vehicles
  URL; the feed declares it `requires`, so it is dormant without it.
- Source record in `cities/toronto/registry/` with the Metrolinx Open Data licence (read it before going public).

## Models (semi-realistic, our own)
- **GO train:** MP40PH-3C locomotive (~21.5 m, GO green and white), BiLevel coaches (~26 m, ~4.8 m tall, two rows of windows,
  white with a green lower band), a BiLevel cab car at the far end; 10 coaches unless the feed says otherwise.
- **UP Express:** Nippon Sharyo DMU, 3 cars of ~26 m, cab cars at both ends, light body with a dark window band.
- Liveries are approximations from photographs, stated as such in DATA_SOURCES.
- Chosen per route through a city setting, generic: `transit[].consists: [[route regex, model, cars]]`, e.g.
  `[["^UP", "updmu", 3], [".", "gotrain", 12]]` for rail routes; GO buses draw as buses.
- Trains run on their lines the way commuter rail does today (snapped to the GTFS line, smoothed between reports); not the
  streetcar replay.

## Tests
- Engine: the key is added to the URL and never logged; without it the feed is dormant.
- Models: lengths and heights as above; consist builds loco + coaches + cab in order.
- Screenshot of a GO train at Union and an UP Express on the Weston line once the key is in; lines visible before.

## Left to the builder
Model detail, colours within the liveries, the exact setting names.
