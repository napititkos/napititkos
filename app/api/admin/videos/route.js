export const dynamic = 'force-dynamic';

import { isAdminRequest } from '../../../../lib/adminAuth';
import { getSiteUrl } from '../../../../lib/siteUrl';
import { todayStr } from '../../../../lib/date';
import { readJson } from '../../../../lib/validate';
import { disconnect, freshAccessToken, redirectUri, tiktokStatus } from '../../../../lib/tiktok';
import { ytDisconnect, ytRedirectUri, youtubeStatus } from '../../../../lib/youtube';
import { addDays, reelCaptions, reelWeekFor } from '../../../../lib/reelData';
import { releasePost, reelKey, videoStatus } from '../../../../lib/reel';
import { socialConfig } from '../../../../lib/social';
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
  const [tiktok, youtube] = await Promise.all([tiktokStatus(), youtubeStatus()]);
  const active = { ...socialConfig(), tt: !!tiktok.connected, yt: !!youtube.connected };
  return Response.json(
    {
      tiktok: { ...tiktok, redirectUri: redirectUri(siteUrl) },
      youtube: { ...youtube, redirectUri: ytRedirectUri(siteUrl) },
      week: await weekInfo(from, to, siteUrl, active),
      daily: await dailyInfo(today, siteUrl, active),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

// Késik-e egy videó: a várható futás után 45 perccel a beállított platformok közül melyiken nincs
// még kész-jelzés (és zár sincs rajta, tehát nem is folyamatban / bizonytalan).
const GRACE_MS = 45 * 60 * 1000;
function lateFor(status, active, dueAt, now = Date.now()) {
  if (now < dueAt + GRACE_MS) return [];
  return Object.keys(active).filter((p) => active[p] && !status[p]?.id && !status[p]?.lockedAt);
}

// A heti videó állapota; a TikTok-szövegbe a felhasznált zene kötelező forrásmegjelölése is bekerül.
// A heti videó a hét utáni hétfőn 16:37 UTC-kor indul (tartalék: 18:37).
async function weekInfo(from, to, siteUrl, active) {
  const status = await videoStatus((p) => reelKey(p, from));
  const music = status.tt.music || status.fb.music || status.ig.music || status.yt.music || null;
  const caption = reelCaptions({ from, to, siteUrl }).tt + (music ? `\n\n🎵 ${music}` : '');
  const dueAt = Date.parse(`${addDays(from, 7)}T16:37:00Z`);
  return { from, to, caption, music, status, dueAt: new Date(dueAt).toISOString(), late: lateFor(status, active, dueAt) };
}

// A legutóbbi napi rövid videó (naponta) állapota és TikTok-szövege.
// A napi videó reggel 8 és 9 óra között indul (magyar idő; tartalék futások később, amíg ki nem megy).
async function dailyInfo(today, siteUrl, active) {
  const date = lastDailyReelDate(today);
  if (!date) return null;
  const status = await videoStatus((p) => dailyReelKey(p, date));
  const entry = todayEntry({ history: (await kv.get('rotation:history')) || [], list: (await kv.get('puzzles:list')) || [], today: date });
  const music = status.tt.music || status.fb.music || status.ig.music || status.yt.music || null;
  const caption = entry ? dailyReelCaptions({ dayNumber: entry.dayNumber, date, siteUrl }).tt + (music ? `\n\n🎵 ${music}` : '') : '';
  // 8:00 magyar idő = 6:00 (nyáron) vagy 7:00 (télen) UTC; az indító az órán belül bármikor futhat,
  // ezért későnek csak egy órával később számít
  const dueAt = Date.parse(`${date}T${isSummer(date) ? '06' : '07'}:00:00Z`);
  return { date, caption, music, status, dueAt: new Date(dueAt).toISOString(), late: lateFor(status, active, dueAt + 3600000) };
}
// nyári időszámítás-e Budapesten az adott napon
const isSummer = (date) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Budapest', timeZoneName: 'shortOffset' }).format(new Date(`${date}T12:00:00Z`)).includes('GMT+2');

export async function POST(req) {
  if (!(await isAdminRequest(req))) return unauthorized();
  const body = await readJson(req, 1000);
  // bizonytalan (zárolt, de kész-jelzés nélküli) feltöltés újrapróbálhatóvá tétele
  if (body?.action === 'unlock') {
    if (!['week', 'daily'].includes(body?.kind) || !['fb', 'ig', 'tt', 'yt'].includes(body?.platform)) return Response.json({ error: 'bad-action' }, { status: 400 });
    const today = todayStr();
    const key = body.kind === 'week' ? reelKey(body.platform, reelWeekFor(today).from) : (lastDailyReelDate(today) && dailyReelKey(body.platform, lastDailyReelDate(today)));
    if (!key) return Response.json({ error: 'bad-action' }, { status: 400 });
    await releasePost(key);
    return Response.json({ ok: true });
  }
  // TikTok: a feltöltött piszkozat állapota a TikToktól (megjött-e a postafiókba, vagy miért nem)
  if (body?.action === 'tt-status') {
    const id = String(body.id || '');
    if (!/^[\w.~-]{3,120}$/.test(id)) return Response.json({ error: 'bad-id' }, { status: 400 });
    try {
      const st = await freshAccessToken();
      const base = (process.env.TIKTOK_API_BASE || 'https://open.tiktokapis.com').replace(/\/+$/, '');
      const r = await fetch(`${base}/v2/post/publish/status/fetch/`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${st.accessToken}`, 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify({ publish_id: id }),
        signal: AbortSignal.timeout(20000),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || (j.error?.code && j.error.code !== 'ok')) return Response.json({ ok: false, error: j.error?.code || `HTTP ${r.status}`, message: j.error?.message || '' });
      return Response.json({ ok: true, status: j.data?.status || '', failReason: j.data?.fail_reason || '' });
    } catch (err) {
      return Response.json({ ok: false, error: err.code || 'error', message: err.message || '' });
    }
  }
  // TikTok: a kész-jelzés törlése, hogy a következő futás újra feltöltse (ha a piszkozat nem jött meg)
  if (body?.action === 'tt-retry') {
    if (!['week', 'daily'].includes(body?.kind)) return Response.json({ error: 'bad-action' }, { status: 400 });
    const today = todayStr();
    const key = body.kind === 'week' ? reelKey('tt', reelWeekFor(today).from) : (lastDailyReelDate(today) && dailyReelKey('tt', lastDailyReelDate(today)));
    if (!key) return Response.json({ error: 'bad-action' }, { status: 400 });
    await kv.del(key);
    await releasePost(key);
    return Response.json({ ok: true });
  }
  if (body?.action !== 'disconnect' || !['tt', 'yt'].includes(body?.platform)) return Response.json({ error: 'bad-action' }, { status: 400 });
  if (body.platform === 'tt') await disconnect();
  else await ytDisconnect();
  return Response.json({ ok: true, tiktok: await tiktokStatus(), youtube: await youtubeStatus() });
}
