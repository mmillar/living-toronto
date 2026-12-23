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

if __name__ == '__main__':
    fails = 0
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            try: f(); print('ok  ', k)
            except Exception as e: fails += 1; print('FAIL', k, '-', type(e).__name__, e)
    sys.exit(1 if fails else 0)
