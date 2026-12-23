/**
 * The old workers.dev address. The site is served at living-toronto.verto.ca, through a Cloudflare Tunnel in the account
 * that holds verto.ca, so no Worker sits in front of it; this one only sends visitors of the old address there.
 * Deploy:  npx wrangler deploy --config deploy/worker/wrangler.jsonc
 */
export const HOME = 'https://living-toronto.verto.ca';
export default {
  async fetch(req: Request): Promise<Response> { const u = new URL(req.url); return Response.redirect(HOME + u.pathname + u.search, 308); },
};
