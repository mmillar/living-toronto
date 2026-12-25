/**
 * A police call's icon: a badge whose detail tells how serious its category is (1 the most, 5 the least), so the
 * map says how serious without saying what. Category 5 is a plain navy shield; each step up adds a part: a silver rim,
 * a star in the middle, a banner across the top, and for the most serious a crown of points with rivets, in gold.
 */
export function policeBadgeSvg(category: number): string {
  const c = Math.max(1, Math.min(5, Math.round(category))), ink = '#1f1f1f', silver = '#cfd4dc', gold = '#e0b43c', metal = c === 1 ? gold : silver;
  const shield = 'M32 8 52 15C52 41 45 57 32 67 19 57 12 41 12 15Z', parts: string[] = [];
  if (c <= 4) parts.push(`<path class="detail" d="M32 12.5 47.5 18C47.5 39.5 42 53 32 61.5 22 53 16.5 39.5 16.5 18Z" fill="none" stroke="${silver}" stroke-width="2.2"/>`);
  if (c <= 3) { const star = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 4.6 : 11, a = (i * Math.PI) / 5 - Math.PI / 2; return `${(32 + r * Math.cos(a)).toFixed(1)} ${(40 + r * Math.sin(a)).toFixed(1)}`; }).join(' '); parts.push(`<path class="detail" d="M${star}Z" fill="${metal}" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/>`); }
  if (c <= 2) parts.push(`<g class="detail"><path d="M17 21.5h30l-2.5 4.5 2.5 4.5H17l2.5-4.5z" fill="${silver}" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/><path d="M23 26h18" stroke="#1d2f55" stroke-width="1.6" stroke-linecap="round"/></g>`);
  if (c === 1) parts.push(`<g class="detail" fill="${gold}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"><path d="M22 9.5 24.5 2 27.5 7.5 32 0.5 36.5 7.5 39.5 2 42 9.5 32 6z"/><circle cx="19.5" cy="17" r="1.6"/><circle cx="44.5" cy="17" r="1.6"/><circle cx="32" cy="59" r="1.6"/></g>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 -2 56 72" width="${(56 * 0.95).toFixed(0)}" height="${(72 * 0.95).toFixed(0)}"><path class="shield" d="${shield}" fill="#1d2f55" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>${parts.join('')}</svg>`;
}
