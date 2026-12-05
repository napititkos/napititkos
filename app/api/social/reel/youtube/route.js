export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { cronAuthorized } from '../../../../../lib/social';
import { ytFreshAccessToken } from '../../../../../lib/youtube';

// A feltöltőnek (GitHub Actions): friss YouTube hozzáférési token. Csak a CRON_SECRET-tel; a
// frissítő token soha nem hagyja el a szervert.
const noStore = { 'Cache-Control': 'no-store' };

export async function GET(req) {
  if (!process.env.CRON_SECRET) return Response.json({ error: 'not-configured' }, { status: 503 });
  if (!cronAuthorized(req)) return Response.json({ error: 'unauthorized' }, { status: 401 });
  try {
    const st = await ytFreshAccessToken();
    return Response.json({ accessToken: st.accessToken, expiresAt: st.expiresAt }, { headers: noStore });
  } catch (err) {
    const status = err.code === 'not-connected' ? 409 : err.code === 'busy' ? 503 : 502;
    return Response.json({ error: err.code || 'error', message: err.message }, { status, headers: noStore });
  }
}
