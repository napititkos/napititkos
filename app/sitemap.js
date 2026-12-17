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
  return [...main, ...extra];
}
