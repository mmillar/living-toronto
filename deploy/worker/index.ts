/**
 * Living Toronto's Worker on workers.dev: every request goes to the server through a private Cloudflare Tunnel (a Workers
 * VPC service), so the server keeps no open ports and needs no domain of its own. The site lives at
 * living-toronto.verto.ca, whose Worker (deploy/forward) passes requests here with a shared key and the visitor's address;
 * anyone else is sent on to that address. The visitor's address goes on to the server, so its per-visitor limits
 * (TRUST_PROXY=cloudflare) still see who is asking.
 */
interface Env { APP: { fetch: (r: Request) => Promise<Response> }; FORWARD_KEY: string }
export const HOME = 'https://living-toronto.verto.ca';

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const u = new URL(req.url), h = new Headers(req.headers);
    if (!env.FORWARD_KEY || h.get('x-forward-key') !== env.FORWARD_KEY) return Response.redirect(HOME + u.pathname + u.search, 308);
    h.set('cf-connecting-ip', h.get('x-visitor-ip') ?? ''); h.set('x-forwarded-proto', 'https'); h.set('x-forwarded-host', h.get('x-visitor-host') ?? u.host);
    for (const k of ['x-forward-key', 'x-visitor-ip', 'x-visitor-host']) h.delete(k);
    return env.APP.fetch(new Request('http://app:8787' + u.pathname + u.search, { method: req.method, headers: h, body: req.body, redirect: 'manual' }));
  },
};
