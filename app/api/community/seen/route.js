export const dynamic = 'force-dynamic';

import { kv } from '../../../../lib/kv';
import { auth } from '../../../../auth';
import { communityList, seenKey, solvedKey } from '../../../../lib/community';

// Az "Új!" jelzés bejelentkezett felhasználónál a szerveren tárolja, meddig látta már a közösségi
// titkosírásokat (így kijelentkezés / másik eszköz után sem jelenik meg újra feleslegesen).
// GET: { seenAt, latestAt, newCount } - POST: a mostani legfrissebbig látottnak jelöli.
async function latest() {
  return (await communityList()).reduce((mx, s) => Math.max(mx, Date.parse(s.createdAt) || 0), 0);
}

// newCount: hány olyan közösségi titkosírás van, amit a felhasználó még nem látott (a legutóbbi
// listanézete után érkezett), nem fejtett meg, és nem ő küldött be (ez jelzi az „Új!”-at).
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return Response.json({ error: 'unauthenticated' }, { status: 401 });
  const uid = session.user.id;
  const email = String(session.user.email || '').toLowerCase();
  const seenAt = Number(await kv.raw().get(seenKey(uid))) || 0;
  const list = await communityList();
  const latestAt = list.reduce((mx, s) => Math.max(mx, Date.parse(s.createdAt) || 0), 0);
  const fresh = list.filter((s) => (Date.parse(s.createdAt) || 0) > seenAt && String(s.submitterEmail || '').toLowerCase() !== email);
  let newCount = 0;
  if (fresh.length) {
    const p = kv.raw().pipeline();
    for (const s of fresh) p.hget(solvedKey(s.id), uid);
    const res = await p.exec();
    newCount = fresh.filter((_, i) => !res[i]?.[1]).length;
  }
  return Response.json({ seenAt, latestAt, newCount }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST() {
  const session = await auth();
  if (!session?.user?.id) return Response.json({ error: 'unauthenticated' }, { status: 401 });
  const l = await latest();
  const r = kv.raw();
  const prev = Number(await r.get(seenKey(session.user.id))) || 0;
  if (l > prev) await r.set(seenKey(session.user.id), String(l));
  return Response.json({ ok: true, seenAt: Math.max(l, prev) });
}
