"""Tests for Toronto's hand-built landmarks. Run: CITY=toronto .geo/venv-world/bin/python cities/toronto/bake/test_landmarks.py"""
import sys, os, math, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '../../../tools/bake'))
import landmarks as LM

def model(name): return next(m for m in LM.MODELS if m['name'] == name)
def build(name):
    ps = model(name)['pieces'](0.0, 0.0, 100.0); V = np.vstack([np.asarray(v) for v, _, _, _ in ps]); return ps, V

def test_cn_tower():
    m = model('CN Tower'); ps, V = build('CN Tower')
    assert abs(V[:, 2].max() - 100 - 553.3) < 2, V[:, 2].max()
    pod = [v for v, _, _, tint in ps if 330 <= np.asarray(v)[:, 2].min() - 100 and np.asarray(v)[:, 2].max() - 100 <= 372]
    assert pod, 'a main pod between 330 and 370 m'
    assert abs(m['lat'] - 43.6426) < 0.0004 and abs(m['lon'] + 79.3871) < 0.0005
    assert np.hypot(V[:, 0], V[:, 1]).max() < 45

def test_rogers_centre():
    m = model('Rogers Centre'); ps, V = build('Rogers Centre')
    assert np.hypot(V[:, 0], V[:, 1]).max() <= 112 and V[:, 2].max() - 100 <= 90 and V[:, 2].max() - 100 > 80
    assert abs(m['lat'] - 43.6414) < 0.0003 and abs(m['lon'] + 79.3894) < 0.0004

def test_pieces_are_well_formed():
    for m in LM.MODELS:
        for v, t, sty, tint in m['pieces'](0.0, 0.0, 0.0):
            v, t = np.asarray(v), np.asarray(t)
            assert v.shape[1] == 3 and len(t) % 3 == 0 and t.max() < len(v) and t.min() >= 0, m['name']
            assert sty in ('wood', 'brick', 'brownstone', 'stone', 'concrete', 'glass', 'industrial', 'civic', 'structure', 'modern'), sty

if __name__ == '__main__':
    fails = 0
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            try: f(); print('ok  ', k)
            except Exception as e: fails += 1; print('FAIL', k, '-', type(e).__name__, e)
    sys.exit(1 if fails else 0)
