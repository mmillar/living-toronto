import { describe, expect, it } from 'vitest';
import site from '../deploy/worker/index.ts';

describe('the old workers.dev address', () => {
  it('sends everyone on to living-toronto.verto.ca, keeping the path and query', async () => {
    const r = await site.fetch(new Request('https://living-toronto.verto-health-clone.workers.dev/about?x=1'));
    expect(r.status).toBe(308);
    expect(r.headers.get('location')).toBe('https://living-toronto.verto.ca/about?x=1');
  });
  it('passes nothing through, whatever headers a request carries', async () => {
    const r = await site.fetch(new Request('https://living-toronto.verto-health-clone.workers.dev/api/health', { headers: { 'x-forward-key': 'k'.repeat(32), 'x-visitor-ip': '1.2.3.4' } }));
    expect(r.status).toBe(308);
    expect(r.headers.get('location')).toBe('https://living-toronto.verto.ca/api/health');
  });
});
