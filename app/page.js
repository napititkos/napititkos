import { miniLive } from '../lib/mini';
import { kv } from '../lib/kv';
import { todayStr } from '../lib/date';
import { todayEntry } from '../lib/reelData';
import { szoForDate } from '../lib/szo';
import { szolancForDate } from '../lib/szolancStore';
import DailyGame from '../components/DailyGame';
import Hub from '../components/Hub';

// Kezdőlap. Élesítés előtt (MINI_START) a napi titkosírás; utána a három játék csempéje
// (a napi titkosírás a /titkosiras címre költözik).
export const dynamic = 'force-dynamic';

// A főoldal címsora (böngészőfül): napititkos.hu
export const metadata = {
  title: { absolute: 'Napititkos.hu - Titkosírás és napi rejtvények ingyen' },
  description: 'Napititkos.hu - Minden nap új rejtvények: Titkosírás (kriptikus rejtvény), Szókereső, Szólánc, Sudoku és Heti Mini keresztrejtvény. Ingyen, regisztráció nélkül is.',
  alternates: { canonical: '/' },
  openGraph: { title: 'Napititkos.hu - Titkosírás és napi rejtvények ingyen', description: 'Napititkos.hu - Minden nap új rejtvények: Titkosírás (kriptikus rejtvény), Szókereső, Szólánc, Sudoku és Heti Mini keresztrejtvény. Ingyen, regisztráció nélkül is.', url: 'https://napititkos.hu', siteName: 'napititkos.hu', locale: 'hu_HU', type: 'website' },
  twitter: { card: 'summary_large_image', title: 'Napititkos.hu - Titkosírás és napi rejtvények ingyen', description: 'Napititkos.hu - Minden nap új rejtvények: Titkosírás (kriptikus rejtvény), Szókereső, Szólánc, Sudoku és Heti Mini keresztrejtvény. Ingyen, regisztráció nélkül is.' },
};

// A főoldali csempék mai előnézete: a mai titkosírás szövege és betűszáma (megfejtés nélkül), a
// mai szókereső rácsa és a mai szólánc kezdő- és célszava. Ha valami nem érhető el, a csempe a
// megszokott ikonnal jelenik meg (a titkosírás szövegét a böngésző tölti be).
async function computeHomeToday(today) {
  const safe = (p) => p.catch(() => null);
  const [szo, lanc, history, list] = await Promise.all([safe(szoForDate(today)), safe(szolancForDate(today)), safe(kv.get('rotation:history')), safe(kv.get('puzzles:list'))]);
  let clue = null;
  try {
    const t = todayEntry({ history, list, today });
    if (t) clue = { text: t.tokens.map((x) => x.t).join('').trim(), enumeration: t.enumeration };
  } catch {}
  return {
    clue,
    szoGrid: Array.isArray(szo?.grid) && szo.grid.length === 9 ? szo.grid : null,
    lanc: lanc?.start && lanc?.end ? { start: lanc.start, end: lanc.end } : null,
  };
}

// Gyorsítás: a nap előnézete egyszer készül el (az első látogatáskor, a rejtvények esetleges
// legenerálásával együtt), utána kész adatként szolgáljuk ki: a szerverpéldány memóriájából, vagy egy
// Redis-olvasással. HOME_CACHE_SECONDS másodpercig (alapból 60) érvényes, így ha napközben módosul a
// mai rejtvény, legfeljebb ennyi idő múlva látszik a csempén; éjfélkor a dátum váltja. 0: nincs
// gyorsítótár (a tesztekben, ahol a mai rejtvény menet közben változik).
const HOME_MEM = { date: '', at: 0, data: null };
async function homeToday() {
  const today = todayStr();
  const ttl = Math.max(0, Number(process.env.HOME_CACHE_SECONDS ?? 60) || 0);
  if (!ttl) return computeHomeToday(today);
  const now = Date.now();
  if (HOME_MEM.date === today && HOME_MEM.data && now - HOME_MEM.at < ttl * 1000) return HOME_MEM.data;
  const key = `home:today:${today}`;
  let data = null;
  try {
    data = await kv.get(key);
  } catch {}
  if (!data) {
    data = await computeHomeToday(today);
    // csak teljes adatot tárolunk (ha valami hiányzott, a következő kérés újra próbálja)
    if (data.clue && data.szoGrid && data.lanc) kv.set(key, data, ttl).catch(() => {});
  }
  Object.assign(HOME_MEM, { date: today, at: now, data });
  return data;
}

export default async function HomePage() {
  if (!miniLive()) return <DailyGame />;
  return <Hub today={await homeToday()} />;
}
