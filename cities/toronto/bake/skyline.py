"""Toronto's recognisable towers, built by hand from published dimensions and photos (our own work, no third-party
models), with the shape builders in tools/bake/solids.py. Read by tools/bake/bake.py with landmarks.py: each model
stands in for the buildings centred within its radius. Every model has levels of detail: pieces(x, n, ground, detail)
with detail 1.0 for the near tiles and 0.3 for the mid tiles; the far tiles get catalogue.far_pieces. A piece's tint
may be a look's name from bake.json. Budgets (test_skyline.py): 5,000, 1,500 and 200 triangles."""
import math, numpy as np
from shapely.geometry import Polygon, box, Point
from solids import lathe, loft, extrude, twist, stack, taper, TINT

def _at(v, x, n, g): v = np.asarray(v, float).copy(); v[:, 0] += x; v[:, 1] += n; v[:, 2] += g; return v

GRID = 17.0   # downtown's streets run 17 degrees west of true north; towers square to them turn by this much

def _turn(poly, deg): from shapely import affinity; return affinity.rotate(poly, deg, origin=(0, 0))

# ------------------------------------------------------------------------------------------- SkyTower, One Yonge
def skytower(x, n, g, detail=1.0):
    """351.8 m and 106 floors on a near-square plan about 36 m across, a 4 m-deep glass channel recessed up the middle of
    each face, narrowing slightly towards a flat crown. One silver glass look with white balcony bands."""
    a, c, d = 18.0, 3.0, 4.0                                           # half-width, half-channel width, channel depth
    q = [(a, -a), (a, -c), (a - d, -c), (a - d, c), (a, c), (a, a)]   # one face, east, with its channel
    ring = []
    for k in range(4): ring += [(px * math.cos(k * math.pi / 2) - pn * math.sin(k * math.pi / 2), px * math.sin(k * math.pi / 2) + pn * math.cos(k * math.pi / 2)) for px, pn in q[:-1]]
    base = np.asarray(_turn(Polygon(ring), GRID).exterior.coords)[:-1]
    v, t = loft([base, base * 0.9], [0, 351.8])                       # the same corners top and bottom keep the channels crisp
    return [(_at(v, x, n, g), t, 'glass', 'skytower-silver')]

MODELS = [
    dict(name='SkyTower at Pinnacle One Yonge', lat=43.64333, lon=-79.375, radius=12.0, lod=True, pieces=skytower),
]
