export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { cronAuthorized } from '../../../../lib/social';
import { getSiteUrl } from '../../../../lib/siteUrl';
import { lockReel, markReelPosted, reelData } from '../../../../lib/reel';

// A heti összesítő videó (Reels) adatai a GitHub Actions renderelőjének (scripts/reel/post.mjs).
// Csak a CRON_SECRET-tel ("Authorization: Bearer ...") érhető el, mert a megfejtéseket is tartalmazza.
// GET ?from=YYYY-MM-DD (hétfő, opcionális; alapból az előző teljes hét) &dry=1 (a témát nem osztja ki)
// POST { action: 'claim' | 'release', ... } - a platform lefoglalása a feltöltés előtt (dupla posztolás ellen).
// POST { from, platform: 'fb' | 'ig', id } - a kiment poszt azonosítójának rögzítése.
const noStore = { 'Cache-Control': 'no-store' };

export async function GET(req) {
  if (!process.env.CRON_SECRET) return Response.json({ error: 'not-configured' }, { status: 503 });
  if (!cronAuthorized(req)) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const data = await reelData({ siteUrl: getSiteUrl(), from: q.get('from') || '', dry: q.get('dry') === '1' });
  if (data.error) return Response.json(data, { status: 400, headers: noStore });
  return Response.json(data, { headers: noStore });
}

export async function POST(req) {
  if (!process.env.CRON_SECRET) return Response.json({ error: 'not-configured' }, { status: 503 });
  if (!cronAuthorized(req)) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  // a platform lefoglalása (409, ha egy korábbi futás már lefoglalta vagy kiment) vagy feloldása
  if (body?.action === 'claim' || body?.action === 'release') {
    const r = await lockReel({ from: body?.from, platform: body?.platform, action: body.action });
    if (r === null) return Response.json({ error: 'bad-request' }, { status: 400, headers: noStore });
    return Response.json({ ok: r }, { status: r ? 200 : 409, headers: noStore });
  }
  const ok = await markReelPosted({ from: body?.from, platform: body?.platform, id: body?.id, url: body?.url ?? undefined, music: body?.music ?? undefined });
  return Response.json({ ok }, { status: ok ? 200 : 400, headers: noStore });
}
