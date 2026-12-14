export const dynamic = 'force-dynamic';

import { auth } from '../../../../auth';
import { isLimited, tooMany } from '../../../../lib/rateLimit';
import { readJson } from '../../../../lib/validate';
import { pushUserNotification, userNotifications } from '../../../../lib/userNotifications';
import { FEEDBACK_MAX, cleanFeedbackText, senderName } from '../../../../lib/feedback';

// Válasz egy visszajelzésre (vagy egy válaszra) a profilból: { id, text }. Az id a saját személyes
// értesítésé, amelynek van küldője; a válasz annak a küldőnek megy személyes értesítésként, a
// válaszoló felhasználónevével (és ő is válaszolhat rá). Az e-mail-címek nem látszanak.
export async function POST(req) {
  const session = await auth();
  if (!session?.user?.email) return Response.json({ error: 'unauthenticated' }, { status: 401 });
  if (!session.user.verified) return Response.json({ error: 'unverified', message: 'A válaszhoz erősítsd meg az e-mail-címedet.' }, { status: 403 });
  if (await isLimited('notif:reply', session.user.id || session.user.email, 30, 3600)) return tooMany(3600);
  const body = (await readJson(req, 4000)) || {};
  const id = String(body.id || '');
  const orig = (await userNotifications(session.user.email)).find((n) => n.id === id);
  if (!orig?.from?.email) return Response.json({ error: 'not-found', message: 'Erre az értesítésre nem lehet válaszolni.' }, { status: 404 });
  const text = cleanFeedbackText(body.text);
  if (text.length < 1) return Response.json({ error: 'too-short', message: 'Írj valamit a válaszba.' }, { status: 400 });
  if (Array.from(text).length > FEEDBACK_MAX) return Response.json({ error: 'too-long', message: `Legfeljebb ${FEEDBACK_MAX} karakter lehet.` }, { status: 400 });
  const me = senderName(session.user);
  const ok = await pushUserNotification(orig.from.email, {
    text: `${me} válaszolt neked: ${text}`,
    href: orig.href || '',
    ref: orig.ref || null,
    from: { email: session.user.email, name: me },
  });
  if (!ok) return Response.json({ error: 'store-failed', message: 'Nem sikerült elküldeni, próbáld újra később.' }, { status: 500 });
  return Response.json({ ok: true });
}
