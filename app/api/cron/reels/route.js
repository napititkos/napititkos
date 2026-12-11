export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 30;

import { GET as getPuzzle } from '../../puzzle/route';
import { getSiteUrl } from '../../../../lib/siteUrl';
import { cronAuthorized } from '../../../../lib/social';
import { kv } from '../../../../lib/kv';
import { dailyReelData } from '../../../../lib/dailyReel';
import { reelData } from '../../../../lib/reel';
import { dispatchConfigured, dispatchWorkflow } from '../../../../lib/ghDispatch';

// A videók indítója (Vercel Cron, vercel.json): ha esedékes és még van hátra platform, a GitHub
// API-n keresztül elindítja a napi (?kind=daily) vagy a heti (?kind=weekly) videó munkafolyamatát.
// A GitHub saját ütemezője ugyanis sokat késik vagy kimarad; így a futás a Vercel ütemezése szerint
// indul (napi: reggel 8 és 9 óra között, magyar idő; heti: hétfő délután), a GitHub ütemezése csak tartalék.
// A Vercel ingyenes csomagja óránként pontos, ezért a napi indító 6 és 7 óra UTC-kor is fut (télen,
// nyáron), de 8 óra (magyar idő) előtt nem indít; 10 óra UTC-kor tartalék.
// Egy napra/hétre óránként legfeljebb egyszer indít; duplán posztolni amúgy sem tud (zárak, kész-jelzők).
// ?date=YYYY-MM-DD (napi) / ?from=YYYY-MM-DD (heti): egy korábbi nap/hét (pótláshoz, tesztekhez).
const noStore = { 'Cache-Control': 'no-store' };
const LOCK_TTL = 50 * 60;
const DAILY_FROM_HOUR = 8; // a napi videó ennél korábban (magyar idő) nem indul
const budapestHour = (now = new Date()) => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Europe/Budapest' }).format(now)) % 24;

export async function GET(req) {
  if (!process.env.CRON_SECRET) return Response.json({ error: 'not-configured' }, { status: 503 });
  if (!cronAuthorized(req)) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const kind = q.get('kind') === 'weekly' ? 'weekly' : 'daily';
  const siteUrl = getSiteUrl();
  // a mai rejtvényre váltás (éjfél után az első lekéréskor történik): látogató nélkül is legyen mai
  await getPuzzle(new Request(`${siteUrl}/api/puzzle`, { headers: { 'x-real-ip': 'cron-reels' } })).catch(() => null);

  let key, left, inputs, file;
  if (kind === 'daily') {
    const d = await dailyReelData({ siteUrl, date: q.get('date') || '' });
    if (d.error) return Response.json(d, { status: 400, headers: noStore });
    if (!d.due) return Response.json({ kind, date: d.date, dispatched: false, reason: 'not-due' }, { headers: noStore });
    if (!d.puzzle) return Response.json({ kind, date: d.date, dispatched: false, reason: 'no-puzzle' }, { headers: noStore });
    const active = ['fb', 'ig', ...(d.configured?.tt ? ['tt'] : []), ...(d.configured?.yt ? ['yt'] : [])];
    left = active.filter((p) => !d.done?.[p]);
    key = `reel:dispatch:daily:${d.date}`;
    file = 'daily-reel.yml';
    inputs = { dry_run: 'false', auto: 'true', ...(q.get('date') ? { date: d.date } : {}) };
    if (!left.length) return Response.json({ kind, date: d.date, dispatched: false, reason: 'done' }, { headers: noStore });
    if (!q.get('date') && budapestHour() < DAILY_FROM_HOUR) return Response.json({ kind, date: d.date, dispatched: false, reason: 'too-early' }, { headers: noStore });
  } else {
    const w = await reelData({ siteUrl, from: q.get('from') || '', dry: true });
    if (w.error) return Response.json(w, { status: 400, headers: noStore });
    if (!w.puzzles?.length) return Response.json({ kind, from: w.from, dispatched: false, reason: 'no-puzzles' }, { headers: noStore });
    left = Object.keys(w.themes || {}).filter((p) => !w.done?.[p]);
    key = `reel:dispatch:weekly:${w.from}`;
    file = 'weekly-reel.yml';
    inputs = { dry_run: 'false', auto: 'true', ...(q.get('from') ? { from: w.from } : {}) };
    if (!left.length) return Response.json({ kind, from: w.from, dispatched: false, reason: 'done' }, { headers: noStore });
  }
  const base = { kind, key: key.split(':').pop(), left };
  if (!dispatchConfigured()) return Response.json({ ...base, dispatched: false, reason: 'dispatch-not-configured' }, { status: 503, headers: noStore });
  if (!(await kv.setIfAbsent(key, { at: new Date().toISOString() }, LOCK_TTL))) {
    return Response.json({ ...base, dispatched: false, reason: 'recently-dispatched' }, { headers: noStore });
  }
  const r = await dispatchWorkflow(file, inputs);
  if (!r.ok) {
    await kv.del(key); // a következő ütemezett hívás újrapróbálhatja
    console.error('[cron/reels] a munkafolyamat indítása nem sikerült', kind, r.error, r.detail || '');
    return Response.json({ ...base, dispatched: false, reason: r.error }, { status: 502, headers: noStore });
  }
  return Response.json({ ...base, dispatched: true }, { headers: noStore });
}
