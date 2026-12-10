export const dynamic = 'force-dynamic';

import { todayStr } from '../../../lib/date';
import { szoForDate } from '../../../lib/szo';
import { szolancForDate } from '../../../lib/szolancStore';

// A játékok alatti csempék ikonjaihoz: a mai szókereső-rács (9 betű) és a mai szólánc kezdő- és
// célszava (ezek a játékokban is nyilvánosak). Rövid ideig a CDN-ről szolgálható ki (legfeljebb 5
// percig, és éjfél után nem a tegnapit adja tovább).
function secondsToMidnight(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Budapest', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(now).map((x) => [x.type, x.value]));
  return 24 * 3600 - (Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second));
}

export async function GET() {
  const today = todayStr();
  const safe = (p) => p.catch(() => null);
  const [szo, lanc] = await Promise.all([safe(szoForDate(today)), safe(szolancForDate(today))]);
  const ttl = Math.max(0, Math.min(300, secondsToMidnight() - 5));
  return Response.json(
    {
      date: today,
      szoGrid: Array.isArray(szo?.grid) && szo.grid.length === 9 ? szo.grid : null,
      lanc: lanc?.start && lanc?.end ? { start: lanc.start, end: lanc.end } : null,
    },
    { headers: { 'Cache-Control': ttl > 0 ? `public, max-age=0, s-maxage=${ttl}` : 'no-store' } }
  );
}
