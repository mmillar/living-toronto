import { describe, expect, it } from 'vitest';
import origin from '../deploy/worker/index.ts';
import forward from '../deploy/forward/index.ts';

const KEY = 'k'.repeat(32);
type Seen = { url: string; headers: Headers; method: string };
const app = () => { const seen: Seen[] = []; return { seen, env: { APP: { fetch: async (r: Request) => { seen.push({ url: r.url, headers: r.headers, method: r.method }); return new Response('ok'); } }, FORWARD_KEY: KEY } }; };

describe('the site Worker on workers.dev', () => {
  it('sends anyone who comes to the old address on to living-toronto.verto.ca, keeping the path', async () => {
    const { env, seen } = app();
    const r = await origin.fetch(new Request('https://living-toronto.verto-health-clone.workers.dev/about?x=1', { headers: { 'cf-connecting-ip': '1.2.3.4' } }), env);
    expect(r.status).toBe(308);
    expect(r.headers.get('location')).toBe('https://living-toronto.verto.ca/about?x=1');
    expect(seen).toEqual([]);
  });

  it('serves requests passed on by the verto.ca Worker, as from the real visitor and host', async () => {
    const { env, seen } = app();
    const r = await origin.fetch(new Request('https://living-toronto.verto-health-clone.workers.dev/api/health', { headers: { 'cf-connecting-ip': '9.9.9.9', 'x-forward-key': KEY, 'x-visitor-ip': '1.2.3.4', 'x-visitor-host': 'living-toronto.verto.ca' } }), env);
    expect(r.status).toBe(200);
    expect(seen[0].url).toBe('http://app:8787/api/health');
    expect(seen[0].headers.get('cf-connecting-ip')).toBe('1.2.3.4');
    expect(seen[0].headers.get('x-forwarded-host')).toBe('living-toronto.verto.ca');
    expect(seen[0].headers.get('x-forward-key')).toBeNull();
  });

  it('does not believe a wrong key: the request is sent to verto.ca like any other', async () => {
    const { env, seen } = app();
    const r = await origin.fetch(new Request('https://living-toronto.verto-health-clone.workers.dev/', { headers: { 'x-forward-key': 'wrong', 'x-visitor-ip': '1.2.3.4' } }), env);
    expect(r.status).toBe(308); expect(seen).toEqual([]);
  });
});

describe('the forwarding Worker on living-toronto.verto.ca', () => {
  it('passes the request to the site with the key, the visitor and the host', async () => {
    const seen: Request[] = [];
    const r = await forward.fetch(new Request('https://living-toronto.verto.ca/api/stream?v=2', { headers: { 'cf-connecting-ip': '1.2.3.4', 'x-visitor-ip': '6.6.6.6' } }),
      { FORWARD_KEY: KEY, ORIGIN: 'https://living-toronto.verto-health-clone.workers.dev' }, undefined, async (q: Request) => { seen.push(q); return new Response('ok'); });
    expect(r.status).toBe(200);
    expect(seen[0].url).toBe('https://living-toronto.verto-health-clone.workers.dev/api/stream?v=2');
    expect(seen[0].headers.get('x-forward-key')).toBe(KEY);
    expect(seen[0].headers.get('x-visitor-ip')).toBe('1.2.3.4');   // Cloudflare's, not the visitor's own claim
    expect(seen[0].headers.get('x-visitor-host')).toBe('living-toronto.verto.ca');
  });
});
