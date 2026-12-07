export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { cronAuthorized } from '../../../../lib/social';
import { getSiteUrl } from '../../../../lib/siteUrl';
import { lockDailyReel, dailyReelData, markDailyReelPosted } from '../../../../lib/dailyReel';

// A napi titkosírás rövid videójának adatai a GitHub Actions renderelőjének
// (scripts/reel/post.mjs --napi). Csak a CRON_SECRET-tel érhető el. A megfejtés nincs benne.
// GET ?date=YYYY-MM-DD (opcionális, alapból a mai nap; jövőbeli nem kérhető)
// POST { action: 'claim' | 'release', ... } - a platform lefoglalása a feltöltés előtt (dupla posztolás ellen).
// POST { date, platform, id, url?, music? } - a kiment poszt rögzítése.
const noStore = { 'Cache-Control': 'no-store' };

export async function GET(req) {
  if (!process.env.CRON_SECRET) return Response.json({ error: 'not-configured' }, { status: 503 });
  if (!cronAuthorized(req)) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const data = await dailyReelData({ siteUrl: getSiteUrl(), date: q.get('date') || '' });
  if (data.error) return Response.json(data, { status: 400, headers: noStore });
  return Response.json(data, { headers: noStore });
}

export async function POST(req) {
  if (!process.env.CRON_SECRET) return Response.json({ error: 'not-configured' }, { status: 503 });
  if (!cronAuthorized(req)) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  // a platform lefoglalása (409, ha egy korábbi futás már lefoglalta vagy kiment) vagy feloldása
  if (body?.action === 'claim' || body?.action === 'release') {
    const r = await lockDailyReel({ date: body?.date, platform: body?.platform, action: body.action });
    if (r === null) return Response.json({ error: 'bad-request' }, { status: 400, headers: noStore });
    return Response.json({ ok: r }, { status: r ? 200 : 409, headers: noStore });
  }
  const ok = await markDailyReelPosted({ date: body?.date, platform: body?.platform, id: body?.id, url: body?.url ?? undefined, music: body?.music ?? undefined });
  return Response.json({ ok }, { status: ok ? 200 : 400, headers: noStore });
}
