export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { cronAuthorized } from '../../../../lib/social';
import { getSiteUrl } from '../../../../lib/siteUrl';
import { dailyReelData, markDailyReelPosted } from '../../../../lib/dailyReel';

// A napi titkosírás rövid videójának adatai a GitHub Actions renderelőjének
// (scripts/reel/post.mjs --napi). Csak a CRON_SECRET-tel érhető el. A megfejtés nincs benne.
// GET ?date=YYYY-MM-DD (opcionális, alapból a mai nap; jövőbeli nem kérhető)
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
  const ok = await markDailyReelPosted({ date: body?.date, platform: body?.platform, id: body?.id, url: body?.url ?? undefined, music: body?.music ?? undefined });
  return Response.json({ ok }, { status: ok ? 200 : 400, headers: noStore });
}
