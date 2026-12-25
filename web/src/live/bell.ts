import { bellPattern } from './fire-scene.ts';

/**
 * A fire alarm bell, made in the browser (no sound file to license): a hammer striking a bell about twenty-six times a
 * second, the way an electric alarm bell rings, once for each alarm the fire has reached (bellPattern), when a fire is selected. Browsers allow sound only after the visitor has
 * clicked or typed on the page, so until then the bell stays silent.
 */
let ctx: AudioContext | null = null, last: GainNode | null = null;
const wake = () => { try { ctx ??= new AudioContext(); void ctx.resume(); } catch { /* no audio here */ } };
for (const e of ['pointerdown', 'keydown']) addEventListener(e, wake, { passive: true });

export function ringBell(alarm: number, volume = 0.18) {
  if (!ctx || ctx.state !== 'running') return;
  // a new ring cuts off the one still sounding, so stepping quickly through fires does not pile bells up
  if (last) { const l = last; l.gain.setTargetAtTime(0, ctx.currentTime, 0.03); setTimeout(() => l.disconnect(), 300); }
  const rings = bellPattern(alarm), end = Math.max(...rings.map((r) => r.at + r.seconds)), t0 = ctx.currentTime + 0.05, out = ctx.createGain(); out.gain.value = volume; out.connect(ctx.destination); last = out;
  const strike = ctx.createGain(); strike.gain.value = 0; strike.connect(out);
  // a bell's partials: the strike tone and its inharmonic overtones
  for (const [f, a] of [[1180, 1], [2290, 0.5], [3420, 0.32], [5130, 0.16]] as const) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.value = a; o.connect(g); g.connect(strike); o.start(t0); o.stop(t0 + end + 0.5);
  }
  const rate = 26;
  for (const r of rings) {
    for (let t = 0; t < r.seconds; t += 1 / rate) { strike.gain.setValueAtTime(1, t0 + r.at + t); strike.gain.setTargetAtTime(0.2, t0 + r.at + t + 0.002, 0.014); }
    strike.gain.setTargetAtTime(0, t0 + r.at + r.seconds, 0.06);
  }
  setTimeout(() => { out.disconnect(); if (last === out) last = null; }, (end + 1) * 1000);
}
