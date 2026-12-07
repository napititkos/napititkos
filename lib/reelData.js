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
  };
}

const HASHTAGS = '#titkosírás #rejtvény #kriptikusrejtvény #fejtörő #magyarrejtvény #napititkos';

export function reelCaptions({ from, to, siteUrl }) {
  const host = siteUrl.replace(/^https?:\/\//, '');
  const range = `${dotDate(from)}-${dotDate(to)}`;
  return {
    fb: `A hét kriptikus rejtvényei (${range})\n\nTe hányat tudtál megfejteni? Írd meg hozzászólásban!\n\nA mai rejtvény linkje az első hozzászólásban.\n\n${HASHTAGS}`,
    fbComment: `Itt tudod megfejteni a mai titkosírást: ${siteUrl}/titkosiras`,
    ig: `A hét kriptikus rejtvényei (${range})\n\nTe hányat tudtál megfejteni? Írd meg hozzászólásban!\n\nA mai rejtvény a ${host} oldalon vár, a link a profilban.\n\n${HASHTAGS}`,
    // TikTok: a piszkozat közzétételekor kézzel bemásolandó (az admin felületen másolható).
    tt: `A hét kriptikus rejtvényei (${range}) Te hányat tudtál megfejteni? Minden nap új rejtvény: ${host} ${HASHTAGS} #fyp`,
    // YouTube Shorts: a cím legfeljebb 100 karakter.
    ytTitle: `A hét kriptikus rejtvényei (${range}) | napititkos.hu #Shorts`.slice(0, 100),
    ytDescription: `A hét titkosírásai megfejtésekkel (${range}). Te hányat tudtál megfejteni? Minden nap új rejtvény: ${siteUrl}/titkosiras\n\n${HASHTAGS} #Shorts`,
  };
}
