"""Toronto's recognisable towers, built by hand from published dimensions and photos (our own work, no third-party
models), with the shape builders in tools/bake/solids.py. Read by tools/bake/bake.py with landmarks.py: each model
stands in for the buildings centred within its radius. Every model has levels of detail: pieces(x, n, ground, detail)
with detail 1.0 for the near tiles and 0.3 for the mid tiles; the far tiles get catalogue.far_pieces. A piece's tint
may be a look's name from bake.json. Budgets (test_skyline.py): 5,000, 1,500 and 200 triangles."""
import math, numpy as np
from shapely.geometry import Polygon, box, Point
from solids import lathe, loft, extrude, twist, stack, taper, TINT

def _at(v, x, n, g): v = np.asarray(v, float).copy(); v[:, 0] += x; v[:, 1] += n; v[:, 2] += g; return v

MODELS = []
