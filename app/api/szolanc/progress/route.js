export const dynamic = 'force-dynamic';

import { kv } from '../../../../lib/kv';
import { auth } from '../../../../auth';
import { todayStr, isValidDateStr } from '../../../../lib/date';
import { clientIp, isLimited, tooMany } from '../../../../lib/rateLimit';
import { readJson } from '../../../../lib/validate';
import { actorFor } from '../../../../lib/reactions';
import { SZOLANC_PROG_TTL, SZOLANC_START, checkPartialChain, szolancProgKey } from '../../../../lib/szolancServer';
import { szolancForDate } from '../../../../lib/szolancStore';

// A Szólánc haladásának mentése: { date, chain[], elapsed, device }. A félkész láncot a szerver
// ellenőrzi és szereplőnként (fiók, vagy vendégként az eszköz) eltárolja, így a játék máshol vagy
// később is onnan folytatódik (a GET /api/szolanc „progress” mezője). A megoldás nem itt megy be.
export async function POST(req) {
  if (await isLimited('szolanc:progress:ip', clientIp(req), 1500, 3600)) return tooMany(3600);
  const body = (await readJson(req, 6000)) || {};
  const date = String(body.date || '');
  if (!isValidDateStr(date) || date > todayStr() || date < SZOLANC_START) return Response.json({ error: 'not-found' }, { status: 404 });
  const p = await szolancForDate(date);
  if (!p) return Response.json({ error: 'not-found' }, { status: 404 });
  const chain = Array.isArray(body.chain) ? body.chain.map((w) => String(w || '').toLowerCase()) : [];
  if (!checkPartialChain(p, chain)) return Response.json({ error: 'invalid' }, { status: 400 });
  let user = null;
  try {
    user = (await auth())?.user || null;
  } catch {}
  const actor = actorFor(user?.id || null, body.device);
  if (!actor) return Response.json({ error: 'invalid-device' }, { status: 400 });
  const elapsed = Math.max(0, Math.min(24 * 3600 * 1000, Math.round(Number(body.elapsed) || 0)));
  const r = kv.raw();
  await r.hset(szolancProgKey(date), actor, JSON.stringify({ c: chain, e: elapsed, t: Date.now() }));
  await r.expire(szolancProgKey(date), SZOLANC_PROG_TTL);
  return Response.json({ ok: true });
}
