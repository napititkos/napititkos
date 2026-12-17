import { kv } from '../lib/kv';
import { todayStr } from '../lib/date';
import { communityList } from '../lib/community';

// A keresőknek: a fő oldalak, valamint minden korábbi Titkosírás és közösségi Titkosírás saját
// oldala (a rejtvény szövegével a címben és a leírásban). Minden lekéréskor frissen készül.
export const dynamic = 'force-dynamic';

export default async function sitemap() {
  const baseUrl = 'https://napititkos.hu';
  const now = new Date();
  const main = [
    { url: baseUrl, lastModified: now, changeFrequency: 'daily', priority: 1 },
    // A játékok oldalai (eddig hiányoztak, ezért a kereső nem mindig a megfelelő oldalt adta).
    { url: `${baseUrl}/titkosiras`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/szokereso`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/szolanc`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/sudoku`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/mini`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/kozossegi`, lastModified: now, changeFrequency: 'daily', priority: 0.7 },
    { url: `${baseUrl}/kisokos`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/submit`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/archive`, lastModified: now, changeFrequency: 'daily', priority: 0.4 },
  ];
  let extra = [];
  try {
    const today = todayStr();
    const history = (await kv.get('rotation:history')) || [];
    const dates = [...new Set(history.map((h) => h?.shownDate).filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d < today))];
    extra = dates.map((d) => ({ url: `${baseUrl}/archive/titkosiras/${d}`, lastModified: new Date(`${d}T12:00:00Z`), changeFrequency: 'monthly', priority: 0.5 }));
    const comm = await communityList();
    extra.push(...comm.map((c) => ({ url: `${baseUrl}/kozossegi/${c.id}`, lastModified: new Date(Date.parse(c.createdAt) || now), changeFrequency: 'weekly', priority: 0.5 })));
  } catch {}
  // A többi játék korábbi rejtvényeinek saját oldalai (a Heti Mini csak élesítés után).
  try {
    const today = todayStr();
    const [{ miniLive, MINI_KEYS, weekStart }, { SZOLANC_START }] = await Promise.all([import('../lib/mini'), import('../lib/szolanc')]);
    if (miniLive()) {
      const page = (path, d) => ({ url: `${baseUrl}${path}`, lastModified: new Date(`${d}T12:00:00Z`), changeFrequency: 'monthly', priority: 0.3 });
      const past = async (prefix) => (await kv.scan(`${prefix}*`)).map((k) => k.slice(prefix.length)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d < today).sort();
      for (const d of await past('szo:puzzle:')) if (d >= '2026-11-10') extra.push(page(`/archive/szokereso/${d}`, d));
      for (const d of await past('sudoku:puzzle:')) {
        if (d < '2026-11-11') continue;
        extra.push(page(`/archive/sudoku/${d}`, d), page(`/archive/sudoku9/${d}`, d));
      }
      for (let t = Date.parse(`${SZOLANC_START}T12:00:00Z`); ; t += 86400000) {
        const d = new Date(t).toISOString().slice(0, 10);
        if (d >= today) break;
        extra.push(page(`/archive/szolanc/${d}`, d));
      }
      const thisWeek = weekStart();
      for (const p of (await kv.get(MINI_KEYS.published)) || []) if (p?.week && p.week < thisWeek) extra.push(page(`/archive/mini/${p.week}`, p.week));
    }
  } catch {}
  return [...main, ...extra];
}
