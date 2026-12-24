"""Tests for Toronto's hand-built skyline towers: each stays within its triangle budget at every level of detail, so
the skyline never costs the browser its frame rate. Run: CITY=toronto .geo/venv-world/bin/python cities/toronto/bake/test_skyline.py"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '../../../tools/bake'))
import skyline as SK
from catalogue import far_pieces

BUDGET = {'full': 5000, 'mid': 1500, 'far': 200}
def tris(ps): return sum(len(t) // 3 for _, t, _, _ in ps)

def test_models_within_budget():
    for m in SK.MODELS:
        full = m['pieces'](0.0, 0.0, 100.0, 1.0)
        got = {'full': tris(full), 'mid': tris(m['pieces'](0.0, 0.0, 100.0, 0.3)), 'far': tris(far_pieces(m, 0.0, 0.0, 100.0, full))}
        for k, v in got.items(): assert v <= BUDGET[k], f"{m['name']}: {v} triangles {k}, budget {BUDGET[k]}"

def test_every_model_is_marked_for_levels_of_detail():
    assert all(m.get('lod') for m in SK.MODELS)

def model(name): return next(m for m in SK.MODELS if m['name'] == name)
def top(name, detail=1.0):
    import numpy as np; return max(float(np.asarray(v)[:, 2].max()) for v, _, _, _ in model(name)['pieces'](0.0, 0.0, 100.0, detail)) - 100

def test_skytower():
    """Pinnacle One Yonge's SkyTower: 351.8 m, slender, with a recessed glass channel up each face"""
    assert abs(top('SkyTower at Pinnacle One Yonge') - 351.8) < 0.02 * 351.8
    assert abs(top('SkyTower at Pinnacle One Yonge', 0.3) - 351.8) < 0.02 * 351.8
    assert all(t == 'skytower-silver' for _, _, _, t in model('SkyTower at Pinnacle One Yonge')['pieces'](0.0, 0.0, 100.0, 1.0))

def test_aura():
    """Aura: 271.9 m, its tower outline narrowing to a slim crown"""
    assert abs(top('Aura') - 271.9) < 0.02 * 271.9
    import numpy as np; V = np.vstack([v for v, _, _, _ in model('Aura')['pieces'](0.0, 0.0, 100.0, 1.0)])
    w = lambda z: np.ptp(V[np.isclose(V[:, 2], z)][:, :2], axis=0).max()
    assert w(371.9) < 0.6 * w(100.0)

def test_cinesphere():
    """Cinesphere: a dome 37 m across, about 26 m tall"""
    import numpy as np; V = np.vstack([v for v, _, _, _ in model('Cinesphere')['pieces'](0.0, 0.0, 100.0, 1.0)])
    assert 24 < top('Cinesphere') < 30 and 34 < np.ptp(V[:, 0]) < 40

def test_models_cover_the_buildings_they_replace():
    """a model removes only what its radius or outline covers; the rest of the drawn building stays standing"""
    from shapely.geometry import Point, Polygon
    cover = lambda m: Point(0, 0).buffer(m['radius']).union(Polygon(m['outline']) if m.get('outline') else Point(0, 0))
    assert cover(model('Cinesphere')).contains(Point(0, 0).buffer(18.5))
    assert cover(model('Aura')).contains(Polygon(SK.AURA).buffer(-0.5))

if __name__ == '__main__':
    fails = 0
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            try: f(); print('ok  ', k)
            except Exception as e: fails += 1; print('FAIL', k, '-', type(e).__name__, e)
    sys.exit(1 if fails else 0)
