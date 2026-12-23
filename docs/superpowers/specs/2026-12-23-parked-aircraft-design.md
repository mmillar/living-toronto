# Parked aircraft at the city's airport

## Intent

Pearson looks empty: an aircraft that reaches its gate turns its transponder off, drops out of the ADS-B feed, and
disappears from the map. Planes parked at the gates should stay on the map, so the airport looks as occupied as it is,
and hand back to the live aircraft when it reports again.

## Goals

- An aircraft whose last report was stationary on the ground at the airport stays drawn there, at its last position and
  heading, as the model of its type, until it reports again.
- The hand-off is seamless both ways: parked appears as the live aircraft expires, and goes as the same aircraft (same
  ICAO hex) reports again.
- After a restart or deploy, the airport is filled again from the server's own saved history.

## Non-goals

- Gate numbers or snapping to gates: the last reported position is accurate enough (Michael's call).
- Arrivals schedules or any new data source.
- Airports other than the one in the city's `airport` setting.

## Anti-goals

- Inventing aircraft: every parked plane was seen by the feed, parked there.
- Showing a plane parked as live: it is marked *estimated* and says when its transponder went off.
- A plane drawn twice, or a gap between the live plane and the parked one.

## Approaches considered

- **Commercial arrivals API** (Aviation Edge, FlightLabs, AeroDataBox): gives gates and planes the feed never saw, but
  costs money and its licence may not allow public display. Not chosen.
- **Toronto Pearson's website**: no public API; the site's bot protection blocks automated access. Not chosen.
- **The last ADS-B report, with the server's own 48 hours of saved frames for a warm start**: free, no new source, every
  plane shown was really seen. **Chosen.** Its cost: a plane parked before the server's history began is not shown.

## Design

1. **Parked rule.** An aircraft is parked when it is no longer in the live feed (its live entity has gone stale, 60 s
   without a report), and its last report was on the ground (`onGround`, or speed under 3 knots at the airport's ground
   height) within 4 km of the airport.
2. **Drawn as.** An entity of kind `aircraft` with `props.parked` and basis `estimated`, at the last position and
   heading, with the last label, type and type name. Its panel says it is parked and when its transponder went off.
3. **Cleared when** (first of):
   - the same hex reports again (the live entity replaces it);
   - a moving aircraft reports within about 25 m of it (the stand has been taken);
   - 36 hours have passed since its last report.
4. **Warm start.** On boot, the server reads the last 48 hours of frames, finds each aircraft's final row, and parks
   those that meet the rule and have not been seen since.
5. **Frames gain two fields**: the aircraft type and the on-the-ground flag, so rebuilt planes get the right model.
   Rows saved before this change lack them: those planes take a model from their size class until 48 hours of new
   frames exist.
6. **In the app**: parked planes are in the Aircraft layer and clickable. They are never chosen by a layer's
   follow-a-random-one count, are not counted as moving, and are drawn standing still (not on the 30 s flight delay).
7. **Privacy**: a plane withheld from the live feed (`_privacy.ts`) is never parked.

## Left to the builder

- Where the parked set lives (inside the aircraft adapter or beside it), and how it is fed from the store.
- The exact panel wording, in the style of the existing aircraft panel.
- How a parked plane is drawn by the fleet (a stationary track or a separate instanced set).
