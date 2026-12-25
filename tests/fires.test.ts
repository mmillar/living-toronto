import { describe, expect, it } from 'vitest';
import { boxesNear, nearestRoof } from '../web/src/engine/roofs.ts';
import { alarmIcon, aroundBuilding, blockAround, laneSpots, lineSpots, lotSpots, placeTrucks, bellPattern, fireIconSvg, FireWatch, ringOnSelect, inBuilding, parkHeading, parkTrucks, sprays, streamOf, truckKind } from '../web/src/live/fire-scene.ts';

/** a tile's building boxes as the bake packs them: x0, -z1, x1, -z0, base, top, name, in quarter metres from its centre */
const tile = (cx: number, cz: number, boxes: [number, number, number, number, number][]) => ({
  cx, cz, info: Int16Array.from(boxes.flatMap(([x0, z0, x1, z1, top]) => [x0 * 4, -z1 * 4, x1 * 4, -z0 * 4, 0, top * 4, 0])),
});

describe('the roof a fire is drawn on', () => {
  const t = tile(1000, 2000, [[10, 10, 20, 20, 12], [30, 10, 40, 20, 90], [-200, -200, 200, 200, 5]]);
  it('is the nearest building, with its centre and roof height', () => {
    expect(nearestRoof([t], 1000 + 15, 2000 + 5, 40)).toEqual({ x: 1015, z: 2015, top: 12, base: 0, box: [1010, 2010, 1020, 2020] });
  });
  it('is the tallest one near, for a highrise fire', () => {
    expect(nearestRoof([t], 1000 + 15, 2000 + 5, 40, true)).toEqual({ x: 1035, z: 2015, top: 90, base: 0, box: [1030, 2010, 1040, 2020] });
  });
  it('lists the footprints near a point, for checking many spots against', () => {
    expect(boxesNear([t], 1000 + 15, 2000 + 5, 30)).toEqual([[1010, 2010, 1020, 2020], [1030, 2010, 1040, 2020]]);
    expect(boxesNear([t], 1000 + 15, 2000 + 5, 10)).toEqual([[1010, 2010, 1020, 2020]]);
  });
  it('passes over very wide models and anything beyond reach', () => {
    expect(nearestRoof([t], 1000 + 15, 2000 - 100, 40)).toBeNull();
  });
});

describe('a fire on the map', () => {
  it('shows its alarm level on its icon, up to five', () => {
    expect([0, 1, 2, 5, 7].map(alarmIcon)).toEqual(['fire', 'fire1', 'fire2', 'fire5', 'fire5']);
  });

  it('goes on a roof only when the fire is in a building', () => {
    expect(['Highrise residential fire', 'Residential fire', 'Commercial fire'].map(inBuilding)).toEqual([true, true, true]);
    expect(['Grass/rubbish fire', 'Vehicle fire', 'Fire'].map(inBuilding)).toEqual([false, false, true]);
  });

  it('is drawn as an orange flame, with one alarm bell on it for each alarm, up to five', () => {
    const bells = (a: number) => (fireIconSvg(a).match(/class="bell"/g) ?? []).length;
    expect([0, 1, 2, 3, 5, 8].map(bells)).toEqual([0, 1, 2, 3, 5, 5]);
    const svg = fireIconSvg(2);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('class="flame"');
    // the badges sit on top of the flame: drawn after it
    expect(svg.indexOf('class="bell"')).toBeGreaterThan(svg.indexOf('class="flame"'));
  });

  it('draws each unit sent as its kind of truck, and leaves out the fireboats', () => {
    expect(['P146', 'A142', 'LA421', 'T331', 'R413', 'HZ145', 'HR332', 'S445', 'C14', 'CMD10', 'FB334', 'FB334B'].map(truckKind))
      .toEqual(['pumper', 'aerial', 'aerial', 'aerial', 'rescue', 'rescue', 'rescue', 'rescue', 'command', 'command', null, null]);
  });

  it('parks the trucks in two rows along the street, bumper to bumper, facing the way it runs', () => {
    const east = parkTrucks([9.6, 9.6, 11.5, 9.6, 5, 5], 90);
    expect(east).toHaveLength(6);
    for (const p of east) { expect(Math.abs(p.z)).toBeLessThanOrEqual(4); expect(p.heading).toBe(90); }
    const xs = [...new Set(east.map((p) => Math.round(p.x * 1000) / 1000))].sort((a, b) => a - b);
    expect(xs.length).toBe(3);
    // each row is as long as its longer truck, with 1.5 m between rows: 9.6, 11.5 and 5 m
    expect(xs[1] - xs[0]).toBeCloseTo(9.6 / 2 + 1.5 + 11.5 / 2, 2); expect(xs[2] - xs[1]).toBeCloseTo(11.5 / 2 + 1.5 + 5 / 2, 2);
    expect((xs[0] - 9.6 / 2) + (xs[2] + 5 / 2)).toBeCloseTo(0, 2);   // the line's two ends are as far from the fire
    const north = parkTrucks([9.6, 9.6], 0);
    for (const p of north) expect(Math.abs(p.x)).toBeLessThanOrEqual(4);
  });

  it('keeps the street\'s direction when the trucks fit, and turns them clear of buildings when they do not', () => {
    const L = Array(8).fill(9.6);
    expect(parkHeading(L, 30, () => false)).toBe(30);
    // a building fills everything north of 8 m south of the fire: lined up north-south most trucks would be in it
    const wall = (x: number, z: number) => z < -8;
    const h = parkHeading(L, 0, wall), clear = (d: number) => parkTrucks(L, d).every((p) => !wall(p.x, p.z));
    expect(clear(0)).toBe(false); expect(clear(h)).toBe(true);
    // and it is the smallest turn that clears them all
    for (let t = 15; t < Math.min(h, 360 - h); t += 15) { expect(clear(t)).toBe(false); expect(clear(360 - t)).toBe(false); }
    // nowhere is clear: the street's direction stands
    expect(parkHeading(L, 45, () => true)).toBe(45);
  });

  it('rings for a fire reported after the page opened, never for the ones already burning', () => {
    const w = new FireWatch(), f = (id: string, alarm = 0) => ({ id, alarm });
    expect(w.update([f('a'), f('b')])).toEqual([]);
    expect(w.update([f('a'), f('b'), f('c', 1)])).toEqual([f('c', 1)]);
    expect(w.update([f('c', 1)])).toEqual([]);
    expect(w.update([f('c', 1), f('a')])).toEqual([]);   // a fire seen before that drops out and comes back is not new
  });

  it('rings again when a fire goes up an alarm, but not when it comes down', () => {
    const w = new FireWatch(), f = (id: string, alarm: number) => ({ id, alarm });
    w.update([f('a', 1)]);
    expect(w.update([f('a', 2)])).toEqual([f('a', 2)]);
    expect(w.update([f('a', 2)])).toEqual([]);
    expect(w.update([f('a', 1)])).toEqual([]);
    expect(w.update([f('a', 2)])).toEqual([]);   // back up to a level it has already rung for
    expect(w.update([f('a', 3)])).toEqual([f('a', 3)]);
  });

  it('rings for a fire when it is selected, but not when the fire already selected is chosen again', () => {
    const fire = { id: 'toronto-fire:F1', kind: 'fire', props: { alarm: 2 } }, other = { id: 'x', kind: 'road-closure', props: {} };
    expect(ringOnSelect(null, fire)).toBe(2);
    expect(ringOnSelect('toronto-fire:F9', fire)).toBe(2);
    expect(ringOnSelect('toronto-fire:F1', fire)).toBeNull();
    expect(ringOnSelect(null, other)).toBeNull();
    expect(ringOnSelect(null, undefined)).toBeNull();
    expect(ringOnSelect(null, { ...fire, props: {} })).toBe(0);
  });

  it('rings once for each alarm, up to five, and a short ring below the first alarm', () => {
    const rings = (a: number) => bellPattern(a).length;
    expect([0, 1, 2, 3, 5, 9].map(rings)).toEqual([1, 1, 2, 3, 5, 5]);
    const [low] = bellPattern(0), [one] = bellPattern(1);
    expect(low.seconds).toBeLessThan(one.seconds);
    // short and quick: even five alarms are over within four seconds, and each ring lasts under a second
    const five = bellPattern(5), last = five[five.length - 1];
    expect(last.at + last.seconds).toBeLessThanOrEqual(4);
    for (const r of five) expect(r.seconds).toBeLessThan(1);
    const three = bellPattern(3);
    for (let i = 1; i < three.length; i++) expect(three[i].at).toBeGreaterThan(three[i - 1].at + three[i - 1].seconds);   // a pause between rings
  });
});

describe('the trucks at a fire in a building', () => {
  const box: [number, number, number, number] = [0, 0, 40, 20];   // 40 m east-west, 20 m north-south (z grows southward)
  const outside = (p: { x: number; z: number }) => Math.hypot(Math.max(box[0] - p.x, 0, p.x - box[2]), Math.max(box[1] - p.z, 0, p.z - box[3]));
  it('park around its walls, starting on the street side, each parallel to its wall', () => {
    const l = aroundBuilding(box, Array(6).fill(9.6), { x: 20, z: 40 }, () => false);
    expect(l).toHaveLength(6);
    for (const p of l) { expect(outside(p)).toBeGreaterThan(4.5); expect(outside(p)).toBeLessThan(9.5); }
    // the first is on the south (street) side, in the middle, running east-west
    expect(l[0].z).toBeGreaterThan(20); expect(Math.abs(l[0].x - 20)).toBeLessThan(1); expect(l[0].heading % 180).toBe(90);
    // along the north and south walls a truck runs east-west, along the east and west walls north-south
    for (const p of l) expect(p.heading % 180).toBe(Math.abs(p.z - 26.5) < 1e-6 || Math.abs(p.z + 6.5) < 1e-6 ? 90 : 0);
  });
  it('never park two trucks on top of each other, and form a second ring when the first is full', () => {
    const l = aroundBuilding([0, 0, 10, 10], Array(24).fill(9.6), { x: 5, z: 30 }, () => false);
    expect(l).toHaveLength(24);
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) expect(Math.hypot(l[i].x - l[j].x, l[i].z - l[j].z)).toBeGreaterThan(4);
    expect(Math.max(...l.map((p) => Math.hypot(Math.max(0 - p.x, 0, p.x - 10), Math.max(0 - p.z, 0, p.z - 10))))).toBeGreaterThan(10);
  });
  it('skip spots inside another building', () => {
    const l = aroundBuilding(box, Array(6).fill(9.6), { x: 20, z: 40 }, (x) => x > 30);
    expect(l).toHaveLength(6); for (const p of l) expect(p.x).toBeLessThanOrEqual(30);
  });
  it('have only the pumpers and aerials spraying water', () => {
    expect((['pumper', 'aerial', 'rescue', 'command'] as const).map(sprays)).toEqual([true, true, false, false]);
  });
  it('send a pumper\'s stream at the nearest wall, low, and an aerial\'s onto the roof', () => {
    const p = streamOf('pumper', { x: 20, y: 0, z: 26.5 }, box, 0, 60), a = streamOf('aerial', { x: 20, y: 0, z: 26.5 }, box, 0, 60);
    expect(p.to.z).toBeLessThanOrEqual(20); expect(p.to.z).toBeGreaterThan(17); expect(p.to.x).toBeCloseTo(20, 5);   // just in from the south wall expect(p.to.y).toBeLessThanOrEqual(10); expect(p.from.y).toBeGreaterThan(2.5);
    expect(a.to.y).toBe(35);   // as high as a ladder reaches, the roof being higher
    expect(streamOf('aerial', { x: 20, y: 0, z: 26.5 }, box, 0, 18).to.y).toBe(18);
    // the arc rises above both ends
    for (const s of [p, a]) expect(s.via.y).toBeGreaterThan(Math.max(s.from.y, s.to.y));
  });
});

describe('the streets round a burning building', () => {
  // four long streets making a 100 m block round the building, centred on it (z grows southward)
  const square: [number, number][][] = [[[-200, -50], [200, -50]], [[-200, 50], [200, 50]], [[-50, -200], [-50, 200]], [[50, -200], [50, 200]]];
  it('make a polygon whose edges run along the streets', () => {
    const b = blockAround({ x: 0, z: 0 }, square);
    expect(b.pts.length).toBeGreaterThan(30);
    for (const [x, z] of b.pts) expect(Math.max(Math.abs(x), Math.abs(z))).toBeCloseTo(50, 5);
    expect(b.open.every((o) => !o)).toBe(true);
  });
  it('leave the sides with no street open', () => {
    const b = blockAround({ x: 0, z: 0 }, [square[1], square[3]]);   // streets only to the south and east
    expect(b.open.some((o) => o)).toBe(true);
    b.pts.forEach(([x, z], i) => { if (!b.open[i]) expect(Math.max(x, z)).toBeCloseTo(50, 5); });
  });
  it('fill the lane on the building\'s side first, from the fire\'s street, each truck along its street', () => {
    const l = aroundLanes(blockAround({ x: 0, z: 0 }, square), 6);
    expect(l).toHaveLength(6);
    for (const p of l) { expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeCloseTo(46.8, 0); expect(p.heading % 90).toBeCloseTo(0, 5); }
  });
  it('fill the far lane when the near one is full, and never put a truck on an open side or in a building', () => {
    const b = blockAround({ x: 0, z: 0 }, square), l = aroundLanes(b, 40);   // the near lane holds about 30
    expect(l).toHaveLength(40);
    expect(l.some((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) > 52)).toBe(true);
    noOverlap(l);
    const half = blockAround({ x: 0, z: 0 }, [square[1], square[3]]), h = placeTrucks(Array(6).fill({ len: 9.6 }), laneSpots(half, (x) => x > 40 && x < 60), BOX);
    for (const p of h) { expect(Math.max(p!.x, p!.z)).toBeGreaterThan(40); expect(p!.x > 40 && p!.x < 60).toBe(false); }
  });
});

describe('the spots off the street', () => {
  it('in a parking lot are inside it, lined up with its long side', () => {
    const lot: [number, number][] = [[0, 0], [30, 0], [30, 12], [0, 12]], sp = lotSpots(lot, () => false);
    expect(sp.length).toBeGreaterThan(4);
    for (const p of sp) { expect(p.x).toBeGreaterThan(5); expect(p.x).toBeLessThan(25); expect(p.z).toBeGreaterThan(0); expect(p.z).toBeLessThan(12); expect(p.heading % 180).toBe(90); }
  });
  it('along an alley or driveway follow it, and leave room at its ends', () => {
    const sp = lineSpots([[0, 0], [0, 40]], () => false);
    for (const p of sp) { expect(p.x).toBe(0); expect(p.z).toBeGreaterThanOrEqual(5.75); expect(p.z).toBeLessThanOrEqual(34.25); expect(p.heading % 180).toBe(0); }   // half the longest truck (11.5 m) from each end
  });
  it('beside the building are taken before the street across from it, the spraying trucks first', () => {
    const lot = lotSpots([[0, 22], [30, 22], [30, 34], [0, 34]], () => false), street = lineSpots([[-100, 60], [100, 60]], () => false);
    const got = placeTrucks([{ len: 5 }, { len: 9.6, first: true }], [...street, ...lot], BOX);
    expect(got[1]!.z).toBeLessThan(34);   // the pumper in the lot beside the building
    noOverlap(got.map((p) => p!));
  });
});
const BOX: [number, number, number, number] = [-20, -20, 20, 20];
const noOverlap = (l: { x: number; z: number }[]) => { for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) expect(Math.hypot(l[i].x - l[j].x, l[i].z - l[j].z)).toBeGreaterThan(2.5); };
const aroundLanes = (b: ReturnType<typeof blockAround>, n: number) => placeTrucks(Array(n).fill({ len: 9.6 }), laneSpots(b, () => false), BOX).map((p) => p!);
