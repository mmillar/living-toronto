/**
 * living-toronto.verto.ca: verto.ca is in another Cloudflare account from the site's Worker, so this Worker passes each
 * request on to it (ORIGIN), with the shared key and the visitor's address as Cloudflare saw it.
 */
interface Env { FORWARD_KEY: string; ORIGIN: string }

export default {
  async fetch(req: Request, env: Env, _ctx?: unknown, send: (r: Request) => Promise<Response> = (r) => fetch(r)): Promise<Response> {
    const u = new URL(req.url), h = new Headers(req.headers);
    h.set('x-forward-key', env.FORWARD_KEY); h.set('x-visitor-ip', req.headers.get('cf-connecting-ip') ?? ''); h.set('x-visitor-host', u.host);
    return send(new Request(env.ORIGIN + u.pathname + u.search, { method: req.method, headers: h, body: req.body, redirect: 'manual' }));
  },
};
