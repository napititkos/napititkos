export const dynamic = 'force-dynamic';

import { auth } from '../../../../auth';
import { userNotifications } from '../../../../lib/userNotifications';

// A bejelentkezett felhasználó személyes értesítései (pl. elfogadott beküldés). Személyes
// adat: sem a CDN, sem a böngésző nem tárolhatja.
export async function GET() {
  const session = await auth();
  if (!session?.user?.email) return Response.json({ notifications: [] }, { status: 401, headers: { 'Cache-Control': 'private, no-store' } });
  const list = await userNotifications(session.user.email);
  return Response.json(
    // a küldő e-mail-címe nem megy ki: csak a neve, és hogy lehet-e neki válaszolni
    { notifications: list.map(({ id, text, ts, href, from }) => ({ id, text, ts, href: href && href.startsWith('/') ? href : '', ...(from?.email ? { canReply: true, fromName: from.name || '' } : {}) })) },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}
