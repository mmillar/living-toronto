/**
 * Living Toronto on workers.dev: every request goes to the server through a private Cloudflare Tunnel (a Workers VPC
 * service), so the server keeps no open ports and needs no domain of its own. The visitor's address is passed on, so
 * the server's per-visitor limits (TRUST_PROXY=cloudflare) still see who is asking.
 */
interface Env { APP: { fetch: (r: Request) => Promise<Response> } }

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const u = new URL(req.url), h = new Headers(req.headers);
    h.set('cf-connecting-ip', req.headers.get('cf-connecting-ip') ?? ''); h.set('x-forwarded-proto', 'https'); h.set('x-forwarded-host', u.host);
    return env.APP.fetch(new Request('http://app:8787' + u.pathname + u.search, { method: req.method, headers: h, body: req.body, redirect: 'manual' }));
  },
};
