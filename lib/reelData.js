// A heti összesítő videó (Facebook és Instagram Reels) adatai, tiszta függvényekként, hogy
// egységtesztből is betölthetők legyenek (a Redis-elérés a lib/reel.js-ben van).
// A videót a GitHub Actions rendereli (scripts/reel), az oldal csak az adatokat adja.
import { enumerationFor, huDate, stripEnum } from './format.js';
import { clueTokens, HL_TYPES } from './clue.js';

const DAY = 86400000;
const iso = (d) => d.toISOString().slice(0, 10);

export function addDays(dateStr, n) {
  return iso(new Date(Date.parse(`${dateStr}T00:00:00Z`) + n * DAY));
}

// Az adott nap hetének hétfője (YYYY-MM-DD).
// A heti videó témája: páros ISO-héten (a hét hétfője szerint) világos, páratlanon sötét.
export function isoWeek(dateStr) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7; // hétfő = 0
  d.setUTCDate(d.getUTCDate() - day + 3); // a hét csütörtökje dönti el az évet
  const firstThu = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d - firstThu) / 86400000 - 3 + ((firstThu.getUTCDay() + 6) % 7)) / 7);
}
export function weekTheme(from) {
  return isoWeek(from) % 2 === 0 ? 'light' : 'dark';
}

// A napi titkosírás rövid videója 2026. december 8-tól naponta esedékes (lib/dailyReel.js). Itt,
// függőség nélkül, hogy a képes posztok (lib/social.js) is tudják: reeles napon nincs képes
// titkosírás-poszt (naponta menő reellel tehát soha). (A kezdőnap és a gyakoriság a tesztekhez a
// DAILY_REEL_START és DAILY_REEL_EVERY környezeti változóval felülírható.)
export const DAILY_REEL_START = '2026-12-08';
export const DAILY_REEL_EVERY = 1;
export function dailyReelStart() {
  const s = String(process.env.DAILY_REEL_START || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : DAILY_REEL_START;
}
export function dailyReelEvery() {
  const n = Number(process.env.DAILY_REEL_EVERY);
  return Number.isInteger(n) && n >= 1 && n <= 30 ? n : DAILY_REEL_EVERY;
}
export function dailyReelDue(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return false;
  const idx = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86400000);
  const diff = idx(date) - idx(dailyReelStart());
  return Number.isFinite(diff) && diff >= 0 && diff % dailyReelEvery() === 0;
}

// A napi képes poszt terve: azon a napon, amikor a titkosírásról videó (reel) megy ki, a
// titkosírásról nincs képes poszt (sem Facebookon, sem Instagramon), hogy a követők ne lássák
// kétszer ugyanazt; a szókereső és szólánc posztja ilyenkor is kimegy (a délelőtti futásban).
// slot: 'am' | 'pm' | 'all'; combo: van-e aznap szókereső + szólánc poszt; comboFirst: sorrend.
export function socialPlan({ date, combo, comboFirst, slot = 'all' }) {
  const reelDay = dailyReelDue(date);
  const both = combo ? (comboFirst ? ['combo', 'titkos'] : ['titkos', 'combo']) : ['titkos'];
  const fullOrder = reelDay ? both.filter((k) => k !== 'titkos') : both;
  const fbOrder = slot === 'am' ? fullOrder.slice(0, 1) : slot === 'pm' ? fullOrder.slice(1) : fullOrder;
  return { reelDay, fbOrder, withIg: slot !== 'pm' && !reelDay };
}

export function mondayOf(dateStr) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  return addDays(dateStr, -((d.getUTCDay() + 6) % 7));
}

// A videó hete: a (budapesti) mai nap előtti teljes hét, hétfőtől vasárnapig.
export function reelWeekFor(today) {
  const from = addDays(mondayOf(today), -7);
  return { from, to: addDays(from, 6) };
}

// Rövid dátum a videóra: "2026.11.30."
export function dotDate(dateStr) {
  return `${dateStr.replace(/-/g, '.')}.`;
}

const WEEKDAYS = ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'];
export function weekdayOf(dateStr) {
  return WEEKDAYS[new Date(`${dateStr}T12:00:00Z`).getUTCDay()];
}

// A rejtvény szövege szavakra bontva, minden szónál a hozzá tartozó tipptípusokkal (definíció,
// mutató, készlet). Csak a bekapcsolt, kijelölt szavú tippek számítanak; az enumeráció le van véve.
export function reelTokens(clue, hints) {
  const types = HL_TYPES.filter((t) => hints?.[t]?.enabled && Array.isArray(hints[t].words) && hints[t].words.length);
  return clueTokens(stripEnum(clue)).map((tok) => {
    const marks = tok.w >= 0 ? types.filter((t) => hints[t].words.includes(tok.w)) : [];
    return marks.length ? { t: tok.t, w: tok.w, m: marks } : { t: tok.t, w: tok.w };
  });
}

// A hét rejtvényei a rotation:history és az élő lista alapján (napi utolsó bejegyzés számít, az
// élő listában azóta végzett admin-javításokkal). Csak a már elmúlt napok kerülnek bele.
export function reelEntries({ history, list, from, to, today }) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (d >= today) break;
    const index = history.findLastIndex((h) => h?.shownDate === d);
    if (index < 0) continue;
    const snap = history[index];
    const live = (list || []).find((p) => p.id && p.id === snap.id && p.clue?.trim() && p.answer?.trim());
    const src = live || snap;
    const clue = String(src.clue || '').trim();
    const answer = String(src.answer || '').trim().toUpperCase();
    if (!clue || !answer) continue;
    out.push({
      date: d,
      dayNumber: index + 1,
      weekday: weekdayOf(d),
      huDate: huDate(d),
      tokens: reelTokens(clue, src.hints || snap.hints),
      enumeration: enumerationFor(answer),
      answer,
    });
  }
  return out;
}

// A mai rejtvény a videó végére: megfejtés és tipp-kiemelések nélkül (csak a meghatározás szavai
// és a zárójeles betűszám), hogy ne áruljon el semmit.
export function todayEntry({ history, list, today }) {
  const index = (history || []).findLastIndex((h) => h?.shownDate === today);
  if (index < 0) return null;
  const snap = history[index];
  const live = (list || []).find((p) => p.id && p.id === snap.id && p.clue?.trim() && p.answer?.trim());
  const src = live || snap;
  const clue = String(src.clue || '').trim();
  const answer = String(src.answer || '').trim();
  if (!clue || !answer) return null;
  return {
    date: today,
    dayNumber: index + 1,
    weekday: weekdayOf(today),
    huDate: huDate(today),
    tokens: reelTokens(clue, null).map(({ t, w }) => ({ t, w })),
    enumeration: enumerationFor(answer),
    // a rejtvény nehézsége (1-5; 0, ha nincs megadva): a napi videó nehézségskálájához
    difficulty: difficultyOf(src.difficulty ?? snap.difficulty),
  };
}

const difficultyOf = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 5 ? n : 0; };

const HASHTAGS = '#titkosírás #rejtvény #kriptikusrejtvény #fejtörő #magyarrejtvény #napititkos';
// TikTokon legfeljebb 5 hashtag
const TT_HASHTAGS = '#titkosírás #rejtvény #kriptikusrejtvény #fejtörő #napititkos';

// A napi videó TikTok-hashtagjei: a „Napi Titkosírás #123” sorszáma is hashtagnek számít, így
// alul csak 4 marad (összesen legfeljebb 5)
const TT_DAILY_HASHTAGS = '#titkosírás #rejtvény #kriptikusrejtvény #napititkos';

// A napi titkosírás rövid videójának szövegei (naponta; a link mindenhol hozzászólásban).
export function dailyReelCaptions({ dayNumber, date, siteUrl }) {
  const host = siteUrl.replace(/^https?:\/\//, '');
  const head = `Napi Titkosírás #${dayNumber} · ${huDate(date)}`;
  const link = `Itt tudod megfejteni: ${siteUrl}/titkosiras`;
  return {
    fb: `${head}\n\nMeg tudod oldani? 🧩\n\nA megfejtéshez a link az első hozzászólásban.\n\n${HASHTAGS}`,
    fbComment: link,
    ig: `${head}\n\nMeg tudod oldani? 🧩\n\nA megfejtéshez a link az első hozzászólásban és a profilban.\n\n${HASHTAGS}`,
    igComment: link,
    tt: `${head} Meg tudod oldani? 🧩 A megfejtés: ${host} ${TT_DAILY_HASHTAGS}`,
    ytTitle: `${head} | Meg tudod oldani? #Shorts`.slice(0, 100),
    ytDescription: `${head}. Meg tudod oldani? A megfejtéshez: ${siteUrl}/titkosiras\n\n${HASHTAGS} #Shorts`,
  };
}

export function reelCaptions({ from, to, siteUrl }) {
  const host = siteUrl.replace(/^https?:\/\//, '');
  const range = `${dotDate(from)}-${dotDate(to)}`;
  return {
    fb: `A hét kriptikus rejtvényei (${range})\n\nTe hányat tudtál megfejteni? Írd meg hozzászólásban!\n\nA mai rejtvény linkje az első hozzászólásban.\n\n${HASHTAGS}`,
    fbComment: `Itt tudod megfejteni a mai titkosírást: ${siteUrl}/titkosiras`,
    ig: `A hét kriptikus rejtvényei (${range})\n\nTe hányat tudtál megfejteni? Írd meg hozzászólásban!\n\nA mai rejtvény linkje az első hozzászólásban és a profilban.\n\n${HASHTAGS}`,
    igComment: `Itt tudod megfejteni a mai titkosírást: ${siteUrl}/titkosiras`,
    // TikTok: a piszkozat közzétételekor kézzel bemásolandó (az admin felületen másolható); ott
    // legfeljebb 5 hashtag.
    tt: `A hét kriptikus rejtvényei (${range}) Te hányat tudtál megfejteni? Minden nap új rejtvény: ${host} ${TT_HASHTAGS}`,
    // YouTube Shorts: a cím legfeljebb 100 karakter.
    ytTitle: `A hét kriptikus rejtvényei (${range}) | napititkos.hu #Shorts`.slice(0, 100),
    ytDescription: `A hét titkosírásai megfejtésekkel (${range}). Te hányat tudtál megfejteni? Minden nap új rejtvény: ${siteUrl}/titkosiras\n\n${HASHTAGS} #Shorts`,
  };
}
