"""Building geometry the bake shares and tests apart from bake.py (which runs as it loads): the height byte, building
parts and their roofs, bridge decks at their level, and hand-built landmarks. Coordinates are local metres: x east,
n north, z up."""
import math, numpy as np

def hbyte(h):
    """A building's height in one byte: exact to 200 m, then 4 m steps to 420 m. The shader decodes it the same way."""
    h = max(0.0, float(h))
    return int(min(255, round(h if h <= 200 else 200 + (h - 200) / 4)))
