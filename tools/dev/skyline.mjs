// Skyline review harness (docs/superpowers/plans/2026-12-23-recognisable-skyline.md), with the dev server up:
//   node tools/dev/skyline.mjs <batch> <before|after>   renders of each catalogue building in the batch, by day and night
//   node tools/dev/skyline.mjs sheet <batch>             shots/skyline/<batch>/sheet.html: web photos beside the renders
//   node tools/dev/skyline.mjs perf [--gate]             frame time and triangles at three fixed views, high and low tier
// The sheet links the photos from the web (never copied); it is a local review page and never ships.
import { launch } from './browser.mjs'; import { mkdirSync, writeFileSync, readFileSync, appendFileSync, existsSync } from 'node:fs';
const url = 'http://localhost:5173/', [cmd, arg, flag] = process.argv.slice(2), dir = (b) => `shots/skyline/${b}`;
const meta = JSON.parse(readFileSync('web/public/city/meta.json', 'utf8')), cat = JSON.parse(readFileSync('cities/toronto/bake/skyline.json', 'utf8'));
const xz = (lat, lon) => [(lon - meta.lon0) * meta.mLon, -(lat - meta.lat0) * meta.mLat];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function page(q, extra = []) {
  const b = await launch(1600, 900, extra), ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }), p = await ctx.newPage();
  await p.addInitScript(() => localStorage.setItem('lb.met', 'true'));
  await p.goto(url, { waitUntil: 'commit' }); await p.waitForFunction(() => window.lb?.app && !document.querySelector('.boot'), null, { timeout: 90000 });
  if (q) await p.evaluate((q) => lb.e.setQuality(q), q); await p.waitForTimeout(3000);
  return { b, p };
}
async function pose(p, [x, z, dist, az, tilt], hour) {
  await p.evaluate(({ x, z, dist, az, tilt, hour }) => { lb.e.rig.follow = null; lb.e.rig.snap({ x, z, dist, az, tilt }); lb.clock.setLight(hour); document.getElementById('ui').style.opacity = 0; lb.labels.on = false; lb.world.group.visible = false; }, { x, z, dist, az, tilt, hour });
  await p.waitForTimeout(1200); await p.waitForFunction(() => lb.e.city.pending === 0 && lb.e.city.stats().queue === 0, null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(2500);
}
// by day from the south-west (looking north-east) and close from the south-east, and at night from the south-west
const VIEWS = [['day-sw', 900, 45, 20, 13], ['day-se', 350, 315, 12, 13], ['night', 900, 45, 20, 21.5]];

if (cmd === 'perf') {
  const at = (lat, lon) => xz(lat, lon);
  const P = [['lake', [260, -400, 4300, 58, 24]], ['bay-street', [...at(43.6455, -79.3797), 400, 0, 12]], ['mississauga', [...at(43.5932, -79.642), 2000, 0, 20]]];
  const row = { t: new Date().toISOString(), views: {} };
  for (const tier of ['high', 'low']) {
    const { b, p } = await page(tier, ['--disable-frame-rate-limit', '--disable-gpu-vsync']);
    for (const [name, ps] of P) {
      await pose(p, ps, 13);
      const s = await p.evaluate(async () => { const ms = [], tri = []; for (let i = 0; i < 50; i++) { await new Promise((r) => setTimeout(r, 200)); ms.push(lb.e.frameMs); tri.push(lb.e.r.info.render.triangles); } ms.sort((a, b) => a - b); tri.sort((a, b) => a - b); return { ms: +ms[25].toFixed(2), tris: tri[25], calls: lb.e.r.info.render.calls }; });
      row.views[`${name}/${tier}`] = s; console.log(name, tier, JSON.stringify(s));
    }
    await b.close();
  }
  mkdirSync('shots/skyline', { recursive: true }); const f = 'shots/skyline/perf.txt';
  const base = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8').split('\n')[0]) : null; appendFileSync(f, JSON.stringify(row) + '\n');
  if (flag === '--gate' || arg === '--gate') {
    if (!base) { console.log('baseline written; nothing to compare'); process.exit(0); }
    const over = Object.entries(row.views).filter(([k, v]) => base.views[k] && (v.ms > base.views[k].ms * 1.05 || v.tris > base.views[k].tris * 1.1));
    for (const [k, v] of over) console.log('OVER', k, 'ms', base.views[k].ms, '->', v.ms, 'tris', base.views[k].tris, '->', v.tris);
    process.exit(over.length ? 1 : 0);
  }
} else if (cmd === 'sheet') {
  const list = cat.filter((e) => String(e.batch) === arg), img = (s) => `<img src="${s}" loading="lazy">`;
  const rows = list.map((e) => { const s = slug(e.name), r = (tag) => VIEWS.map(([v]) => `${s}-${tag}-${v}.png`).filter((f) => existsSync(`${dir(arg)}/${f}`)).map(img).join('');
    return `<section><h2>${e.name}</h2><p>${e.verdict ?? ''}${e.why ? ': ' + e.why : ''}${e.look ? ' · look ' + e.look : ''}</p><h3>Photos</h3><div>${(e.photos ?? e.refs ?? []).filter((u) => /\.(jpe?g|png|webp)(\?|$)/i.test(u)).map(img).join('')}</div><h3>Before</h3><div>${r('before')}</div><h3>After</h3><div>${r('after')}</div></section>`; }).join('');
  writeFileSync(`${dir(arg)}/sheet.html`, `<!doctype html><meta charset="utf-8"><title>Skyline batch ${arg}</title><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600&display=swap" rel="stylesheet"><style>body{font-family:Poppins,sans-serif;background:#111;color:#eee;margin:24px}section{margin-bottom:40px}div{display:flex;gap:8px;overflow-x:auto}img{height:260px;border-radius:4px}h2{font-weight:600;margin:0}h3{font-weight:400;color:#aaa;margin:10px 0 4px}</style><h1>Skyline batch ${arg}</h1>${rows}`);
  console.log(`${dir(arg)}/sheet.html`, list.length, 'buildings');
} else if (cmd && ['before', 'after'].includes(arg)) {
  const list = cat.filter((e) => String(e.batch) === cmd); mkdirSync(dir(cmd), { recursive: true });
  const { b, p } = await page();
  for (const e of list) {
    const [x, z] = xz(e.lat, e.lon), s = slug(e.name), h = e.height_m ?? 150;
    for (const [v, dist, az, tilt, hour] of VIEWS) {
      await pose(p, [x, z, Math.max(dist, h * (v === 'day-se' ? 2.2 : 4)), az, tilt], hour);
      const f = `${dir(cmd)}/${s}-${arg}-${v}.png`; await p.screenshot({ path: f }); console.log(f);
    }
  }
  await b.close();
} else console.log('usage: skyline.mjs <batch> <before|after> | sheet <batch> | perf [--gate]');
