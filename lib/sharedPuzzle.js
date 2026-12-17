import { kv } from './kv';
import { todayStr, isValidDateStr } from './date';
import { enumerationFor, stripEnum } from './format';
import { communityList } from './community';

// Az egyedi linkes (megosztható) rejtvényoldalak adatai: a link előnézeti képéhez és a címhez.
// Megfejtés soha nem megy ki: csak a szöveg és a zárójeles betűszám (a kép a betűdobozokat is
// mutatja, ehhez belül használjuk a megfejtés hosszát).

// Korábbi Titkosírás egy elmúlt napról (a mai és a jövőbeli nem: az a /titkosiras oldalon van).
export async function archiveTitkos(date) {
  if (!isValidDateStr(date) || date >= todayStr()) return null;
  const [history, list] = await Promise.all([kv.get('rotation:history'), kv.get('puzzles:list')]);
  const index = (history || []).findLastIndex((h) => h?.shownDate === date);
  if (index < 0) return null;
  const snap = history[index];
  const live = (list || []).find((p) => p.id && p.id === snap.id && p.clue?.trim() && p.answer?.trim());
  const src = live || snap;
  const clue = stripEnum(String(src.clue || '').trim());
  const answer = String(src.answer || '').trim();
  if (!clue || !answer) return null;
  const by = String(src.submittedBy || snap.submittedBy || '').trim();
  return { date, dayNumber: index + 1, clue, answer, enumeration: enumerationFor(answer), difficulty: Number(src.difficulty ?? snap.difficulty) || 0, submittedBy: by && by !== 'Névtelen' ? by : '' };
}

// Közösségi Titkosírás azonosító alapján (csak a nyilvános lista elemei).
export async function communityTitkos(id) {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(String(id || ''))) return null;
  const sub = (await communityList()).find((x) => x.id === id);
  if (!sub) return null;
  const clue = stripEnum(String(sub.clue || '').trim());
  const answer = String(sub.answer || '').trim();
  if (!clue || !answer) return null;
  return { id, clue, answer, enumeration: enumerationFor(answer), createdAt: sub.createdAt, submittedBy: sub.name && sub.name !== 'Névtelen' ? String(sub.name).trim() : '' };
}
