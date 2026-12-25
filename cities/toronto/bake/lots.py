"""
Where fire trucks can stand off the street: parking lots, and service roads (alleys, driveways, emergency access and
other service roads), from the OpenStreetMap layers the bake already extracts. Only the City of Toronto, where Toronto
Fire's calls are. adapters/emergency/fire.ts sends each fire the ones near it.

  CITY=toronto .geo/venv-world/bin/python cities/toronto/bake/lots.py

reads .geo/toronto/osm/layers.pkl (tools/bake/world.sh makes it) and writes cities/toronto/adapters/emergency/lots.json.gz:
{ "lots": [[lat, lon, lat, lon, ...], ...], "lanes": [[lat, lon, ...], ...] }, each lot's outline and each lane's line,
to 5 decimal places (about a metre), simplified to half a metre. Run it again when the map is rebaked.
"""
import gzip, json, os, pickle, sys
import shapely
ROOT = os.path.join(os.path.dirname(__file__), '..', '..', '..')
sys.path.insert(0, os.path.join(ROOT, 'tools', 'bake'))
from geo import fwd, inv  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), '..', 'adapters', 'emergency', 'lots.json.gz')
# the City of Toronto's extent, with a little to spare
WEST, SOUTH, EAST, NORTH = -79.64, 43.58, -79.11, 43.86
# service roads a truck can use; parking aisles are inside the lots already, and drive-throughs are too tight
LANES = {'', 'alley', 'driveway', 'emergency_access'}


def ll(coords):
    lon, lat = inv([c[0] for c in coords], [c[1] for c in coords])
    out = []
    for a, b in zip(lat, lon): out += [round(float(a), 5), round(float(b), 5)]
    return out


def main():
    L = pickle.load(open(os.path.join(ROOT, '.geo', 'toronto', 'osm', 'layers.pkl'), 'rb'))
    (x0, x1), (n0, n1) = fwd([WEST, EAST], [SOUTH, NORTH])
    box = shapely.box(float(x0), float(n0), float(x1), float(n1))
    lots, lanes = [], []
    for g, cls, name, sport in L['area']:
        if cls != 'parking' or not g.intersects(box): continue
        for p in shapely.get_parts(g.simplify(0.5)):
            if p.geom_type == 'Polygon' and p.area >= 60: lots.append(ll(p.exterior.coords))   # room for one truck at least
    for r in L['road']:
        g, c, tunnel, svc = r[0], r[1], r[4], r[9]
        if c != 6 or tunnel or svc not in LANES or not g.intersects(box) or g.length < 12: continue
        for p in shapely.get_parts(g.simplify(0.5)): lanes.append(ll(p.coords))
    with gzip.open(OUT, 'wt') as f: json.dump({'lots': lots, 'lanes': lanes}, f, separators=(',', ':'))
    print('lots', len(lots), 'lanes', len(lanes), 'bytes', os.path.getsize(OUT))


if __name__ == '__main__':
    main()
