export const dynamic = 'force-dynamic';
export const maxDuration = 30;

import { kv } from '../../../../lib/kv';
import { adminUser, isAdminRequest } from '../../../../lib/adminAuth';
import { pushUserNotification } from '../../../../lib/userNotifications';
import { readJson } from '../../../../lib/validate';
import { todayStr, isValidDateStr } from '../../../../lib/date';

function addDays(d, n) {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
import { SZO_KEYS, normSzo, regenerateSzo, szoForDate, szoLists, szoPuzzleKey, szoRecount } from '../../../../lib/szo';
import { SZO_BONUS, SZO_PROFANE, SZO_REQUIRED } from '../../../../lib/szoData';

// Admin: napi szókereső. GET ?q=<keresés>: a mai rács (élesítés előtt is), a listák mérete, és a
// keresés találatai állapottal (kötelező / bónusz / hozzáadott / tiltott / trágár).
// POST { action: 'add' | 'ban' | 'unban', word }: hozzáadás a kötelezőkhöz, tiltás (átkerül a
// tiltott listába), tiltás feloldása. A változások a következő generált napoktól érvényesek.
// POST { action: 'regenerate', date }: egy következő nap új rácsa; { action: 'banDaily', date }: a nap
// 9 betűs szavának tiltása és új rács egyben.
const REQ = new Set(SZO_REQUIRED);
const BON = new Set(SZO_BONUS);
const PROF = new Set(SZO_PROFANE);
const unauthorized = () => Response.json({ error: 'unauthorized' }, { status: 401 });
const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// GET paraméterek (a mini szóbankjához hasonlóan, szerveroldali szűréssel és lapozással):
//   q: keresés (ékezet nélkül is; * = bármely betűk, ? = egy betű), filter: all|required|bonus|added|banned,
//   len: 3..9, letter: kezdőbetű (ékezet nélkül), sort: abc|len, page: 1..
const PAGE = 50;
function matcher(q) {
  if (!q) return () => true;
  const fq = fold(q);
  if (/[*?]/.test(fq)) {
    const re = new RegExp('^' + fq.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
    return (w) => re.test(fold(w));
  }
  return (w) => fold(w).includes(fq);
}

// A jelzésekhez a jelzett nap rácsa (a régebbi jelzéseknél, amelyek még nem mentették, a nap
// elmentett rácsából).
async function reportsWithGrid(list) {
  const dates = [...new Set(list.filter((r) => !r.grid && r.date).map((r) => r.date))];
  const grids = Object.fromEntries(await Promise.all(dates.map(async (d) => [d, (await kv.get(szoPuzzleKey(d)))?.grid || null])));
  // az e-mail-cím nem megy ki, csak az, hogy lehet-e válaszolni a jelzőnek
  return list.map(({ email, ...r }) => ({ ...(r.grid || !r.date || !grids[r.date] ? r : { ...r, grid: grids[r.date] }), canReply: !!email }));
}

export async function GET(req) {
  if (!(await isAdminRequest(req))) return unauthorized();
  const sp = new URL(req.url).searchParams;
  // az admin főoldal csempéjéhez: csak a nyitott játékosjelzések száma
  if (sp.get('summary') === '1') return Response.json({ reports: ((await kv.get('szo:reports')) || []).length }, { headers: { 'Cache-Control': 'no-store' } });
  const q = (sp.get('q') || '').trim().toLowerCase();
  const filter = ['all', 'required', 'bonus', 'added', 'banned'].includes(sp.get('filter')) ? sp.get('filter') : 'all';
  const len = Number(sp.get('len')) || 0;
  const letter = fold(sp.get('letter') || '').slice(0, 1);
  const sort = sp.get('sort') === 'len' ? 'len' : 'abc';
  const page = Math.max(1, Number(sp.get('page')) || 1);
  const l = await szoLists();
  const today = await szoForDate(todayStr());
  // A következő 7 nap tervezett rácsai (most generálódnak, ha még nincsenek; a játékosok csak az
  // adott napon kapják meg).
  const upcoming = [];
  for (let i = 1; i <= 7; i++) {
    const d = addDays(todayStr(), i);
    const p = await szoForDate(d);
    if (p) upcoming.push({ date: p.date, grid: p.grid, word: p.word, required: p.required, bonus: p.bonus, paths: p.paths });
  }
  const added = new Set(l.added);
  const banned = new Set(l.banned);
  const status = (w) => (banned.has(w) ? 'tiltott' : added.has(w) ? 'hozzáadott' : REQ.has(w) ? 'kötelező' : BON.has(w) ? 'bónusz' : PROF.has(w) ? 'trágár' : 'nincs a listákon');
  const pool =
    filter === 'required' ? [...SZO_REQUIRED, ...l.added] : filter === 'bonus' ? SZO_BONUS : filter === 'added' ? l.added : filter === 'banned' ? l.banned : [...SZO_REQUIRED, ...SZO_BONUS, ...l.added, ...l.banned];
  const m = matcher(q);
  let rows = [...new Set(pool)].filter((w) => (!len || Array.from(w).length === len) && (!letter || fold(w).startsWith(letter)) && m(w));
  if (filter === 'required' || filter === 'bonus') rows = rows.filter((w) => !banned.has(w));
  const base = sort === 'len' ? (a, b) => Array.from(a).length - Array.from(b).length || a.localeCompare(b, 'hu') : (a, b) => a.localeCompare(b, 'hu');
  // Keresésnél a pontos (ékezet nélkül is egyező) találat, utána a vele kezdődők kerülnek előre.
  const fq = fold(q);
  const rank = (w) => (!q || /[*?]/.test(q) ? 0 : w === q ? 0 : fold(w) === fq ? 1 : fold(w).startsWith(fq) ? 2 : 3);
  rows.sort((a, b) => rank(a) - rank(b) || base(a, b));
  const total = rows.length;
  const exact = normSzo(q);
  const items = rows.slice((page - 1) * PAGE, page * PAGE).map((w) => ({ word: w, status: status(w) }));
  if (page === 1 && exact && !/[*?]/.test(q) && !rows.includes(exact)) items.unshift({ word: exact, status: status(exact) });
  return Response.json(
    {
      today: today
        ? { date: today.date, grid: today.grid, word: today.word, required: today.required, bonus: today.bonus, paths: today.paths }
        : null,
      upcoming,
      counts: { required: REQ.size, bonus: BON.size, added: l.added.length, banned: l.banned.length },
      banned: l.banned.slice().sort((a, b) => a.localeCompare(b, 'hu')),
      added: l.added.slice().sort((a, b) => a.localeCompare(b, 'hu')),
      results: items,
      total,
      page,
      pages: Math.max(1, Math.ceil(total / PAGE)),
      reports: await reportsWithGrid(((await kv.get('szo:reports')) || []).slice(0, 100)),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req) {
  if (!(await isAdminRequest(req))) return unauthorized();
  const body = (await readJson(req, 2000)) || {};
  // Egy következő napi rács cseréje („Új kérése”); a mai és a korábbiak nem cserélhetők.
  if (body.action === 'regenerate') {
    const d = String(body.date || '');
    if (!isValidDateStr(d) || d <= todayStr() || d > addDays(todayStr(), 7)) return Response.json({ error: 'invalid-date', message: 'Csak a következő 7 nap rácsa cserélhető.' }, { status: 400 });
    const p = await regenerateSzo(d);
    if (!p) return Response.json({ error: 'busy', message: 'Most nem sikerült új rácsot generálni, próbáld újra.' }, { status: 503 });
    return Response.json({ ok: true, date: d, word: p.word });
  }
  // Egy következő nap 9 betűs napi szavának tiltása: a szó a tiltottak közé kerül (a többi napból is
  // kikerül), és a nap új rácsot kap egy új napi szóval („Új kérése”). A mai nap szava nem tiltható
  // így, mert a mai rácsot már játsszák.
  if (body.action === 'banDaily') {
    const d = String(body.date || '');
    if (!isValidDateStr(d) || d <= todayStr() || d > addDays(todayStr(), 7)) return Response.json({ error: 'invalid-date', message: 'Csak a következő 7 nap napi szava tiltható.' }, { status: 400 });
    const p = await kv.get(szoPuzzleKey(d));
    if (!p?.word) return Response.json({ error: 'not-found', message: 'Ennek a napnak még nincs rácsa.' }, { status: 404 });
    const banned = await banWord(p.word);
    if (!banned) return Response.json({ error: 'busy' }, { status: 503 });
    const np = await regenerateSzo(d);
    if (!np) return Response.json({ error: 'busy', message: `A(z) „${p.word.toUpperCase()}” tiltva, de most nem sikerült új rácsot generálni: kérj újat.` }, { status: 503 });
    return Response.json({ ok: true, date: d, banned: p.word, word: np.word });
  }
  // Válasz egy játékos jelzésére: személyes értesítésként kapja meg (a profilján és a csengőnél); a
  // küldő az admin fiókja, így a játékos onnan vissza is írhat. A jelzés megválaszoltként marad.
  if (body.action === 'replyReport') {
    const text = String(body.text || '').replace(/\r/g, '').trim().slice(0, 600);
    if (!text) return Response.json({ error: 'missing-text', message: 'Írd meg a választ.' }, { status: 400 });
    const me = await adminUser();
    const res = await kv.withLock('szo-reports', async () => {
      const list = (await kv.get('szo:reports')) || [];
      const r = list.find((x) => x.id === body.id);
      if (!r) return 'missing';
      if (!r.email) return 'no-email';
      const quote = r.text.length > 60 ? `${r.text.slice(0, 57)}…` : r.text;
      const ok = await pushUserNotification(r.email, {
        text: `Válasz a Szókereső-jelzésedre („${quote}”):\n${text}`,
        href: '/szokereso',
        from: me?.email ? { email: me.email, name: 'napititkos.hu' } : null,
      });
      if (!ok) return 'failed';
      await kv.set('szo:reports', list.map((x) => (x.id === r.id ? { ...x, reply: text, repliedAt: new Date().toISOString() } : x)));
      return 'ok';
    });
    const v = res?.value ?? res;
    if (v === 'missing') return Response.json({ error: 'not-found', message: 'A jelzés már nincs meg.' }, { status: 404 });
    if (v === 'no-email') return Response.json({ error: 'no-email', message: 'Vendég jelzés: nincs kinek válaszolni.' }, { status: 400 });
    if (v !== 'ok') return Response.json({ error: 'busy', message: 'Most nem sikerült elküldeni, próbáld újra.' }, { status: 503 });
    return Response.json({ ok: true });
  }
  if (body.action === 'dismissReport') {
    await kv.withLock('szo-reports', async () => {
      const list = (await kv.get('szo:reports')) || [];
      await kv.set('szo:reports', list.filter((x) => x.id !== body.id));
      return true;
    });
    return Response.json({ ok: true });
  }
  const word = normSzo(body.word);
  if (!word) return Response.json({ error: 'invalid-word', message: 'A szó 3-9 betűs lehet, csak magyar betűkkel.' }, { status: 400 });
  const res = await kv.withLock('szo-lists', () => updateLists(body.action, word));
  if (!res) return Response.json({ error: 'busy' }, { status: 503 });
  if (res.value === 'unknown') return Response.json({ error: 'unknown-action' }, { status: 400 });
  return Response.json({ ok: true, word });
}

// Hozzáadás / tiltás / feloldás a szólistákban. Tiltáskor a szó a mai és a következő 7 nap már
// legenerált rácsából is azonnal kikerül (a kötelezők és a bónuszok közül is).
async function updateLists(action, word) {
  const l = await szoLists();
  let added = l.added.filter((w) => w !== word);
  let banned = l.banned.filter((w) => w !== word);
  if (action === 'add') added = [...added, word];
  else if (action === 'ban') banned = [...banned, word];
  else if (action !== 'unban') return 'unknown';
  await kv.set(SZO_KEYS.added, added);
  await kv.set(SZO_KEYS.banned, banned);
  if (action === 'ban') {
    for (let i = 0; i <= 7; i++) {
      const key = szoPuzzleKey(addDays(todayStr(), i));
      const p = await kv.get(key);
      if (!p || !(p.required.includes(word) || p.bonus.includes(word)) || p.word === word) continue;
      const paths = { ...p.paths };
      delete paths[word];
      await kv.set(key, { ...p, required: p.required.filter((w) => w !== word), bonus: p.bonus.filter((w) => w !== word), paths });
      // A mai (és az esetleg már játszott) nap ranglistája és eredményei újraszámolódnak: a kitiltott
      // szó pontja levonódik azoknál, akik megtalálták.
      if (i === 0) await szoRecount(p.date || addDays(todayStr(), 0));
    }
  }
  return 'ok';
}

async function banWord(word) {
  const res = await kv.withLock('szo-lists', () => updateLists('ban', word));
  return res && res.value === 'ok';
}
