"""A city's named buildings (cities/<id>/bake/skyline.json): the ones people look for, each with a point inside it, a
verdict on its drawn shape (ok, look for colour only, reshape for hand-built) and the look matched to photos of it.

Each entry belongs to one drawn building: the footprint that holds its point or, failing that, the nearest within
15 m. An entry with no building fails the bake, so a building never ships without its look unnoticed."""
import os, shapely
from shapely.geometry import Point

VERDICTS = ('ok', 'look', 'reshape')
REACH = 15.0


class CatalogueError(ValueError):
    pass


def load_catalogue(src, looks, models, fwd, draft=False):
    """Entries from a skyline.json path or a list, checked against the looks (name to id) and the hand-built model
    names; positions in local metres through fwd(lon, lat). draft allows the verdict "tbd" while the list is made."""
    if isinstance(src, str): import json; src = json.load(open(src, encoding='utf8')) if os.path.exists(src) else []
    out, seen = [], set()
    for i, e in enumerate(src):
        name = e.get('name') or f'entry {i + 1}'
        if name in seen: raise CatalogueError(f'{name} is listed twice')
        seen.add(name)
        v = e.get('verdict')
        if v not in VERDICTS and not (draft and v == 'tbd'): raise CatalogueError(f'{name}: verdict {v!r} is not one of {", ".join(VERDICTS)}')
        if v == 'reshape' and name not in models: raise CatalogueError(f'{name}: verdict reshape but no hand-built model has that name')
        def look_id(k):
            if k is None: return None
            if k not in looks: raise CatalogueError(f'{name}: no look named {k!r}')
            return looks[k]
        x, n = (float(a) for a in fwd(e['lon'], e['lat']))
        parts = [(*(float(a) for a in fwd(lon, lat)), look_id(k)) for lat, lon, k in e.get('parts', [])]
        out.append(dict(name=name, x=x, n=n, verdict=v, look_id=look_id(e.get('look')), parts=parts))
    return out


def look_style(finish):
    """The style a building with a look is drawn in: its night lights and windows follow the style."""
    return 'glass' if finish == 'glass' else 'modern'


def piece_tint(tint, looks):
    """A hand-built piece's tint: a number as is, or a look's name as its id."""
    if isinstance(tint, str):
        if tint not in looks: raise CatalogueError(f'no look named {tint!r}')
        return looks[tint]
    return int(tint)


class Matcher:
    """Which entry each footprint (by index in `footprints`) belongs to. Entries outside `within`, the area being
    baked, and hand-built ones (they stand in for their building) are not matched."""
    def __init__(self, entries, footprints, within=None):
        self.of = {}
        tree = shapely.STRtree(footprints)
        for e in entries:
            p = Point(e['x'], e['n'])
            if e['verdict'] == 'reshape' or (within is not None and not within.contains(p)): continue
            hits = [int(k) for k in tree.query(p.buffer(REACH), predicate='intersects')]
            if not hits: raise CatalogueError(f'{e["name"]}: no building within {REACH:.0f} m of its point')
            k = min(hits, key=lambda k: footprints[k].distance(p))
            self.of[k] = e
    def entry_for(self, k):
        return self.of.get(k)
    def part(self, entry, geom):
        """The look id of the entry's part whose point lies in this part's outline, or None."""
        for x, n, lid in entry['parts'] if entry else []:
            if geom.buffer(0.5).contains(Point(x, n)): return lid
        return None
