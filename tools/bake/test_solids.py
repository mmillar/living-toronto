"""Tests for solids.py. Run: .geo/venv-world/bin/python tools/bake/test_solids.py"""
import sys, math, numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
import solids as S

def test_hbyte():
    assert [S.hbyte(h) for h in (0, 120, 200, 204, 292, 420, 900)] == [0, 120, 200, 201, 223, 255, 255]

if __name__ == '__main__':
    fails = 0
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            try: f(); print('ok  ', k)
            except Exception as e: fails += 1; print('FAIL', k, '-', type(e).__name__, e)
    sys.exit(1 if fails else 0)
