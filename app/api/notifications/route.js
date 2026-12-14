export const dynamic = 'force-dynamic';

import { kv } from '../../../lib/kv';
import { freshNotifications } from '../../../lib/notifRetention';

// Az admin által kiírt értesítések (legújabb elöl). Mindenkinek ugyanaz. A lejártak (1 hónap, a
// heti Mini értesítése 1 hét, illetve az új Mini megjelenéséig) nem jönnek.
export async function GET() {
  const list = freshNotifications((await kv.get('notifications:list')) || []);
  return Response.json(
    { notifications: list.slice(0, 20).map(({ id, text, ts, href, linkText }) => ({ id, text, ts, ...(href ? { href, linkText: linkText || '' } : {}) })) },
    { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' } }
  );
}
