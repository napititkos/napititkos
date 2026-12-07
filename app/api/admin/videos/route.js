export const dynamic = 'force-dynamic';

import { isAdminRequest } from '../../../../lib/adminAuth';
import { getSiteUrl } from '../../../../lib/siteUrl';
import { todayStr } from '../../../../lib/date';
import { readJson } from '../../../../lib/validate';
import { disconnect, redirectUri, tiktokStatus } from '../../../../lib/tiktok';
import { ytDisconnect, ytRedirectUri, youtubeStatus } from '../../../../lib/youtube';
import { reelCaptions, reelWeekFor } from '../../../../lib/reelData';
import { reelKey, videoStatus } from '../../../../lib/reel';
import { dailyReelKey, lastDailyReelDate } from '../../../../lib/dailyReel';
import { dailyReelCaptions, todayEntry } from '../../../../lib/reelData';
import { kv } from '../../../../lib/kv';

const unauthorized = () => Response.json({ error: 'unauthorized' }, { status: 401 });

// Admin - Videók: a TikTok- és a YouTube-kapcsolat, a legutóbbi heti és napi videó állapota platformonként
// (linkekkel), a TikTokra bemásolandó szöveg (a zene forrásmegjelölésével); leválasztás.
export async function GET(req) {
  if (!(await isAdminRequest(req))) return unauthorized();
  const siteUrl = getSiteUrl();
  const today = todayStr();
  const { from, to } = reelWeekFor(today);
  return Response.json(
    {
      tiktok: { ...(await tiktokStatus()), redirectUri: redirectUri(siteUrl) },
      youtube: { ...(await youtubeStatus()), redirectUri: ytRedirectUri(siteUrl) },
      week: await weekInfo(from, to, siteUrl),
      daily: await dailyInfo(today, siteUrl),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

// A heti videó állapota; a TikTok-szövegbe a felhasznált zene kötelező forrásmegjelölése is bekerül.
async function weekInfo(from, to, siteUrl) {
  const status = await videoStatus((p) => reelKey(p, from));
  const music = status.tt.music || status.fb.music || status.ig.music || status.yt.music || null;
  const caption = reelCaptions({ from, to, siteUrl }).tt + (music ? `\n\n🎵 ${music}` : '');
  return { from, to, caption, music, status };
}

// A legutóbbi napi rövid videó (3 naponta) állapota és TikTok-szövege.
async function dailyInfo(today, siteUrl) {
  const date = lastDailyReelDate(today);
  if (!date) return null;
  const status = await videoStatus((p) => dailyReelKey(p, date));
  const entry = todayEntry({ history: (await kv.get('rotation:history')) || [], list: (await kv.get('puzzles:list')) || [], today: date });
  const music = status.tt.music || status.fb.music || status.ig.music || status.yt.music || null;
  const caption = entry ? dailyReelCaptions({ dayNumber: entry.dayNumber, date, siteUrl }).tt + (music ? `\n\n🎵 ${music}` : '') : '';
  return { date, caption, music, status };
}

export async function POST(req) {
  if (!(await isAdminRequest(req))) return unauthorized();
  const body = await readJson(req, 1000);
  if (body?.action !== 'disconnect' || !['tt', 'yt'].includes(body?.platform)) return Response.json({ error: 'bad-action' }, { status: 400 });
  if (body.platform === 'tt') await disconnect();
  else await ytDisconnect();
  return Response.json({ ok: true, tiktok: await tiktokStatus(), youtube: await youtubeStatus() });
}
