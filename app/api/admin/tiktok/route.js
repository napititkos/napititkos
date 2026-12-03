export const dynamic = 'force-dynamic';

import { isAdminRequest } from '../../../../lib/adminAuth';
import { getSiteUrl } from '../../../../lib/siteUrl';
import { kv } from '../../../../lib/kv';
import { todayStr } from '../../../../lib/date';
import { disconnect, redirectUri, tiktokStatus } from '../../../../lib/tiktok';
import { reelCaptions, reelWeekFor } from '../../../../lib/reelData';
import { reelKey } from '../../../../lib/reel';
import { readJson } from '../../../../lib/validate';

const unauthorized = () => Response.json({ error: 'unauthorized' }, { status: 401 });

// Admin: a TikTok-kapcsolat állapota, a legutóbbi heti videó TikTok-szövege (a közzétételhez
// bemásolandó) és a feltöltés állapota; leválasztás.
export async function GET(req) {
  if (!(await isAdminRequest(req))) return unauthorized();
  const siteUrl = getSiteUrl();
  const { from, to } = reelWeekFor(todayStr());
  const flag = (await kv.get(reelKey('tt', from))) || {};
  return Response.json(
    {
      ...(await tiktokStatus()),
      redirectUri: redirectUri(siteUrl),
      week: { from, to, caption: reelCaptions({ from, to, siteUrl }).tt, uploadedAt: flag.postedAt || null, publishId: flag.publishId || null },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req) {
  if (!(await isAdminRequest(req))) return unauthorized();
  const body = await readJson(req, 1000);
  if (body?.action !== 'disconnect') return Response.json({ error: 'bad-action' }, { status: 400 });
  await disconnect();
  return Response.json({ ok: true, ...(await tiktokStatus()) });
}
