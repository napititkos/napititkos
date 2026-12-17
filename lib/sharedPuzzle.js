import { kv } from './kv';
import { todayStr, isValidDateStr } from './date';
import { enumerationFor, stripEnum } from './format';
import { communityList, communityNumbers } from './community';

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
  const number = (await communityNumbers([sub]))[id] || 0;
  return { id, number, clue, answer, enumeration: enumerationFor(answer), createdAt: sub.createdAt, submittedBy: sub.name && sub.name !== 'Névtelen' ? String(sub.name).trim() : '' };
}

// A többi játék korábbi rejtvényei (a mai és a jövőbeli nem). Csak a link előnézetéhez és a
// címhez kellő adatok: a Szókeresőnél a rács betűi (a szavak nem), a Szóláncnál a kezdő- és
// célszó, a Sudokunál a megadott számok, a Heti Mininél a rács alakja (a betűk nélkül).
const SZO_FIRST = '2026-11-10';
const MINI_FIRST_WEEK = '2026-11-09';
// A többi játék a Heti Mini élesítésével indult (előtte ezek az oldalak sincsenek).
async function gamesLive() {
  const { miniLive } = await import('./mini');
  return miniLive();
}
const dayNo = (date, first) => Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${first}T12:00:00Z`)) / 86400000) + 1;

export async function archiveSzo(date) {
  if (!(await gamesLive())) return null;
  if (!isValidDateStr(date) || date >= todayStr() || date < SZO_FIRST) return null;
  const { szoForDate } = await import('./szo');
  const p = await szoForDate(date, { create: false });
  if (!p?.grid?.length) return null;
  const { dayLevel } = await import('./dayLevel');
  return { date, number: dayNo(date, SZO_FIRST), level: dayLevel(date), grid: p.grid.map((c) => String(c).toUpperCase()) };
}

export async function archiveSzolanc(date) {
  if (!(await gamesLive())) return null;
  const { SZOLANC_START } = await import('./szolanc');
  if (!isValidDateStr(date) || date >= todayStr() || date < SZOLANC_START) return null;
  const { szolancForDate } = await import('./szolancStore');
  const p = await szolancForDate(date);
  if (!p?.start || !p?.end) return null;
  return { date, number: p.number, level: p.level || 1, start: String(p.start).toUpperCase(), end: String(p.end).toUpperCase() };
}

export async function archiveSudoku(date, size = 6) {
  if (!(await gamesLive())) return null;
  const { SUDOKU_FIRST, sudokuNumber, sudokuForDate } = await import('./sudoku');
  if (!isValidDateStr(date) || date >= todayStr() || date < SUDOKU_FIRST) return null;
  const p = await sudokuForDate(date, { size, create: size === 9 });
  if (!p?.givens?.length) return null;
  return { date, size, number: sudokuNumber(date), level: p.level || 1, givens: p.givens };
}

export async function archiveMini(week) {
  if (!isValidDateStr(week)) return null;
  const { MINI_KEYS, weekStart, miniLive } = await import('./mini');
  if (!miniLive() || week >= weekStart()) return null;
  const p = ((await kv.get(MINI_KEYS.published)) || []).find((x) => x.week === week);
  if (!p?.rows) return null;
  const number = Math.round((Date.parse(`${week}T12:00:00Z`) - Date.parse(`${MINI_FIRST_WEEK}T12:00:00Z`)) / (7 * 86400000)) + 1;
  // A rács alakja: '#' a fekete mező, '.' a kitöltendő (a betűk nem mennek ki).
  return { week, number, author: String(p.author || '').trim(), shape: p.rows.map((r) => [...r].map((c) => (c === '#' ? '#' : '.')).join('')) };
}
