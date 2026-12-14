export const dynamic = 'force-dynamic';

import { auth } from '../../../../../auth';
import { communityList } from '../../../../../lib/community';
import { isLimited, tooMany } from '../../../../../lib/rateLimit';
import { readJson } from '../../../../../lib/validate';
import { pushUserNotification, shortClue } from '../../../../../lib/userNotifications';
import { FEEDBACK_MAX, cleanFeedbackText, senderName } from '../../../../../lib/feedback';

// Visszajelzés egy közösségi Titkosíráshoz: a beküldő személyes értesítésként kapja meg (a
// csengőnél és a profiljánál), a küldő felhasználónevével; a profilján válaszolhat is rá.
// Bejelentkezve, megerősített fiókkal; a saját rejtvényre nem. A szöveg 3-400 karakter.

export async function POST(req, { params }) {
  const { id } = await params;
  const session = await auth();
  if (!session?.user?.id) return Response.json({ error: 'unauthenticated' }, { status: 401 });
  if (!session.user.verified) return Response.json({ error: 'unverified', message: 'A visszajelzéshez erősítsd meg az e-mail-címedet.' }, { status: 403 });
  if (await isLimited('community:feedback', session.user.id, 20, 3600)) return tooMany(3600);
  const sub = (await communityList()).find((x) => x.id === id);
  if (!sub) return Response.json({ error: 'not-found' }, { status: 404 });
  const ownerEmail = String(sub.submitterEmail || '');
  if (ownerEmail.toLowerCase() === String(session.user.email || '').toLowerCase()) return Response.json({ error: 'own', message: 'A saját Titkosírásodra nem küldhetsz visszajelzést.' }, { status: 403 });
  if (!ownerEmail) return Response.json({ error: 'no-owner', message: 'Ennek a Titkosírásnak nincs elérhető beküldője.' }, { status: 409 });
  const body = (await readJson(req, 4000)) || {};
  const text = cleanFeedbackText(body.text);
  if (text.length < 3) return Response.json({ error: 'too-short', message: 'Írj legalább néhány szót.' }, { status: 400 });
  if (Array.from(text).length > FEEDBACK_MAX) return Response.json({ error: 'too-long', message: `Legfeljebb ${FEEDBACK_MAX} karakter lehet.` }, { status: 400 });
  // egy rejtvényre naponta legfeljebb 3 (csak az érvényes küldések számítanak)
  if (await isLimited('community:feedback1', `${session.user.id}:${id}`, 3, 24 * 3600)) return tooMany(24 * 3600);
  const ok = await pushUserNotification(ownerEmail, {
    text: `${senderName(session.user)} visszajelzést küldött a Titkosírásodhoz („${shortClue(sub.clue)}”): ${text}`,
    href: `/kozossegi?r=${encodeURIComponent(id)}`,
    ref: { type: 'community', id },
    from: { email: session.user.email, name: senderName(session.user) },
  });
  if (!ok) return Response.json({ error: 'store-failed', message: 'Nem sikerült elküldeni, próbáld újra később.' }, { status: 500 });
  return Response.json({ ok: true });
}
