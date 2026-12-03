export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { cronAuthorized } from '../../../../../lib/social';
import { freshAccessToken } from '../../../../../lib/tiktok';

// A renderelőnek (GitHub Actions): friss TikTok hozzáférési token a heti videó feltöltéséhez.
// Csak a CRON_SECRET-tel érhető el; a frissítő token soha nem hagyja el a szervert.
const noStore = { 'Cache-Control': 'no-store' };

export async function GET(req) {
  if (!process.env.CRON_SECRET) return Response.json({ error: 'not-configured' }, { status: 503 });
  if (!cronAuthorized(req)) return Response.json({ error: 'unauthorized' }, { status: 401 });
  try {
    const st = await freshAccessToken();
    return Response.json({ accessToken: st.accessToken, openId: st.openId, expiresAt: st.expiresAt }, { headers: noStore });
  } catch (err) {
    const status = err.code === 'not-connected' ? 409 : err.code === 'busy' ? 503 : 502;
    return Response.json({ error: err.code || 'error', message: err.message }, { status, headers: noStore });
  }
}
