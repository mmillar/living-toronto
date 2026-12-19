"""Toronto's landmarks, built by hand from published dimensions (our own work, no third-party models). Read by
tools/bake/bake.py: each model stands in for the buildings centred within its radius. Coordinates are local metres,
x east, n north, z up; pieces(x, n, ground) places a model with its centre at (x, n) on ground at height `ground`."""
import math, numpy as np
from shapely.geometry import Polygon
from solids import lathe, loft, extrude, TINT

def _at(v, x, n, g): v = np.asarray(v, float).copy(); v[:, 0] += x; v[:, 1] += n; v[:, 2] += g; return v

# ------------------------------------------------------------------------------------------------------- CN Tower
def _y(L, w, rot=90.0):
    """the tower's Y-shaped section: three arms of width w reaching L from the centre, counter-clockwise"""
    c = (w / 2) / math.sin(math.radians(60)); out = []
    for k in range(3):
        a = math.radians(rot + 120 * k); d = np.array([math.cos(a), math.sin(a)]); p = np.array([-d[1], d[0]])
        out += [d * L - p * w / 2, d * L + p * w / 2]
        b = a + math.radians(60); out.append(np.array([math.cos(b), math.sin(b)]) * c)
    return np.array(out)

def cn_tower(x, n, g):
    P = []
    # the shaft: three legs tapering from 30 m at the ground into the hexagonal core that carries the SkyPod
    lv = [(0, 30, 11), (40, 27, 10.5), (120, 22, 10), (220, 16, 9.5), (300, 11, 9), (335, 8, 8.5), (365, 7.6, 8.5), (447, 6.6, 8)]
    v, t = loft([_y(L, w) for _, L, w in lv], [z for z, _, _ in lv]); P.append((_at(v, x, n, g), t, 'concrete', TINT['concrete']))
    # the main pod: concrete underside, the outdoor and indoor observation decks in glass, the 360 restaurant, a white cap
    for prof, sty, tint in [
        ([(0, 328), (9, 328), (17, 333), (19.5, 338), (0, 338)], 'concrete', TINT['concrete']),
        ([(0, 338), (21, 338), (21.6, 343), (21, 349), (0, 349)], 'glass', TINT['darkglass']),
        ([(0, 349), (20.2, 349), (20.2, 351.5), (0, 351.5)], 'concrete', TINT['concrete']),
        ([(0, 351.5), (19.2, 351.5), (19.2, 357.5), (0, 357.5)], 'glass', TINT['darkglass']),
        ([(0, 357.5), (18, 357.5), (15.5, 362), (10, 366), (0, 368)], 'concrete', TINT['stadium']),
        # the SkyPod
        ([(0, 440), (7, 440), (9.2, 443), (9.2, 451), (0, 451)], 'glass', TINT['darkglass']),
        ([(0, 451), (8.6, 451), (7, 455), (0, 457)], 'concrete', TINT['concrete']),
        # the antenna, to 553.3 m
        ([(0, 457), (4.2, 457), (3.6, 480), (2.6, 510), (1.6, 535), (0.6, 553.3), (0, 553.3)], 'structure', TINT['metal']),
    ]:
        v, t = lathe(prof, 40 if prof[1][0] > 8 else 12); P.append((_at(v, x, n, g), t, sty, tint))
    return P

# ------------------------------------------------------------------------------------------------------- Rogers Centre
R_WALL, Z_WALL, Z_TOP = 105.0, 46.0, 86.0
def _dome_z(r): return Z_WALL + (Z_TOP - Z_WALL) * math.sqrt(max(0.0, 1 - (r / (R_WALL - 1)) ** 2))

def rogers_centre(x, n, g):
    P = []
    v, t = lathe([(0, 0), (108, 0), (108, 10), (0, 10)], 64); P.append((_at(v, x, n, g), t, 'concrete', TINT['concrete']))
    v, t = lathe([(0, 10), (R_WALL, 10), (R_WALL - 1, Z_WALL), (0, Z_WALL)], 64); P.append((_at(v, x, n, g), t, 'concrete', TINT['stadium']))
    u = np.linspace(0, 1, 9); dome = [(0, Z_WALL)] + [((R_WALL - 1) * math.cos(a * math.pi / 2), Z_WALL + (Z_TOP - Z_WALL) * math.sin(a * math.pi / 2)) for a in u[:-1]] + [(0, Z_TOP)]
    v, t = lathe(dome, 64); P.append((_at(v, x, n, g), t, 'concrete', TINT['stadium']))
    # ribs up the wall, and the seams between the roof's panels
    for k in range(48):
        a = 2 * math.pi * k / 48; d = np.array([math.cos(a), math.sin(a)]); p = np.array([-d[1], d[0]])
        q = [d * (R_WALL - 0.5) - p * 0.8, d * (R_WALL + 1.2) - p * 0.8, d * (R_WALL + 1.2) + p * 0.8, d * (R_WALL - 0.5) + p * 0.8]
        v, t = extrude(Polygon(q), 10, Z_WALL + 1.5, 0); P.append((_at(v, x, n, g), t, 'concrete', TINT['stadium']))
    for yy in (-55.0, 0.0, 55.0):
        half = math.sqrt(max(0.0, (R_WALL - 2) ** 2 - yy ** 2)); xs = np.linspace(-half, half, 24)
        for x0, x1 in zip(xs, xs[1:]):
            zc = _dome_z(math.hypot((x0 + x1) / 2, yy))
            v, t = extrude(Polygon([(x0, yy - 1.4), (x1, yy - 1.4), (x1, yy + 1.4), (x0, yy + 1.4)]), zc - 1.0, zc + 1.2, 0)
            P.append((_at(v, x, n, g), t, 'structure', TINT['metal']))
    return P

# ------------------------------------------------------------------------------------------------------- Pearson terminals
import json, os, shapely
from shapely.geometry import LineString
PJ = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pearson.json')))  # OSM outlines (ODbL)
STOREY, DECK = 6.5, 18.0                  # a storey of the terminal; the departures roadway's deck (layer 3)

def _polys(g): return [p for p in shapely.get_parts(g) if p.geom_type == 'Polygon' and p.area > 30]

def terminal(tj):
    """The terminal from its outline: a main hall of four storeys between concrete floor bands under a stepped vault,
    piers of two storeys, jet bridges at gate level along the piers, and a canopy over the departures curb."""
    outline = Polygon(tj['outline']).buffer(0)
    core = outline.buffer(-25).buffer(25).intersection(outline)          # the piers are narrower than 50 m
    piers = outline.difference(core.buffer(0.5))
    deps = [LineString(d).intersection(outline.buffer(22)) for d in tj['departures'] if len(d) > 1]
    def pieces(x, n, g):
        P = []
        def add(geom, z0, z1, sty, tint, below=0.0):
            for p in _polys(geom):
                p = p.simplify(0.4)
                if p.is_valid and not p.is_empty: v, t = extrude(p, z0, z1, below); P.append((_at(v, x, n, g), t, sty, tint))
        for poly, storeys in ((core, 4), (piers, 2)):
            add(poly, 0, 0.8, 'concrete', TINT['concrete'], 3.0)
            for k in range(storeys):
                z = k * STOREY; add(poly, z + 0.8, z + STOREY, 'glass', 0); add(poly, z + STOREY, z + STOREY + 0.8, 'concrete', TINT['concrete'])
        top = 4 * STOREY + 0.8
        for d, rise in ((-12, 3.0), (-32, 3.0), (-58, 2.5)):              # the vault, stepping up toward the middle
            add(core.buffer(d), top, top + rise, 'concrete', TINT['stadium']); top += rise
        for p in _polys(piers):                                            # jet bridges along the piers' outer edges
            ring = p.exterior; L = ring.length
            for s in np.arange(20.0, L, 42.0):
                a, b = np.array(ring.interpolate(s - 1).coords[0]), np.array(ring.interpolate(s + 1).coords[0])
                d = (b - a) / max(np.hypot(*(b - a)), 1e-6); nrm = np.array([d[1], -d[0]]); q = np.array(ring.interpolate(s).coords[0])
                if outline.contains(shapely.points(*(q + nrm * 2))): nrm = -nrm
                if core.distance(shapely.points(*q)) < 40 or outline.contains(shapely.points(*(q + nrm * 12))): continue
                br = Polygon([q - d * 1.5, q - d * 1.5 + nrm * 20, q + d * 1.5 + nrm * 20, q + d * 1.5])
                add(br, 4.5, 7.5, 'glass', 0)
                add(Polygon([q + nrm * 17 - d, q + nrm * 19 - d, q + nrm * 19 + d, q + nrm * 17 + d]), 0, 4.5, 'concrete', TINT['concrete'])
        for ln in deps:                                                    # the departures canopy and its columns
            for seg in shapely.get_parts(ln):
                if seg.length < 10: continue
                add(seg.buffer(9, cap_style=2), DECK + 5.5, DECK + 6.4, 'structure', TINT['metal'])
                for s in np.arange(6.0, seg.length, 24.0):
                    c = seg.interpolate(s); add(shapely.points(c.x, c.y).buffer(0.6, 4), DECK, DECK + 5.5, 'concrete', TINT['concrete'])
        return P
    return pieces

MODELS = [
    dict(name='CN Tower', lat=43.64256, lon=-79.38706, radius=40.0, pieces=cn_tower),
    dict(name='Rogers Centre', lat=43.64140, lon=-79.38940, radius=112.0, pieces=rogers_centre),
] + [dict(name=tj['name'], lat=tj['lat'], lon=tj['lon'], radius=30.0, outline=tj['outline'], pieces=terminal(tj)) for tj in PJ['terminals']]
