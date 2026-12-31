// Helyi végpontok közötti próba II.: rejtvény-kiadás, rotáció, ranglista, statisztika, validáció,
// fiókkezelés, korlátok. (futtatás: npm run test:e2e)
import { seasonFor } from '../../lib/season.js';
import { SEASON_THEMES } from '../../lib/seasonPalettes.js';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const REPO = new URL('../..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1').replace(/\/$/, '');
const require = createRequire(`${REPO}/package.json`);
const ioredis = require('ioredis');
const Redis = ioredis.default || ioredis.Redis || ioredis;
const { hashPassword } = await import(pathToFileURL(`${REPO}/lib/password.js`).href);

const BASE = 'http://localhost:3100';
const ADMIN_PW = 'Helyi-Admin-Jelszo-1';
const redis = new Redis('redis://127.0.0.1:6390');

let pass = 0; let fail = 0;
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log(`  OK    ${name}`); } else { fail++; console.log(`  HIBA  ${name} ${extra}`); }
}
const section = (t) => console.log(`\n== ${t}`);
const post = (path, body, headers = {}) =>
  fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const budapestToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

function newJar() {
  const jar = {};
  return {
    take(res) { for (const c of res.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); const v = kv.slice(i + 1); if (v === '') delete jar[kv.slice(0, i)]; else jar[kv.slice(0, i)] = v; } },
    header() { return Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '); },
  };
}
async function credLogin(email, password) {
  const jar = newJar();
  let r = await fetch(BASE + '/api/auth/csrf'); jar.take(r);
  const { csrfToken } = await r.json();
  r = await fetch(BASE + '/api/auth/callback/credentials', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: jar.header() }, body: new URLSearchParams({ csrfToken, email, password, json: 'true' }) });
  jar.take(r);
  const s = await (await fetch(BASE + '/api/auth/session', { headers: { cookie: jar.header() } })).json();
  return { jar, session: s, ok: !!s?.user?.email };
}
const seedUser = async (email, pw, extra = {}) => {
  const id = 'u' + Math.random().toString(36).slice(2, 8);
  const user = { id, email, name: 'Teszt Elek', image: null, emailVerified: new Date().toISOString(), role: 'user', passwordHash: await hashPassword(pw), ...extra };
  await redis.set(`au:user:${id}`, JSON.stringify(user));
  await redis.set(`au:userByEmail:${email}`, JSON.stringify(id));
  return user;
};
const getPuzzle = async () => (await fetch(BASE + '/api/puzzle')).json();
const lbGet = async (q = '') => (await fetch(BASE + `/api/leaderboard${q}`)).json();
const stGet = async (q = `?date=${budapestToday}`) => (await fetch(BASE + `/api/stats${q}`)).json();

// ---------------------------------------------------------------- előkészítés
const allKeys = await redis.keys('*'); if (allKeys.length) await redis.del(...allKeys);
const puzzles = [
  { id: 'pz1', clue: 'Szamár kalandozás közben üdítőre szomjazik.', answer: 'MÁRKA', answerWords: ['MÁRKA'], parHints: 2, submittedBy: 'Anna', submittedByEmail: 'szerzo@example.hu', scheduledDate: '',
    hints: { definicio: { enabled: true, text: 'A definíció az üdítő.' }, indikator: { enabled: true, text: 'A mutató a közben.' }, fodder: { enabled: false, text: '' }, alternativ: { enabled: false, text: '' }, betu: { enabled: true } } },
  { id: 'pz2', clue: 'Második rejtvény.', answer: 'ALMA FA', parHints: 1, hints: { betu: { enabled: true } } },
];
await redis.set('puzzles:list', JSON.stringify(puzzles));

// ---------------------------------------------------------------- BIZTONSÁGI FEJLÉCEK
section('Biztonsági fejlécek');
let r = await fetch(BASE + '/');
const h = (n) => r.headers.get(n) || '';
check('X-Content-Type-Options: nosniff', h('x-content-type-options') === 'nosniff');
check('X-Frame-Options: DENY', h('x-frame-options') === 'DENY');
check('Referrer-Policy beállítva', h('referrer-policy') === 'strict-origin-when-cross-origin');
check('Permissions-Policy beállítva', h('permissions-policy').includes('camera=()'));
check("CSP: frame-ancestors 'none', object-src 'none', worker-src blob, nincs külső script", /frame-ancestors 'none'/.test(h('content-security-policy')) && /object-src 'none'/.test(h('content-security-policy')) && /worker-src 'self' blob:/.test(h('content-security-policy')) && !/script-src[^;]*https:/.test(h('content-security-policy')));
check('nincs X-Powered-By', !h('x-powered-by'));
const html = await r.text();
check('lábléc: Felhasználási feltételek link', html.includes('<a href="/terms">Feltételek</a>'));
{
  // A közösségi oldalak egyszínű logókként (felirattal a felolvasóknak), új lapon; a YouTube is.
  const icons = html.match(/<div class="site-footer-icons">([\s\S]*?)<\/div>/)?.[1] || '';
  const links = [...icons.matchAll(/<a href="([^"]+)" target="_blank" rel="noopener noreferrer" aria-label="([^"]+)" title="[^"]+"><svg[^>]*aria-hidden="true"/g)].map((m) => [m[2], m[1]]);
  check('lábléc: Facebook, Instagram, TikTok, YouTube, Reddit logóként, akadálymentes felirattal, új lapon', links.map((l) => l[0]).join(',') === 'Facebook,Instagram,TikTok,YouTube,Reddit' && links.every(([, h]) => h.startsWith('https://')), JSON.stringify(links));
  check('lábléc: a közösségi oldalak nem szövegként szerepelnek', !/>TikTok<\/a>|>Facebook<\/a>/.test(html) && /fill="currentColor"/.test(icons));
}
check('az oldal nem tölt külső (Google) betűtípust', !html.includes('fonts.googleapis.com') && !html.includes('fonts.gstatic.com'));
r = await fetch(BASE + '/terms'); { const t = await r.text(); check('/terms: a felhasználási feltételek oldal betölt (kapcsolattal, adatvédelmi linkkel)', r.status === 200 && t.includes('Felhasználási feltételek') && t.includes('napititkos@gmail.com') && t.includes('href="/privacy"') && !t.includes('\u2014')); }
r = await fetch(BASE + '/admin'); check('/admin: X-Robots-Tag noindex', /noindex/.test(h('x-robots-tag')));
for (const sub of ['titkositasok', 'felhasznalok', 'ertesitesek', 'archivum']) {
  r = await fetch(BASE + '/admin/' + sub); check(`/admin/${sub}: elérhető, X-Robots-Tag noindex`, r.status === 200 && /noindex/.test(r.headers.get('x-robots-tag') || ''));
}
r = await fetch(BASE + '/api/puzzle'); check('/api/*: X-Robots-Tag noindex', /noindex/.test(h('x-robots-tag')));

// ---------------------------------------------------------------- RÉJTVÉNY KIADÁSA, ROTÁCIÓ
section('Rejtvény kiadása');
let p = await getPuzzle();
const body = JSON.stringify(p);
check('200, a játékhoz szükséges mezők megvannak (clue, answer, hints, dátum)', p.puzzle?.answer === 'MÁRKA' && p.puzzle?.clue?.startsWith('Szamár') && p.puzzle?.hints?.definicio?.text === 'A definíció az üdítő.' && p.date === budapestToday, body.slice(0, 200));
check('a beküldő e-mail-címe nem kerül ki a látogatókhoz', !body.includes('szerzo@example.hu') && p.puzzle.submittedByEmail === undefined);
check('az admin időzítése (scheduledDate) nem kerül ki', p.puzzle.scheduledDate === undefined && !body.includes('scheduledDate'));
check('a szerző neve megjelenik (Beküldte: ...)', p.puzzle.submittedBy === 'Anna');
r = await fetch(BASE + '/api/puzzle'); check('Cache-Control: no-store', h('cache-control') === 'no-store');

section('Rotáció: párhuzamos kérések nem duplázzák az előzményt');
await redis.del('rotation:state', 'rotation:usedIds', 'rotation:history');
const many = await Promise.all(Array.from({ length: 12 }, () => getPuzzle()));
const ids = new Set(many.map((m) => m.puzzle?.id));
const history = JSON.parse((await redis.get('rotation:history')) || '[]');
check('12 párhuzamos kérés ugyanazt a rejtvényt adja', ids.size === 1, JSON.stringify([...ids]));
check('az előzményben pontosan egy bejegyzés van', history.length === 1, `(${history.length})`);
check('az előzmény dátuma budapesti mai nap', history[0]?.shownDate === budapestToday);
check('nincs megmaradt zár', (await redis.keys('lock:*')).length === 0);
r = await fetch(BASE + '/api/archive');
check('archívum bejelentkezés nélkül: 401, nem gyorsítótárazható', r.status === 401 && /no-store/.test(h('cache-control')) && /private/.test(h('cache-control')));
await seedUser('archiv-olvaso@teszt.hu', 'Archiv-Jelszo-1');
const arcJar = (await credLogin('archiv-olvaso@teszt.hu', 'Archiv-Jelszo-1')).jar;
r = await fetch(BASE + '/api/archive', { headers: { cookie: arcJar.header() } });
const archive = await r.json();
check('archívum bejelentkezve: az aktív rejtvény nincs benne, a CDN nem tárolja', r.status === 200 && archive.archive.length === 0 && /private/.test(h('cache-control')) && !/s-maxage/.test(h('cache-control')));
check('az archívum nem tartalmaz e-mail-címet', !JSON.stringify(archive).includes('example.hu'));

// ---------------------------------------------------------------- STATISZTIKA
section('Statisztika: ellenőrzött bemenet, Redis-számlálók');
r = await post('/api/stats', { hintsUsed: 2, correct: true }); check('érvényes küldés: 200', r.status === 200);
r = await post('/api/stats', { hintsUsed: 2, correct: false }); check('feladott játék: 200', r.status === 200);
let st = await stGet();
check('2 játék, 1 helyes, átlag 2', st.completions === 2 && st.correctCount === 1 && st.average === 2, JSON.stringify(st));
for (const bad of [{ hintsUsed: -1 }, { hintsUsed: 999 }, { hintsUsed: 'x' }, { hintsUsed: 1.5 }, {}, { correct: true }]) {
  r = await post('/api/stats', bad); check(`hibás bemenet elutasítva: ${JSON.stringify(bad)}`, r.status === 400, `(${r.status})`);
}
r = await post('/api/stats', 'nem json'); check('hibás JSON: 400', r.status === 400);
r = await post('/api/stats', { date: 'leaderboard:*', hintsUsed: 0, correct: true });
check('a kliens dátuma figyelmen kívül marad (nem hoz létre tetszőleges kulcsot)', r.status === 200 && (await redis.keys('stats:h:*')).join() === `stats:h:${budapestToday}`, (await redis.keys('stats:h:*')).join());
check('a statisztika-kulcs nem jár le (a korábbi titkosírások megfejtőinek száma megmarad)', (await redis.ttl(`stats:h:${budapestToday}`)) === -1);
const par = await Promise.all(Array.from({ length: 20 }, () => post('/api/stats', { hintsUsed: 1, correct: true })));
st = await stGet();
check('20 párhuzamos küldés közül egy sem vész el (natív számláló)', par.every((x) => x.status === 200) && st.completions === 23, JSON.stringify(st));
await redis.set('stats:2026-01-01', JSON.stringify({ completions: 4, totalHints: 8, correctCount: 3 }));
st = await stGet('?date=2026-01-01');
check('régi formátumú statisztika még olvasható', st.completions === 4 && st.correctCount === 3 && st.average === 2, JSON.stringify(st));
st = await stGet('?date=stats:*');
check('érvénytelen dátum a mai napra esik vissza', st.completions === 23);

// ---------------------------------------------------------------- RANGLISTA
section('Ranglista: ellenőrzött bemenet, hamisítás ellen');
const guest = 'Gyors' + String.fromCharCode(0x200b) + 'Róka#AB12' + String.fromCharCode(1);
r = await post('/api/leaderboard', { name: guest, hintsUsed: 2, elapsed: 5000 }); check('érvényes küldés: 200', r.status === 200);
for (const bad of [{ hintsUsed: 'x', elapsed: 1 }, { hintsUsed: -1, elapsed: 1 }, { hintsUsed: 21, elapsed: 1 }, { hintsUsed: 1, elapsed: -5 }, { hintsUsed: 1 }, { elapsed: 1 }, {}]) {
  r = await post('/api/leaderboard', { name: 'X', ...bad }); check(`hibás bemenet elutasítva: ${JSON.stringify(bad)}`, r.status === 400, `(${r.status})`);
}
r = await post('/api/leaderboard', 'nem json'); check('hibás JSON: 400', r.status === 400);
r = await post('/api/leaderboard', 'x'.repeat(5000)); check('túl nagy törzs: 400', r.status === 400);
r = await post('/api/leaderboard', { name: guest, hintsUsed: 0, elapsed: 1 });
check('ugyanaz a név másodszor: nem javíthatja az eredményét (NX)', r.status === 200);
r = await post('/api/leaderboard', { date: 'leaderboard:*', name: 'Másik Játékos', hintsUsed: 1, elapsed: 90000 });
check('a kliens dátuma figyelmen kívül marad', r.status === 200 && (await redis.keys('leaderboard:z:*')).join() === `leaderboard:z:${budapestToday}`, (await redis.keys('leaderboard:z:*')).join());
let lb = await lbGet();
check('a ranglista rendezett: kevesebb tipp előre, a névből a láthatatlan karakterek kiestek', lb.entries.length === 2 && lb.entries[0].name === 'Másik Játékos' && lb.entries[0].hintsUsed === 1 && lb.entries[1].name === 'GyorsRóka#AB12' && lb.entries[1].hintsUsed === 2 && lb.entries[1].elapsed === 5000, JSON.stringify(lb));
await post('/api/leaderboard', { name: 'x'.repeat(200), hintsUsed: 3, elapsed: 1000 });
lb = await lbGet();
check('a név legfeljebb 30 karakter', lb.entries.every((e) => e.name.length <= 30));
lb = await lbGet('?date=leaderboard:*');
check('érvénytelen dátum a mai napra esik vissza, nem hoz létre kulcsot', Array.isArray(lb.entries) && (await redis.keys('leaderboard:z:leaderboard*')).length === 0);
const zk = await redis.keys('leaderboard:z:*');
check('a ranglista kulcsának van lejárata (TTL)', (await redis.ttl(zk[0])) > 0);
await redis.set('leaderboard:2026-01-01', JSON.stringify([{ name: 'Régi B', hintsUsed: 1, elapsed: 9000 }, { name: 'Régi A', hintsUsed: 0, elapsed: 8000 }]));
lb = await lbGet('?date=2026-01-01');
check('régi formátumú ranglista még olvasható, rendezve', lb.entries.length === 2 && lb.entries[0].name === 'Régi A', JSON.stringify(lb));

// ---------------------------------------------------------------- FIÓKOK
section('Bejelentkezett játékos a ranglistán, haladás, export, törlés');
const UEMAIL = 'jatekos@example.hu';
const PW = 'Jatekos-Jelszo-1';
const u = await seedUser(UEMAIL, PW);
const lg = await credLogin(UEMAIL, PW);
check('belépés', lg.ok && lg.session.user.verified === true);
const cookie = { cookie: lg.jar.header() };
r = await post('/api/leaderboard', { name: 'Hamis Név', hintsUsed: 0, elapsed: 4000 }, cookie); check('ranglista: 200', r.status === 200);
lb = await lbGet();
check('a név a fiókból jön, nem a kliensből; az e-mail nem jelenik meg', lb.entries.some((e) => e.name === 'Teszt Elek') && !JSON.stringify(lb).includes('example.hu') && !JSON.stringify(lb).includes('Hamis Név'), JSON.stringify(lb));
const noName = await seedUser('nevtelen@example.hu', 'Nevtelen-Jelszo-1', { name: null });
const lg2 = await credLogin('nevtelen@example.hu', 'Nevtelen-Jelszo-1');
await post('/api/leaderboard', { name: 'GyorsBagoly#XY12', hintsUsed: 4, elapsed: 3000 }, { cookie: lg2.jar.header() });
lb = await lbGet();
check('név nélküli fióknál a vendégnév látszik, az e-mail (vagy annak része) soha', lb.entries.some((e) => e.name === 'GyorsBagoly#XY12') && !JSON.stringify(lb).includes('nevtelen') && !JSON.stringify(lb).includes('@'), JSON.stringify(lb));

r = await post('/api/account/progress', { streak: 3 }); check('haladás mentése bejelentkezés nélkül: 401', r.status === 401);
r = await post('/api/account/progress', {
  streak: 5, best: 1e15, tutorialDone: true, sharedResult: true, isAdmin: true, role: 'admin', __proto__: { x: 1 }, lastDate: budapestToday,
  history: { [budapestToday]: { guess: ['A'], lockedLetters: [true], revealed: ['definicio', 'kamu'], betuCount: 1, correct: true, gaveUp: false, elapsed: 5000, junk: 'x' }, 'leaderboard:*': { guess: [] } },
}, cookie);
check('haladás mentése: 200', r.status === 200);
const storedProgress = JSON.parse(await redis.get(`progress:${u.id}`));
check('a tárolt haladás megtisztított (nincs idegen mező, korlátozott számok)', storedProgress.isAdmin === undefined && storedProgress.tutorialDone === true && storedProgress.sharedResult === true && storedProgress.role === undefined && storedProgress.best === 100000 && Object.keys(storedProgress.history).length === 1 && storedProgress.history[budapestToday].junk === undefined && storedProgress.history[budapestToday].revealed.length === 1, JSON.stringify(storedProgress).slice(0, 200));
r = await post('/api/account/progress', '{"streak":"' + 'x'.repeat(70000) + '"}', cookie); check('túl nagy haladás-törzs: 400', r.status === 400);
r = await post('/api/account/progress', 'nem json', cookie); check('hibás JSON: 400', r.status === 400);
r = await post('/api/account/tutorial', { szojatek: 99, betujatek: 1, hack: 1 }, cookie); check('tutorial mentése: 200', r.status === 200);
const storedTut = JSON.parse(await redis.get(`tutorial:${u.id}`));
check('tutorial: csak ismert szakaszok, maximumra vágva (a szójátéknak már 2 gyakorlata van)', storedTut.hack === undefined && storedTut.szojatek === 2 && storedTut.betujatek === 1, JSON.stringify(storedTut));

// beküldések
r = await post('/api/submissions', { clue: 'Kérdés?', answer: 'VÁLASZ', hints: { definicio: 'd' } }, cookie); check('rejtvény beküldése: 200', r.status === 200);
// Két beküldés között 2 perc (felhasználónként), ezért a zár tesztjéhez 5 különböző fiók küld párhuzamosan.
const parJars = [];
for (let i = 0; i < 5; i++) { await seedUser(`parhuzamos${i}@teszt.hu`, 'Parhuzamos-Jelszo-1'); parJars.push((await credLogin(`parhuzamos${i}@teszt.hu`, 'Parhuzamos-Jelszo-1')).jar); }
const submissions = await Promise.all(parJars.map((jar, i) => post('/api/submissions', { clue: `Párhuzamos ${i}`, answer: 'SZÓ' }, { cookie: jar.header() })));
const subs = JSON.parse(await redis.get('submissions:list'));
check('párhuzamos beküldések közül egy sem vész el (zár)', submissions.every((x) => x.status === 200) && subs.length === 6, `(${subs.length})`);
r = await post('/api/submissions', { clue: '', answer: '' }, cookie); check('üres beküldés: 400', r.status === 400);

// export
r = await fetch(BASE + '/api/account/export'); check('export bejelentkezés nélkül: 401', r.status === 401);
r = await fetch(BASE + '/api/account/export', { headers: cookie });
const exp = await r.text();
check('export: letölthető JSON a saját adatokkal, jelszó-hash nélkül', r.status === 200 && /attachment/.test(r.headers.get('content-disposition') || '') && exp.includes(UEMAIL) && !exp.includes('passwordHash') && !exp.includes(u.passwordHash.slice(0, 20)) && JSON.parse(exp).submissions.length === 1, exp.slice(0, 200));

// törlés: a szerző e-mailje egy közzétett rejtvényen
const pl = JSON.parse(await redis.get('puzzles:list'));
pl[0].submittedBy = 'Teszt Elek'; pl[0].submittedByEmail = UEMAIL;
await redis.set('puzzles:list', JSON.stringify(pl));
r = await post('/api/account/delete', {}); check('törlés bejelentkezés nélkül: 401', r.status === 401);
r = await post('/api/account/delete', {}, cookie); check('törlés megerősítés nélkül: 400', r.status === 400);
r = await post('/api/account/delete', { confirm: true }, cookie); check('törlés: 200', r.status === 200);
check('a fiók, az e-mail-index, a haladás és a tutorial törölve', !(await redis.get(`au:user:${u.id}`)) && !(await redis.get(`au:userByEmail:${UEMAIL}`)) && !(await redis.get(`progress:${u.id}`)) && !(await redis.get(`tutorial:${u.id}`)));
const subsAfterDelete = JSON.parse((await redis.get('submissions:list')) || '[]');
check('a beküldései törölve, a többiekéi megmaradtak', !subsAfterDelete.some((x) => x.submitterEmail === UEMAIL) && subsAfterDelete.length === 5, `(${subsAfterDelete.length})`);
const pl2 = JSON.parse(await redis.get('puzzles:list'));
check('a közzétett rejtvényen nincs név és e-mail, a szöveg megmaradt', pl2[0].submittedBy === '' && pl2[0].submittedByEmail === '' && pl2[0].clue.startsWith('Szamár'));
lb = await lbGet();
check('a ranglista-bejegyzései törölve', !lb.entries.some((e) => e.name === 'Teszt Elek'), JSON.stringify(lb));
check('törlés után nem lehet belépni', !(await credLogin(UEMAIL, PW)).ok);

// ---------------------------------------------------------------- ADMIN: rejtvénylista
section('Admin: rejtvénylista ellenőrzés és mentés');
await seedUser('admin2@teszt.hu', 'Admin-Fiok-Jelszo-2', { role: 'admin' });
const admAccJar = (await credLogin('admin2@teszt.hu', 'Admin-Fiok-Jelszo-2')).jar;
let rr = await post('/api/admin/login', { password: ADMIN_PW }, { cookie: admAccJar.header() });
const adm = { cookie: `__Host-admin_session=${rr.headers.getSetCookie().find((c) => c.startsWith('__Host-admin_session=')).split(';')[0].split('=')[1]}; ${admAccJar.header()}` };
r = await post('/api/admin/puzzles', { puzzles: 'nem lista' }, adm); check('nem lista: 400', r.status === 400);
r = await post('/api/admin/puzzles', { puzzles: [puzzles[0], puzzles[0]] }, adm); check('duplikált azonosító: 400', r.status === 400);
r = await post('/api/admin/puzzles', { puzzles: [{ clue: 'nincs id' }] }, adm); check('azonosító nélküli elem: 400', r.status === 400);
check('hibás mentés nem írta felül a listát', JSON.parse(await redis.get('puzzles:list')).length === 2);
r = await post('/api/admin/puzzles', { puzzles: [{ ...puzzles[0], evil: 'x', hints: { ...puzzles[0].hints, definicio: { enabled: true, text: 'Új szöveg', junk: 1 } } }, puzzles[1]] }, adm);
check('érvényes mentés: 200', r.status === 200);
const saved = JSON.parse(await redis.get('puzzles:list'));
check('a mentett lista megtisztított (nincs idegen mező)', saved[0].evil === undefined && saved[0].hints.definicio.junk === undefined && saved[0].hints.definicio.text === 'Új szöveg');
let bk = await (await fetch(BASE + '/api/admin/puzzles?backups=1', { headers: adm })).json();
check('mentés előtt biztonsági másolat készült', bk.backups.length === 1, JSON.stringify(bk));
const old = await (await fetch(BASE + `/api/admin/puzzles?backup=${bk.backups[0]}`, { headers: adm })).json();
check('a biztonsági másolat a régi tartalmat adja vissza', old.puzzles.length === 2 && old.puzzles[0].hints.definicio.text === 'A definíció az üdítő.');
r = await fetch(BASE + '/api/admin/puzzles?backup=../../x', { headers: adm }); check('hibás másolat-azonosító: 400', r.status === 400);
r = await fetch(BASE + '/api/admin/puzzles?backups=1'); check('másolatok admin süti nélkül: 401', r.status === 401);
r = await fetch(BASE + '/api/admin/users', { headers: adm });
const users = await r.json();
check('felhasználólista (SCAN + MGET): 200, jelszó-hash nélkül', r.status === 200 && Array.isArray(users.users) && !JSON.stringify(users).includes('passwordHash'));

// ---------------------------------------------------------------- KORLÁTOK
section('Korlátok');
const limited = [];
for (let i = 0; i < 4; i++) limited.push((await post('/api/auth/register', { email: 'sok@example.hu', password: 'Hosszu-Jelszo-1' })).status);
check('regisztráció: címenként a 4. kérés 429', limited.slice(0, 3).every((s) => s === 200) && limited[3] === 429, JSON.stringify(limited));
const V = 'zarolt@example.hu';
await seedUser(V, 'Helyes-Jelszo-123');
for (let i = 0; i < 10; i++) await credLogin(V, 'rossz-jelszo-' + i);
check('10 hibás jelszó után a HELYES jelszó sem enged be (zárolt)', !(await credLogin(V, 'Helyes-Jelszo-123')).ok);
const V2 = 'masik@example.hu';
await seedUser(V2, 'Masik-Jelszo-123');
check('egy másik fiók belépése nem érintett', (await credLogin(V2, 'Masik-Jelszo-123')).ok);
await redis.del(`rl:login:email:${V}`);
check('a zárolás feloldása után (számláló törlése) a helyes jelszó működik', (await credLogin(V, 'Helyes-Jelszo-123')).ok);
// A ranglista-küldés címenként óránként 30: a korábbi küldésekkel együtt számoljuk.
const lbKeys = await redis.keys('rl:lb:ip:*');
const before = lbKeys.length ? Number(await redis.get(lbKeys[0])) : 0;
const lbs = [];
for (let i = 0; i < 35; i++) lbs.push((await post('/api/leaderboard', { name: `Spam ${i}`, hintsUsed: 1, elapsed: 1000 + i })).status);
check('ranglista: a címenkénti óránkénti 30 küldés után 429', lbs.filter((s) => s === 200).length === 30 - before && lbs.filter((s) => s === 429).length === 35 - (30 - before), `(${before}) ${JSON.stringify(lbs)}`);


// ---------------------------------------------------------------- KOMMENTEK (MEGSZŰNTEK)
section('Kommentek: a funkció megszűnt');
r = await fetch(BASE + '/api/comments?count=1'); let j = null;
check('a kommentek végpontja nincs többé (GET 404)', r.status === 404, `(${r.status})`);
r = await post('/api/comments', { text: 'Vendég vagyok' }); check('kommentet írni sem lehet (POST 404 vagy 405)', r.status === 404 || r.status === 405, `(${r.status})`);
await seedUser('kommentelo@teszt.hu', 'Komment-Jelszo-1', { name: 'Kommentelő Kata' });
const cA = (await credLogin('kommentelo@teszt.hu', 'Komment-Jelszo-1')).jar;

// ---------------------------------------------------------------- ÉRTESÍTÉSEK
section('Értesítések');
r = await post('/api/admin/notifications', { text: 'Nem admin' }, { cookie: cA.header() }); check('küldés nem adminként: 401', r.status === 401);
r = await post('/api/admin/notifications', { text: 'Holnap új tutorial!' }, adm); j = await r.json();
check('admin küldés: 200', r.status === 200 && j.notifications?.[0]?.text === 'Holnap új tutorial!');
const nid = j.notifications[0].id;
r = await fetch(BASE + '/api/notifications'); j = await r.json();
check('nyilvános lista vendégként is látja', j.notifications?.some((n) => n.id === nid));
r = await fetch(BASE + `/api/admin/notifications?id=${nid}`, { method: 'DELETE', headers: { cookie: cA.header() } }); check('törlés nem adminként: 401', r.status === 401);
r = await fetch(BASE + `/api/admin/notifications?id=${nid}`, { method: 'DELETE', headers: adm }); check('admin törlés: 200', r.status === 200);
check('törlés után eltűnt a nyilvános listából', !(await (await fetch(BASE + '/api/notifications')).json()).notifications.some((n) => n.id === nid));

// ---------------------------------------------------------------- ARCHÍV MEGFEJTŐSZÁM
section('Archív összesített megfejtőszám');
const hist = JSON.parse(await redis.get('rotation:history'));
const pastDate = '2026-01-15';
await redis.set('rotation:history', JSON.stringify([{ ...hist[0], shownDate: pastDate }, ...hist]));
await redis.hset(`stats:h:${pastDate}`, 'correctCount', '4');
r = await fetch(BASE + '/api/archive', { headers: { cookie: cA.header() } }); j = await r.json();
let item = j.archive.find((x) => x.shownDate === pastDate);
check('összesen = aznapi megfejtők (4)', item?.totalSolvers === 4, JSON.stringify(item?.totalSolvers));
check('az aznapi szám tartósan elmentve (a napi statisztika lejárta után is megmarad)', (await redis.hget('solvers:day', pastDate)) === '4');
r = await post('/api/archive/solve', { date: pastDate }); check('utólagos megfejtés bejelentkezés nélkül: 401', r.status === 401);
const ac = { cookie: cA.header() };
r = await post('/api/archive/solve', { date: budapestToday }, ac); check('mai dátum nem számolható: 400', r.status === 400);
r = await post('/api/archive/solve', { date: '2020-01-01' }, ac); check('ismeretlen dátum: 400', r.status === 400);
r = await post('/api/archive/solve', { date: 'nem-datum' }, ac); check('hibás dátum: 400', r.status === 400);
r = await post('/api/archive/solve', { date: pastDate }, ac); check('utólagos megfejtés: 200', r.status === 200);
await redis.del(`stats:h:${pastDate}`);
r = await fetch(BASE + '/api/archive', { headers: ac }); item = (await r.json()).archive.find((x) => x.shownDate === pastDate);
check('összesen = 4 + 1, a napi statisztika törlése után is', item?.totalSolvers === 5, JSON.stringify(item?.totalSolvers));


// ---------------------------------------------------------------- MÉG FEJTI
section('Még fejti (megnyitotta, de nem fejezte be)');
const devA = 'a'.repeat(32), devB = 'b'.repeat(32), devC = 'c'.repeat(32);
const playing = async () => (await (await fetch(BASE + `/api/stats?date=${budapestToday}&t=${Math.random()}`)).json()).playing;
check('kezdetben 0', (await playing()) === 0);
for (const d of [devA, devB, devC]) await post('/api/stats/presence', { device: d, action: 'open' });
check('három eszköz megnyitotta: 3', (await playing()) === 3);
await post('/api/stats/presence', { device: devA, action: 'open' });
check('ugyanaz az eszköz kétszer megnyitva sem számít duplán: 3', (await playing()) === 3);
await post('/api/stats/presence', { device: devA, action: 'done' });
check('egy befejezte: 2', (await playing()) === 2);
await post('/api/stats/presence', { device: devA, action: 'done' });
check('kétszeri befejezés sem csökkenti duplán: 2', (await playing()) === 2);
await post('/api/stats/presence', { device: 'd'.repeat(32), action: 'done' });
check('megnyitás nélküli befejezés nem visz negatívba: 2', (await playing()) === 2);
await post('/api/stats/presence', { device: devA, action: 'open' });
check('befejezés után újra megnyitva sem számít: 2', (await playing()) === 2);
r = await post('/api/stats/presence', { device: 'nem-hex!', action: 'open' }); check('hibás eszközazonosító: 400', r.status === 400);
r = await post('/api/stats/presence', { device: devB, action: 'torol' }); check('ismeretlen művelet: 400', r.status === 400);
check('a jelenlét-kulcsnak van lejárata', (await redis.ttl(`presence:${budapestToday}`)) > 0);
const beforeRepeat = (await (await fetch(BASE + `/api/stats?date=${budapestToday}&t=${Math.random()}`)).json()).correctCount;
r = await post('/api/stats', { hintsUsed: 0, correct: true, repeat: true });
const afterRepeat = (await (await fetch(BASE + `/api/stats?date=${budapestToday}&t=${Math.random()}`)).json()).correctCount;
check('vendég után bejelentkezve újra megfejtve nem számít duplán a megfejtők közé', r.status === 200 && afterRepeat === beforeRepeat, `${beforeRepeat} -> ${afterRepeat}`);


section('Még fejti: vendégként befejezte, bejelentkezve újra játszik');
const devR = 'e'.repeat(32);
const pBefore = await playing();
await post('/api/stats/presence', { device: devR, action: 'open' });
await post('/api/stats/presence', { device: devR, action: 'done' });
check('befejezés után nem fejti', (await playing()) === pBefore);
await post('/api/stats/presence', { device: devR, action: 'reopen' });
check('újrajátszáskor ismét fejti (+1)', (await playing()) === pBefore + 1);
await post('/api/stats/presence', { device: devR, action: 'reopen' });
check('kétszeri újranyitás sem számít duplán', (await playing()) === pBefore + 1);
await post('/api/stats/presence', { device: devR, action: 'done' });
check('újra befejezve visszaáll', (await playing()) === pBefore);

section('Admin: a saját admin jog nem vehető el');
const meId = JSON.parse(await redis.get(`au:userByEmail:admin2@teszt.hu`));
r = await fetch(BASE + '/api/admin/users', { method: 'PATCH', headers: { 'Content-Type': 'application/json', ...adm }, body: JSON.stringify({ id: meId, role: 'user' }) });
check('saját jog elvétele: 409', r.status === 409, `(${r.status})`);
check('a jog megmaradt', JSON.parse(await redis.get(`au:user:${meId}`)).role === 'admin');
const otherId = JSON.parse(await redis.get(`au:userByEmail:kommentelo@teszt.hu`));
r = await fetch(BASE + '/api/admin/users', { method: 'PATCH', headers: { 'Content-Type': 'application/json', ...adm }, body: JSON.stringify({ id: otherId, role: 'admin' }) });
check('másnak adhat jogot: 200', r.status === 200);
r = await fetch(BASE + '/api/admin/users', { method: 'PATCH', headers: { 'Content-Type': 'application/json', ...adm }, body: JSON.stringify({ id: otherId, role: 'user' }) });
check('másét elveheti: 200', r.status === 200 && JSON.parse(await redis.get(`au:user:${otherId}`)).role === 'user');


section('Beküldés: a tippekhez kijelölt szavak');
r = await post('/api/submissions', {
  clue: 'Háborúban lelt ital zavaros alma',
  answer: 'BORZALMAS',
  hints: { definicio: 'Rettenetes', indikator: '', fodder: 'bor + alma' },
  hintWords: { definicio: [4, 4, -1, 'x', 999], indikator: [1], fodder: [0, 4], alternativ: [2] },
}, { cookie: cA.header() });
check('beküldés kijelölésekkel: 200', r.status === 200, `(${r.status})`);
const hwSubs = await (await fetch(BASE + '/api/submissions', { headers: adm })).json();
const sub = hwSubs.submissions.find((x) => x.clue === 'Háborúban lelt ital zavaros alma');
check('a kijelölések megmaradnak, a hibás értékek kiesnek', JSON.stringify(sub?.hintWords?.definicio) === '[4]' && JSON.stringify(sub?.hintWords?.fodder) === '[0,4]', JSON.stringify(sub?.hintWords));
check('üres tipphez nem tárol kijelölést', JSON.stringify(sub?.hintWords?.indikator) === '[]');
check('nem kiemelhető tipphez nem tárol kijelölést', sub?.hintWords?.alternativ === undefined);


section('Archívum előzetes (vendégeknek)');
r = await fetch(BASE + '/api/archive/summary');
j = await r.json();
const histAll = JSON.parse(await redis.get('rotation:history'));
const pastAll = histAll.slice(0, -1);
check('bejelentkezés nélkül is elérhető: 200', r.status === 200);
check('a darabszám egyezik a korábbi titkosírások számával (a mai nélkül)', j.total === pastAll.length, `${j.total} vs ${pastAll.length}`);
const [py, pm] = pastAll[0].shownDate.split('-');
check('évre és hónapra bontva', typeof j.byYear?.[py]?.[pm] === 'number' && j.byYear[py][pm] >= 1, JSON.stringify(j.byYear));
const txt = JSON.stringify(j);
check('nem ad ki rejtvényszöveget, választ vagy tippet', !pastAll.some((h) => (h.clue && txt.includes(h.clue)) || (h.answer && txt.includes(h.answer))) && !/clue|answer|hints/.test(txt));

// ---------------------------------------------------------------- BEKÜLDÉS: VÁRAKOZÁS
section('Beküldés: két beküldés között 2 perc');
await seedUser('varakozo@teszt.hu', 'Varakozo-Jelszo-1');
const svJar = (await credLogin('varakozo@teszt.hu', 'Varakozo-Jelszo-1')).jar;
const svId = JSON.parse(await redis.get('au:userByEmail:varakozo@teszt.hu'));
const svCount = async () => JSON.parse((await redis.get('submissions:list')) || '[]').filter((x) => x.submitterEmail === 'varakozo@teszt.hu').length;
r = await post('/api/submissions', { clue: 'Első beküldés', answer: 'EGY' }, { cookie: svJar.header() });
check('első beküldés: 200', r.status === 200, `(${r.status})`);
r = await post('/api/submissions', { clue: 'Második rögtön', answer: 'KETTŐ' }, { cookie: svJar.header() }); j = await r.json();
check('azonnali második beküldés: 429, hátralévő idővel', r.status === 429 && j.error === 'cooldown' && j.retryAfter > 0 && j.retryAfter <= 120 && Number(r.headers.get('retry-after')) === j.retryAfter, JSON.stringify(j));
check('a hibaüzenet magyarul kiírja a várakozást', /2 percet kell várnod/.test(j.message || '') && /múlva/.test(j.message || ''), j.message);
check('a második nem került be', (await svCount()) === 1);
r = await post('/api/submissions', { clue: '', answer: '' }, { cookie: svJar.header() });
check('hibás űrlap várakozás közben is 400 (az ellenőrzés előbb fut)', r.status === 400, `(${r.status})`);
const svTtl = await redis.ttl(`rl:cd:submit:user:${svId}`);
check('a várakozási kulcs legfeljebb 2 percig él', svTtl > 0 && svTtl <= 120, `(${svTtl})`);
await redis.del(`rl:cd:submit:user:${svId}`); // a 2 perc leteltét szimuláljuk
r = await post('/api/submissions', { clue: 'Két perc múlva', answer: 'HÁROM' }, { cookie: svJar.header() });
check('a várakozás letelte után újra beküldhet: 200', r.status === 200 && (await svCount()) === 2, `(${r.status})`);
await seedUser('rohano@teszt.hu', 'Rohano-Jelszo-1');
const rhJar = (await credLogin('rohano@teszt.hu', 'Rohano-Jelszo-1')).jar;
const rush = await Promise.all(Array.from({ length: 4 }, (_, i) => post('/api/submissions', { clue: `Egyszerre ${i}`, answer: 'SZÓ' }, { cookie: rhJar.header() })));
check('4 párhuzamos beküldésből pontosan egy megy át', rush.filter((x) => x.status === 200).length === 1 && rush.filter((x) => x.status === 429).length === 3, JSON.stringify(rush.map((x) => x.status)));

// ---------------------------------------------------------------- ADMIN: FIÓKTILTÁS
section('Admin: fióktiltás');
const patchUser = (bodyObj, headers) => fetch(BASE + '/api/admin/users', { method: 'PATCH', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(bodyObj) });
await seedUser('tiltando@teszt.hu', 'Tiltando-Jelszo-1', { name: 'Tiltandó Tibor' });
const tbId = JSON.parse(await redis.get('au:userByEmail:tiltando@teszt.hu'));
const tbLogin = await credLogin('tiltando@teszt.hu', 'Tiltando-Jelszo-1');
check('tiltás előtt be tud lépni', tbLogin.ok);
r = await patchUser({ id: tbId, banned: true }, { cookie: cA.header() });
check('tiltás nem adminként: 401', r.status === 401, `(${r.status})`);
r = await patchUser({ id: meId, banned: true }, adm); j = await r.json();
check('saját fiók tiltása: 409', r.status === 409 && j.error === 'self-ban', JSON.stringify(j));
await seedUser('admin3@teszt.hu', 'Admin-Harom-Jelszo-1', { role: 'admin' });
const adm3Id = JSON.parse(await redis.get('au:userByEmail:admin3@teszt.hu'));
r = await patchUser({ id: adm3Id, banned: true }, adm); j = await r.json();
check('admin fiók tiltása: 409 (előbb az admin jogot kell visszavonni)', r.status === 409 && j.error === 'admin' && !JSON.parse(await redis.get(`au:user:${adm3Id}`)).banned, JSON.stringify(j));
r = await patchUser({ id: 'nincs-ilyen', banned: true }, adm); check('nem létező fiók: 404', r.status === 404, `(${r.status})`);
r = await patchUser({ id: tbId, banned: 'igen' }, adm); check('hibás tiltás-érték: 400', r.status === 400, `(${r.status})`);
r = await patchUser({ id: tbId, banned: true }, adm);
check('tiltás adminként: 200', r.status === 200, `(${r.status})`);
const tbRec = JSON.parse(await redis.get(`au:user:${tbId}`));
check('a fiókon tárolva a tiltás időpontja és az admin', !!tbRec.banned?.at && tbRec.banned.by === meId && tbRec.passwordHash, JSON.stringify(tbRec.banned));
let ul = await (await fetch(BASE + '/api/admin/users', { headers: adm })).json();
check('a felhasználólista jelzi a tiltást', ul.users.find((x) => x.id === tbId)?.banned === true && ul.users.find((x) => x.id === meId)?.banned === false);
let tbSess = await (await fetch(BASE + '/api/auth/session', { headers: { cookie: tbLogin.jar.header() } })).json();
check('a meglévő munkamenet azonnal megszűnik', !tbSess?.user, JSON.stringify(tbSess));
r = await post('/api/submissions', { clue: 'Tiltva', answer: 'NEM' }, { cookie: tbLogin.jar.header() });
check('a régi sütivel sem küldhet be rejtvényt: 401', r.status === 401, `(${r.status})`);
check('helyes jelszóval sem léphet be', !(await credLogin('tiltando@teszt.hu', 'Tiltando-Jelszo-1')).ok);
const rawLogin = async (pw) => {
  const jar = newJar();
  let x = await fetch(BASE + '/api/auth/csrf'); jar.take(x);
  const { csrfToken } = await x.json();
  x = await fetch(BASE + '/api/auth/callback/credentials', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: jar.header() }, body: new URLSearchParams({ csrfToken, email: 'tiltando@teszt.hu', password: pw, json: 'true' }) });
  const loc = x.headers.get('location') || (await x.json().catch(() => ({}))).url || '';
  return loc;
};
check('helyes jelszónál a válasz jelzi a tiltást (error=banned)', /error=banned/.test(await rawLogin('Tiltando-Jelszo-1')));
check('hibás jelszónál nem derül ki a tiltás', !/banned/.test(await rawLogin('Rossz-Jelszo-999')));
r = await patchUser({ id: tbId, role: 'admin' }, adm); j = await r.json();
check('tiltott fióknak nem adható admin jog: 409', r.status === 409 && j.error === 'banned' && JSON.parse(await redis.get(`au:user:${tbId}`)).role === 'user', JSON.stringify(j));
r = await patchUser({ id: tbId, banned: false }, adm);
check('tiltás feloldása: 200', r.status === 200 && !JSON.parse(await redis.get(`au:user:${tbId}`)).banned, `(${r.status})`);
check('feloldás után újra be tud lépni', (await credLogin('tiltando@teszt.hu', 'Tiltando-Jelszo-1')).ok);
check('a tiltás nem nyúlt a jelszóhoz és az adatokhoz', JSON.parse(await redis.get(`au:user:${tbId}`)).passwordHash === tbRec.passwordHash && JSON.parse(await redis.get(`au:user:${tbId}`)).name === 'Tiltandó Tibor');

// ---------------------------------------------------------------- ELFELEJTETT JELSZÓ
section('Elfelejtett jelszó: visszaállító link');
const fsMail = await import('node:fs');
const mailsTo = (addr) => {
  try {
    return fsMail.readFileSync(process.env.MAIL_LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((m) => m.to.includes(addr));
  } catch { return []; }
};
const resetLink = (addr) => { const m = mailsTo(addr).at(-1); const x = m && /reset-password\?token=([a-f0-9]{64})/.exec(m.html); return x ? x[1] : null; };
const forgot = (email, ip) => fetch(BASE + '/api/auth/forgot-password', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip || '10.9.0.1' }, body: JSON.stringify({ email }) });
const resetPw = (token, password) => fetch(BASE + '/api/auth/reset-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, password }) });
await seedUser('feledekeny@teszt.hu', 'Regi-Jelszo-123', { name: 'Feledékeny Feri', emailVerified: null });
const fdId = JSON.parse(await redis.get('au:userByEmail:feledekeny@teszt.hu'));
const fdOld = await credLogin('feledekeny@teszt.hu', 'Regi-Jelszo-123');
check('a régi jelszóval be tud lépni (előtte)', fdOld.ok);
r = await fetch(BASE + '/reset-password'); check('a /reset-password oldal elérhető', r.status === 200, `(${r.status})`);
r = await forgot('nem-email'); check('érvénytelen cím: 400', r.status === 400, `(${r.status})`);
r = await forgot('senki@nincs-ilyen.hu'); j = await r.json();
check('nem létező cím: ugyanaz a válasz (200), levél nélkül', r.status === 200 && j.ok === true && mailsTo('senki@nincs-ilyen.hu').length === 0);
r = await forgot('Feledekeny@Teszt.hu '); j = await r.json();
const fdToken = resetLink('feledekeny@teszt.hu');
check('létező cím (kis-nagybetű, szóköz mindegy): 200 és levél a linkkel', r.status === 200 && j.ok === true && !!fdToken);
check('a token csak hash-elve van tárolva, 1 órás lejárattal', !(await redis.get(`pwreset:${fdToken}`)) && (await redis.keys('pwreset:*')).length >= 1 && (await redis.ttl((await redis.keys('pwreset:*'))[0])) <= 3600);
r = await resetPw('nem-token', 'Uj-Jelszo-456'); j = await r.json(); check('hibás token: 400', r.status === 400 && j.error === 'expired');
r = await resetPw('a'.repeat(64), 'Uj-Jelszo-456'); check('ismeretlen token: 400', r.status === 400);
r = await resetPw(fdToken, 'rovid'); j = await r.json(); check('túl rövid jelszó: 400, a link nem vész el', r.status === 400 && j.error === 'short');
r = await resetPw(fdToken, 'Uj-Jelszo-456'); j = await r.json();
check('új jelszó beállítása: 200', r.status === 200 && j.ok === true, JSON.stringify(j));
const fdRec = JSON.parse(await redis.get(`au:user:${fdId}`));
check('a cím megerősítettnek számít, a többi adat megmaradt', !!fdRec.emailVerified && fdRec.name === 'Feledékeny Feri' && fdRec.sessionsValidAfter > 0);
r = await resetPw(fdToken, 'Masik-Jelszo-789'); check('a link másodszor már nem használható: 400', r.status === 400);
check('a régi jelszóval már nem lehet belépni', !(await credLogin('feledekeny@teszt.hu', 'Regi-Jelszo-123')).ok);
const fdNew = await credLogin('feledekeny@teszt.hu', 'Uj-Jelszo-456');
check('az új jelszóval be lehet lépni', fdNew.ok);
let fdSess = await (await fetch(BASE + '/api/auth/session', { headers: { cookie: fdOld.jar.header() } })).json();
check('a csere előtti munkamenet megszűnt', !fdSess?.user, JSON.stringify(fdSess));
fdSess = await (await fetch(BASE + '/api/auth/session', { headers: { cookie: fdNew.jar.header() } })).json();
check('a csere utáni munkamenet érvényes', fdSess?.user?.email === 'feledekeny@teszt.hu');
await seedUser('tiltott-feledo@teszt.hu', 'Tiltott-Jelszo-1', { banned: { at: new Date().toISOString(), by: null } });
r = await forgot('tiltott-feledo@teszt.hu'); check('tiltott fiók: ugyanaz a válasz, de nem megy levél', r.status === 200 && mailsTo('tiltott-feledo@teszt.hu').length === 0);
await forgot('limit@teszt.hu', '10.9.0.2'); await forgot('limit@teszt.hu', '10.9.0.2'); await forgot('limit@teszt.hu', '10.9.0.2');
r = await forgot('limit@teszt.hu', '10.9.0.2'); check('címenként óránként legfeljebb 3 kérés: a 4. 429', r.status === 429, `(${r.status})`);

// ---------------------------------------------------------------- JELSZÓ MÓDOSÍTÁSA
section('Profil: jelszó módosítása');
const pwApi = (bodyObj, jar) => fetch(BASE + '/api/account/password', { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar.header() }, body: JSON.stringify(bodyObj) });
r = await fetch(BASE + '/api/account/password'); check('vendégként: 401', r.status === 401, `(${r.status})`);
await seedUser('jelszocsere@teszt.hu', 'Regi-Jelszo-111');
const pcA = await credLogin('jelszocsere@teszt.hu', 'Regi-Jelszo-111');
const pcB = await credLogin('jelszocsere@teszt.hu', 'Regi-Jelszo-111');
j = await (await fetch(BASE + '/api/account/password', { headers: { cookie: pcA.jar.header() } })).json();
check('jelszavas fióknál hasPassword: true', j.hasPassword === true);
r = await pwApi({ currentPassword: 'Rossz-Jelszo-0', newPassword: 'Uj-Jelszo-222', newPassword2: 'Uj-Jelszo-222' }, pcA.jar); j = await r.json();
check('hibás jelenlegi jelszó: 400', r.status === 400 && j.error === 'wrong-password');
r = await pwApi({ currentPassword: 'Regi-Jelszo-111', newPassword: 'Uj-Jelszo-222', newPassword2: 'Uj-Jelszo-333' }, pcA.jar); j = await r.json();
check('eltérő új jelszavak: 400', r.status === 400 && j.error === 'mismatch');
r = await pwApi({ currentPassword: 'Regi-Jelszo-111', newPassword: 'rovid', newPassword2: 'rovid' }, pcA.jar);
check('túl rövid új jelszó: 400', r.status === 400);
r = await pwApi({ currentPassword: 'Regi-Jelszo-111', newPassword: 'Uj-Jelszo-222', newPassword2: 'Uj-Jelszo-222' }, pcA.jar);
check('jelszócsere: 200', r.status === 200, `(${r.status})`);
check('a régi jelszó már nem jó', !(await credLogin('jelszocsere@teszt.hu', 'Regi-Jelszo-111')).ok);
check('az új jelszó jó', (await credLogin('jelszocsere@teszt.hu', 'Uj-Jelszo-222')).ok);
const pcBSess = await (await fetch(BASE + '/api/auth/session', { headers: { cookie: pcB.jar.header() } })).json();
check('a többi eszköz munkamenete megszűnt', !pcBSess?.user);

// ---------------------------------------------------------------- E-MAIL-MEGERŐSÍTÉS
section('Regisztrációhoz kötött funkciók csak megerősített e-mail-címmel');
await seedUser('nemerositett@teszt.hu', 'Nem-Erositett-1', { emailVerified: null, name: 'Nem Erősített' });
const nvId = JSON.parse(await redis.get('au:userByEmail:nemerositett@teszt.hu'));
const nv = await credLogin('nemerositett@teszt.hu', 'Nem-Erositett-1');
r = await fetch(BASE + '/api/archive', { headers: { cookie: nv.jar.header() } }); j = await r.json();
check('archívum meg nem erősítve: 403 unverified', r.status === 403 && j.error === 'unverified', `(${r.status})`);
r = await post('/api/archive/solve', { date: '2026-01-01' }, { cookie: nv.jar.header() });
check('archív megfejtés meg nem erősítve: 403', r.status === 403, `(${r.status})`);
r = await post('/api/submissions', { clue: 'X', answer: 'Y' }, { cookie: nv.jar.header() });
check('beküldés meg nem erősítve: 403', r.status === 403, `(${r.status})`);
await post('/api/leaderboard', { name: guest, hintsUsed: 0, elapsed: 4000 }, { cookie: nv.jar.header() });
check('a ranglistára nem kerül fel a meg nem erősített fiók neve', !JSON.stringify(await lbGet()).includes('Nem Erősített'));
r = await fetch(BASE + '/api/account/export', { headers: { cookie: nv.jar.header() } });
check('a saját adatok exportja megerősítés nélkül is elérhető (GDPR)', r.status === 200, `(${r.status})`);
const nvRec = JSON.parse(await redis.get(`au:user:${nvId}`)); nvRec.emailVerified = new Date().toISOString(); await redis.set(`au:user:${nvId}`, JSON.stringify(nvRec));
r = await fetch(BASE + '/api/archive', { headers: { cookie: nv.jar.header() } });
check('a megerősítés után ugyanabban a munkamenetben azonnal elérhető (újrabelépés nélkül)', r.status === 200, `(${r.status})`);
const nvSess = await (await fetch(BASE + '/api/auth/session', { headers: { cookie: nv.jar.header() } })).json();
check('a munkamenet is megerősítettnek látja', nvSess?.user?.verified === true);

section('Regisztráció: a jelszót kétszer kell megadni');
r = await fetch(BASE + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.9.1.1' }, body: JSON.stringify({ email: 'ketszer@teszt.hu', password: 'Elso-Jelszo-1', password2: 'Masik-Jelszo-2', name: 'K' }) }); j = await r.json();
check('eltérő jelszavak: 400', r.status === 400 && /nem egyezik/.test(j.error || ''), JSON.stringify(j));
r = await fetch(BASE + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.9.1.1' }, body: JSON.stringify({ email: 'ketszer@teszt.hu', password: 'Elso-Jelszo-1', password2: 'Elso-Jelszo-1', name: 'K' }) });
check('egyező jelszavak: 200', r.status === 200, `(${r.status})`);

section('Kisokos oldal (a korábbi Tutorial), oldaltérkép, favicon');
r = await fetch(BASE + '/kisokos'); check('a /kisokos oldal elérhető', r.status === 200 && /Kisokos/.test(await r.text()));
const smx = await (await fetch(BASE + '/sitemap.xml')).text();
check('az oldaltérképen a /kisokos szerepel (a /tutorial és a /help már nem)', /napititkos\.hu\/kisokos/.test(smx) && !/\/tutorial</.test(smx) && !/\/help</.test(smx));
r = await fetch(BASE + '/icon.png'); check('a favicon (a logóból, icon.png) elérhető', r.status === 200 && /png/.test(r.headers.get('content-type') || ''));
r = await fetch(BASE + '/'); const homeHtml = await r.text();
check('a főoldal a favicont és az Apple-ikont is hirdeti', /rel="icon"[^>]*icon\.png/.test(homeHtml) && /apple-touch-icon/.test(homeHtml));
r = await fetch(BASE + '/logo-192.png'); check('a logó képfájl elérhető', r.status === 200);
check('a láblécben szerepel a logó készítője', /Logó: bundaskifli/.test(homeHtml));
for (const old of ['/help', '/tutorial']) {
  r = await fetch(BASE + old, { redirect: 'manual' });
  check(`a régi ${old} cím a Kisokosra irányít át`, [307, 308].includes(r.status) && /\/kisokos$/.test(r.headers.get('location') || ''), `(${r.status})`);
}

// ---------------------------------------------------------------- ELKESEREDETT TRÓFEA, MEGOSZTÁSI KÉP
section('Elkeseredett trófea (az összes tipp felhasználva) és megosztási kép');
await seedUser('elkeseredett@teszt.hu', 'Elkeseredett-1');
const ekJar = (await credLogin('elkeseredett@teszt.hu', 'Elkeseredett-1')).jar;
r = await post('/api/account/progress', { streak: 1, usedAllHints: true, unlocked: ['all_hints'] }, { cookie: ekJar.header() });
check('a haladás a jelzővel együtt menthető: 200', r.status === 200, `(${r.status})`);
j = await (await fetch(BASE + '/api/account/progress', { headers: { cookie: ekJar.header() } })).json();
const ekProg = j.progress || j;
check('a szerver megőrzi az "összes tipp felhasználva" jelzőt és a trófeát (más eszközre is átmegy)', ekProg.usedAllHints === true && (ekProg.unlocked || []).includes('all_hints'), JSON.stringify(ekProg).slice(0, 200));
r = await post('/api/account/progress', { usedAllHints: 'igen' }, { cookie: ekJar.header() });
j = await (await fetch(BASE + '/api/account/progress', { headers: { cookie: ekJar.header() } })).json();
check('hibás típusú jelző nem kerül be igaznak', (j.progress || j).usedAllHints !== 'igen');
r = await fetch(BASE + '/opengraph-image');
const ogBuf = Buffer.from(await r.arrayBuffer());
check('a megosztási kép (1200×630 PNG) elkészül', r.status === 200 && /png/.test(r.headers.get('content-type') || '') && ogBuf.readUInt32BE(16) === 1200 && ogBuf.readUInt32BE(20) === 630);

// ---------------------------------------------------------------- NÉZZ UTÁNA!, KISOKOS, IKONOK
section('Nézz utána! (nem tipp), Kisokos, ikonok');
let plist = (await (await fetch(BASE + '/api/admin/puzzles', { headers: adm })).json()).puzzles;
const withLookup = plist.map((pz, i) => ({ ...pz, lookup: i === 0 ? { text: 'A kos a juh hímje.', url: 'javascript:alert(1)' } : { text: 'Olvass a juhokról.', url: 'https://hu.wikipedia.org/wiki/Juh' } }));
r = await post('/api/admin/puzzles', { puzzles: withLookup }, adm);
check('rejtvények mentése "Nézz utána!" mezővel: 200', r.status === 200, `(${r.status})`);
plist = (await (await fetch(BASE + '/api/admin/puzzles', { headers: adm })).json()).puzzles;
check('a javascript: link kiszűrve, a szöveg megmarad', plist[0].lookup?.text === 'A kos a juh hímje.' && plist[0].lookup?.url === '');
check('a https link megmarad', plist[1]?.lookup?.url === 'https://hu.wikipedia.org/wiki/Juh');
r = await post('/api/admin/puzzles', { puzzles: plist.map((pz, i) => (i === 1 ? { ...pz, lookup: { text: '  ', url: '' } } : pz)) }, adm);
plist = (await (await fetch(BASE + '/api/admin/puzzles', { headers: adm })).json()).puzzles;
check('üres "Nézz utána!" nem kerül mentésre', r.status === 200 && plist[1] && !('lookup' in plist[1]));
j = await (await fetch(BASE + '/api/puzzle')).json();
const lkp = plist.find((pz) => pz.id === j.puzzle?.id)?.lookup;
check('a napi rejtvény a "Nézz utána!" adatot is kiadja (ha van)', JSON.stringify(j.puzzle?.lookup || null) === JSON.stringify(lkp || null), JSON.stringify(j.puzzle?.lookup));
r = await fetch(BASE + '/help'); const kisHtml = await r.text();
check('a Kisokos oldal címe és fejléce: Kisokos', /<title>Napititkos\.hu - Kisokos<\/title>/.test(kisHtml) && /Kisokos<\/h1>/.test(kisHtml) && !/Súgó/.test(kisHtml));
r = await fetch(BASE + '/manifest.webmanifest'); j = await r.json();
check('a webalkalmazás-leíró nagy (192, 512, maskable) ikonokat ad', r.status === 200 && j.icons?.some((i) => i.sizes === '512x512' && i.purpose === 'maskable') && j.icons?.some((i) => i.sizes === '192x192'));
for (const ic of ['/icon-192.png', '/icon-512.png', '/icon-maskable-512.png']) { r = await fetch(BASE + ic); check(`az ikon elérhető: ${ic}`, r.status === 200); }
r = await fetch(BASE + '/icon.png'); const icBuf = Buffer.from(await r.arrayBuffer());
check('a favicon 192 px-es (nem apró)', icBuf.readUInt32BE(16) === 192);

section('Telepíthető webalkalmazás (manifest)');
r = await fetch(BASE + '/manifest.webmanifest'); j = await r.json();
check('a manifest telepíthető alkalmazást ír le (id, scope, magyar nyelv, önálló ablak)', j.id === '/' && j.scope === '/' && j.lang === 'hu' && j.display === 'standalone' && j.start_url === '/');
r = await fetch(BASE + '/'); check('a főoldal hirdeti a manifestet', /rel="manifest"[^>]*manifest\.webmanifest/.test(await r.text()));

// ---------------------------------------------------------------- RANGLISTA: ISMÉTELT MEGFEJTÉS
section('Ranglista: ismételt megfejtés a vendégeredménnyel, a profil nevével');
await seedUser('atvevo@teszt.hu', 'Atvevo-Jelszo-1', { name: 'Átvevő Ágota' });
const avJar = (await credLogin('atvevo@teszt.hu', 'Atvevo-Jelszo-1')).jar;
const D1 = 'a'.repeat(32), D2 = 'b'.repeat(32);
const lbPost = (bodyObj, headers = {}) => fetch(BASE + '/api/leaderboard', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.9.3.3', ...headers }, body: JSON.stringify(bodyObj) });
const lbCount = async () => (await lbGet()).entries.length;
r = await lbPost({ name: 'Vendég Vince', hintsUsed: 1, elapsed: 5000, device: D1 });
check('vendégként a ranglistára kerül', r.status === 200 && (await lbGet()).entries.some((e) => e.name === 'Vendég Vince'));
const lbBefore = await lbCount();
r = await lbPost({ name: 'Átvevő Ágota', hintsUsed: 0, elapsed: 1000, device: D2, repeat: true, guestName: 'Vendég Vince' }, { cookie: avJar.header() }); j = await r.json();
check('másik eszközről nem lehet átvenni a vendégeredményt', j.claimed === false && (await lbGet()).entries.some((e) => e.name === 'Vendég Vince') && !(await lbGet()).entries.some((e) => e.name === 'Átvevő Ágota'));
r = await lbPost({ name: 'Vendég Vince', hintsUsed: 0, elapsed: 1000, device: D1, repeat: true, guestName: 'Vendég Vince' }); j = await r.json();
check('bejelentkezés nélkül az ismétlés nem kerül fel', j.claimed === false && (await lbCount()) === lbBefore);
r = await lbPost({ name: 'Átvevő Ágota', hintsUsed: 0, elapsed: 1000, device: D1, repeat: true, guestName: 'Vendég Vince' }, { cookie: avJar.header() }); j = await r.json();
let lbe = (await lbGet()).entries;
const mine = lbe.find((e) => e.name === 'Átvevő Ágota');
check('ugyanarról az eszközről: a vendégeredmény a profil nevével szerepel', j.claimed === true && mine && mine.hintsUsed === 1 && mine.elapsed === 5000, JSON.stringify(mine));
check('a vendégbejegyzés eltűnt, a létszám nem nőtt', !lbe.some((e) => e.name === 'Vendég Vince') && lbe.length === lbBefore, `(${lbe.length} / ${lbBefore})`);
r = await lbPost({ name: 'Átvevő Ágota', hintsUsed: 0, elapsed: 1000, device: D1, repeat: true, guestName: 'Vendég Vince' }, { cookie: avJar.header() }); j = await r.json();
check('másodszor már nincs mit átvenni, nem kerül fel újra', j.claimed === false && (await lbCount()) === lbBefore);

section('Beküldés csak e-mail-címes, bejelentkezett fiókkal');
r = await post('/api/submissions', { clue: 'Vendégként?', answer: 'NEM' });
check('bejelentkezés nélkül nem lehet beküldeni: 401', r.status === 401, `(${r.status})`);

// ---------------------------------------------------------------- KÖZÖSSÉGI TITKOSÍRÁSOK
section('Közösségi titkosírások');
// Egy régi rendszerben (adminon át) beküldött és a fő listába került rejtvény: az átállás után
// a közösségi oldalon is megjelenik, beemeltként.
let legacyList = (await (await fetch(BASE + '/api/admin/puzzles', { headers: adm })).json()).puzzles;
legacyList.push({ id: 'legacy1', clue: 'Régi rendszerű beküldés?', answer: 'RÉGI', answerWords: ['RÉGI'], parHints: 2, submittedBy: 'Régi Rita', submittedByEmail: 'regi@teszt.hu', scheduledDate: '', hints: { definicio: { enabled: true, text: 'Régi tipp', words: [0] }, betu: { enabled: true } } });
await post('/api/admin/puzzles', { puzzles: legacyList }, adm);
await seedUser('kozossegi@teszt.hu', 'Kozossegi-1', { name: 'Közösségi Kata' });
const kkJar = (await credLogin('kozossegi@teszt.hu', 'Kozossegi-1')).jar;
await seedUser('ertekelo@teszt.hu', 'Ertekelo-1', { name: 'Értékelő Ede' });
const erJar = (await credLogin('ertekelo@teszt.hu', 'Ertekelo-1')).jar;
await seedUser('ertekelo2@teszt.hu', 'Ertekelo-2', { name: 'Értékelő Emma' });
const er2Jar = (await credLogin('ertekelo2@teszt.hu', 'Ertekelo-2')).jar;
const myNotifs = async (jar) => (await (await fetch(BASE + '/api/notifications/mine', { headers: { cookie: jar.header() } })).json()).notifications || [];
r = await post('/api/submissions', { clue: 'Közösségi próba kérdés?', answer: 'KOS JUH', hints: { definicio: 'állatok', alternativ: 'Másik?' }, hintWords: { definicio: [0] } }, { cookie: kkJar.header() });
check('beküldés: 200', r.status === 200, `(${r.status})`);
check('a beküldésről már nem megy személyes értesítés (a régi rendszer része volt)', (await myNotifs(kkJar)).length === 0);
r = await fetch(BASE + '/kozossegi'); check('a /kozossegi oldal elérhető', r.status === 200 && /<title>Napititkos\.hu - Közösségi Titkosírások<\/title>/.test(await r.text()));
r = await fetch(BASE + '/api/community'); j = await r.json();
check('vendégként is látható a lista (megoldás és tippek nélkül)', r.status === 200 && Array.isArray(j.items) && !JSON.stringify(j).includes('KOS JUH') && !JSON.stringify(j).includes('állatok') && !JSON.stringify(j).includes('@teszt.hu'));
j = await (await fetch(BASE + '/api/community/count')).json();
const nAll = JSON.parse(await redis.get('submissions:list')).length;
check('vendégeknek tízesre kerekített darabszám (pl. 30+)', j.display === (nAll < 10 ? String(nAll) : `${Math.floor(nAll / 10) * 10}+`), `${j.display} / ${nAll}`);
j = await (await fetch(BASE + '/api/community', { headers: { cookie: erJar.header() } })).json();
const kItem = j.items.find((x) => x.clue === 'Közösségi próba kérdés?');
check('bejelentkezve: azonnal megjelenik, a beküldő nevével', !!kItem && kItem.name === 'Közösségi Kata' && kItem.avg === null);
const legacyItem = j.items.find((x) => x.clue === 'Régi rendszerű beküldés?');
check('a régi rendszerben beküldött rejtvény átkerült a közösségibe (a beküldő nevével; "bekerült" jelzés még nincs, mert napi rejtvényként még nem jelent meg)', !!legacyItem && legacyItem.promoted === false && legacyItem.name === 'Régi Rita');
check('a lista nem adja ki a megoldást, a tippeket és az e-mail-címet', !JSON.stringify(j).includes('KOS JUH') && !JSON.stringify(j).includes('állatok') && !JSON.stringify(j).includes('@teszt.hu'));
r = await fetch(BASE + `/api/community/${kItem.id}`); j = await r.json();
check('vendégként (megosztott linkről) csak előnézet: szöveg, betűszám, beküldő, értékelés - megoldás és tippek nélkül', r.status === 200 && j.preview === true && j.puzzle.clue === 'Közösségi próba kérdés?' && j.puzzle.enumeration === '(3,3)' && j.puzzle.submittedBy === 'Közösségi Kata' && !JSON.stringify(j).includes('KOS JUH') && !JSON.stringify(j).includes('állatok') && !('hints' in j.puzzle) && !('answer' in j.puzzle), JSON.stringify(j).slice(0, 200));
j = await (await fetch(BASE + `/api/community/${legacyItem.id}`, { headers: { cookie: erJar.header() } })).json();
check('az átemelt régi rejtvény tippjei is megvannak', j.puzzle.hints.definicio.text === 'Régi tipp' && j.puzzle.hints.definicio.words[0] === 0);
r = await fetch(BASE + `/api/community/${kItem.id}`, { headers: { cookie: erJar.header() } }); j = await r.json();
check('megnyitva: rejtvény, megoldás, tippek, reakciók', r.status === 200 && j.puzzle.answer === 'KOS JUH' && j.puzzle.hints.definicio.words[0] === 0 && j.puzzle.hints.alternativ.text === 'Másik?' && j.presets.length === 10 && j.isOwner === false && !JSON.stringify(j).includes('@teszt.hu'));
j = await (await fetch(BASE + `/api/community/${kItem.id}`, { headers: { cookie: kkJar.header() } })).json();
check('a beküldő a sajátjánál tulajdonosként jelenik meg', j.isOwner === true);
const cPost = (path, b, jar) => post(path, b, jar ? { cookie: jar.header() } : {});
r = await cPost(`/api/community/${kItem.id}/rate`, { stars: 5 }, erJar); j = await r.json();
check('megfejtés előtt nem lehet értékelni: 403', r.status === 403 && j.error === 'not-solved');
r = await cPost(`/api/community/${kItem.id}/solve`, { answer: 'rossz' }, erJar); check('rossz megfejtés: 400', r.status === 400);
r = await cPost(`/api/community/${kItem.id}/solve`, { answer: 'kos  juh ' }, erJar); check('helyes megfejtés: 200', r.status === 200);
r = await cPost(`/api/community/${kItem.id}/rate`, { stars: 6 }, erJar); check('érvénytelen csillag: 400', r.status === 400);
r = await cPost(`/api/community/${kItem.id}/rate`, { stars: 4, reaction: 9 }, erJar); j = await r.json();
check('értékelés + reakció (régi, sorszámos kliens is): 200, átlag 4', r.status === 200 && j.avg === 4 && j.ratingCount === 1 && j.reactions['🐏'] === 1, JSON.stringify(j));
let kkN = await myNotifs(kkJar);
check('a beküldő személyes értesítést kap az értékelésről és a reakcióról, név nélkül', kkN.some((n) => /4 csillagra értékelte/.test(n.text)) && kkN.some((n) => /reagált/.test(n.text) && n.text.includes('🐏')) && !kkN.some((n) => /Értékelő/.test(n.text)) && kkN.every((n) => n.href === '/kozossegi'));
r = await cPost(`/api/community/${kItem.id}/rate`, { stars: 5 }, erJar); j = await r.json();
check('az értékelés módosítható, nem duplázódik, és nem küld újabb értesítést', j.avg === 5 && j.ratingCount === 1 && (await myNotifs(kkJar)).length === kkN.length);
await cPost(`/api/community/${kItem.id}/solve`, { answer: 'KOS JUH' }, er2Jar);
r = await cPost(`/api/community/${kItem.id}/rate`, { stars: 2, reaction: 0 }, er2Jar); j = await r.json();
check('második értékelő: átlag 3,5', j.avg === 3.5 && j.ratingCount === 2);
await cPost(`/api/community/${kItem.id}/solve`, { answer: 'KOS JUH' }, kkJar);
const kkBefore = (await myNotifs(kkJar)).length;
await cPost(`/api/community/${kItem.id}/rate`, { stars: 5 }, kkJar);
check('a saját rejtvényének értékeléséről nem kap értesítést', (await myNotifs(kkJar)).length === kkBefore);
j = await (await fetch(BASE + '/api/account/my-submissions', { headers: { cookie: kkJar.header() } })).json();
const mySub = j.submissions?.find((x) => x.id === kItem.id);
check('a Profilomban külön látja a saját beküldéseit, értékeléssel', !!mySub && mySub.ratingCount === 3 && mySub.reactionCount === 2 && j.submissions.every((x) => x.clue !== 'Régi rendszerű beküldés?'));
// Visszajelzés a beküldőnek: személyes értesítésként kapja meg a küldő felhasználónevével, a linkkel a rejtvényre; válaszolhat rá
{
  const fb = (b, jar, id = kItem.id) => cPost(`/api/community/${id}/feedback`, b, jar);
  r = await fb({ text: 'Nagyon tetszett!' }); check('visszajelzés vendégként: 401', r.status === 401);
  r = await fb({ text: 'Nagyon tetszett!' }, kkJar); j = await r.json(); check('a saját titkosírására nem küldhet visszajelzést: 403', r.status === 403 && j.error === 'own');
  r = await fb({ text: ' x ' }, erJar); check('túl rövid visszajelzés: 400', r.status === 400);
  r = await fb({ text: 'a'.repeat(401) }, erJar); check('túl hosszú visszajelzés (400 karakter fölött): 400', r.status === 400);
  r = await fb({ text: 'Jó' }, erJar, 'nincs-ilyen-rejtveny'); check('ismeretlen rejtvény: 404', r.status === 404);
  const before = (await myNotifs(kkJar)).length;
  r = await fb({ text: 'Nagyon ötletes a definíció!\nA második szó kicsit nehéz.\u0007' }, erJar);
  check('visszajelzés: 200', r.status === 200, `(${r.status})`);
  const nn = await myNotifs(kkJar);
  const fbN = nn.find((n) => /^Értékelő Ede visszajelzést küldött a Titkosírásodhoz/.test(n.text));
  check('a beküldő személyes értesítést kap a visszajelzés szövegével (sortöréssel, vezérlőkarakter nélkül), a küldő felhasználónevével, a rejtvény linkjével, válaszolhatóan (e-mail-cím nélkül)', nn.length === before + 1 && !!fbN && fbN.text.includes('„Közösségi próba kérdés?”') && fbN.text.endsWith('Nagyon ötletes a definíció!\nA második szó kicsit nehéz.') && fbN.href === `/kozossegi/${kItem.id}` && fbN.canReply === true && fbN.fromName === 'Értékelő Ede' && !JSON.stringify(nn).includes('@'), JSON.stringify(fbN));
  // válasz a profilból, és arra is lehet válaszolni
  const rp = (b, jar) => cPost('/api/notifications/reply', b, jar);
  r = await rp({ id: fbN.id, text: 'Köszönöm!' }); check('válasz vendégként: 401', r.status === 401);
  r = await rp({ id: fbN.id, text: 'Köszönöm!' }, erJar); check('más értesítésére nem lehet válaszolni: 404', r.status === 404);
  const noFrom = nn.find((n) => !n.canReply);
  if (noFrom) { r = await rp({ id: noFrom.id, text: 'Hé' }, kkJar); check('küldő nélküli értesítésre (pl. értékelés) nem lehet válaszolni: 404', r.status === 404); }
  r = await rp({ id: fbN.id, text: '   ' }, kkJar); check('üres válasz: 400', r.status === 400);
  r = await rp({ id: fbN.id, text: 'Köszönöm, örülök neki!\nJavítok rajta.' }, kkJar); check('válasz a visszajelzésre: 200', r.status === 200, `(${r.status})`);
  const en = await myNotifs(erJar);
  const ans = en.find((n) => /^Közösségi Kata válaszolt neked: Köszönöm, örülök neki!\nJavítok rajta\.$/.test(n.text));
  check('a visszajelzés küldője megkapja a választ (a válaszoló nevével, a rejtvény linkjével), és ő is válaszolhat', !!ans && ans.canReply === true && ans.fromName === 'Közösségi Kata' && ans.href === `/kozossegi/${kItem.id}`, JSON.stringify(en));
  r = await rp({ id: ans.id, text: 'Szívesen!' }, erJar);
  check('a válaszra is lehet válaszolni', r.status === 200 && (await myNotifs(kkJar)).some((n) => n.text === 'Értékelő Ede válaszolt neked: Szívesen!'), `(${r.status})`);
  await fb({ text: 'Második' }, erJar); await fb({ text: 'Harmadik' }, erJar);
  r = await fb({ text: 'Negyedik' }, erJar); check('egy rejtvényre naponta legfeljebb 3 visszajelzés: 429', r.status === 429, `(${r.status})`);
}
// Beemelés adminként
r = await post('/api/admin/community', { id: kItem.id }, { cookie: erJar.header() }); check('beemelés nem adminként: 401', r.status === 401);
r = await post('/api/admin/community', { id: kItem.id }, adm); j = await r.json();
check('beemelés adminként: 200, értesítés ment', r.status === 200 && j.notified === true);
const promotedId = j.puzzleId;
let mainList = (await (await fetch(BASE + '/api/admin/puzzles', { headers: adm })).json()).puzzles;
check('a fő lista végére került egy másolat', mainList.at(-1)?.id === promotedId && mainList.at(-1).answer === 'KOS JUH');
r = await post('/api/admin/community', { id: kItem.id }, adm); check('másodszor nem emelhető be: 409', r.status === 409);
// Szerkesztés a Profilomból: csak a beküldő; a megfejtések, értékelések, reakciók megmaradnak, a
// beemelt (napi) példány nem változik.
const patch = (body, jar) => fetch(BASE + `/api/community/${kItem.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json', ...(jar ? { cookie: jar.header() } : {}) }, body: JSON.stringify(body) });
const solvedBefore = await redis.hlen(`community:solved:${kItem.id}`);
r = await patch({ clue: 'Átírt kérdés?', answer: 'KOS BIRKA' }); check('szerkesztés bejelentkezés nélkül: 401', r.status === 401);
r = await patch({ clue: 'Átírt kérdés?', answer: 'KOS BIRKA' }, erJar); check('más nem szerkesztheti: 403', r.status === 403, `(${r.status})`);
r = await patch({ clue: '', answer: 'KOS BIRKA' }, kkJar); check('üres szöveggel nem menthető: 400', r.status === 400);
r = await patch({ clue: 'Átírt kérdés?', answer: 'KOS BIRKA', hints: { definicio: 'állatok', fodder: 'kos' }, hintWords: { definicio: [0], fodder: [1, 99999] } }, kkJar);
check('a beküldő szerkesztheti: 200', r.status === 200, `(${r.status})`);
const edited = JSON.parse(await redis.get('submissions:list')).find((x) => x.id === kItem.id);
check('a módosítás elmentve (szöveg, megfejtés, tippek, kijelölt szavak, időpont)', edited.clue === 'Átírt kérdés?' && edited.answer === 'KOS BIRKA' && edited.hints.fodder === 'kos' && JSON.stringify(edited.hintWords.fodder) === '[1]' && !!edited.editedAt && edited.submitterEmail && edited.createdAt, JSON.stringify(edited));
j = await (await fetch(BASE + '/api/account/my-submissions', { headers: { cookie: kkJar.header() } })).json();
const mySub2 = j.submissions?.find((x) => x.id === kItem.id);
check('a korábbi értékelések és reakciók megmaradnak, a megfejtők is', mySub2?.ratingCount === 3 && mySub2.reactionCount === 2 && (await redis.hlen(`community:solved:${kItem.id}`)) === solvedBefore && solvedBefore > 0);
check('a Profilom a szerkesztéshez a tippeket is adja', mySub2?.hints?.definicio === 'állatok' && JSON.stringify(mySub2.hintWords?.definicio) === '[0]');
mainList = (await (await fetch(BASE + '/api/admin/puzzles', { headers: adm })).json()).puzzles;
check('a beemelt (napi) példány nem változik', mainList.find((x) => x.id === promotedId)?.answer === 'KOS JUH');
await post('/api/admin/puzzles', { puzzles: mainList.filter((x) => x.id !== promotedId) }, adm);
check('ha a beemelt másolatot törlik a fő listából, a "bekerült" értesítés is visszavonódik', !(await myNotifs(kkJar)).some((n) => /napi titkosírások közé/.test(n.text)));
// Törlés: más nem törölheti, a beküldő igen
r = await fetch(BASE + `/api/community/${kItem.id}`, { method: 'DELETE', headers: { cookie: erJar.header() } });
check('más felhasználó nem törölheti: 403', r.status === 403, `(${r.status})`);
r = await fetch(BASE + `/api/community/${kItem.id}`, { method: 'DELETE', headers: { cookie: kkJar.header() } });
check('a beküldő törölheti a sajátját: 200', r.status === 200);
check('törlés után eltűnik, az értékelések és a kapcsolódó értesítések is törlődnek', !(await (await fetch(BASE + '/api/community', { headers: { cookie: erJar.header() } })).json()).items.some((x) => x.id === kItem.id) && (await redis.keys(`community:*:${kItem.id}`)).length === 0 && !(await myNotifs(kkJar)).some((n) => /csillagra|reagált/.test(n.text)));
r = await fetch(BASE + `/api/community/${legacyItem.id}`, { method: 'DELETE', headers: { cookie: erJar.header() } });
check('admin munkamenet nélkül másét nem törölheti', r.status === 403);
r = await fetch(BASE + `/api/community/${legacyItem.id}`, { method: 'DELETE', headers: adm });
check('admin törölheti bármelyiket: 200', r.status === 200);
r = await fetch(BASE + '/api/account/export', { headers: { cookie: er2Jar.header() } });
const exp2 = await r.text();
check('az adatexport nem tartalmazza a régi visszajelzés/elutasítás mezőket', !/rejectedSubmissions/.test(exp2));
r = await fetch(BASE + '/sitemap.xml'); check('az oldaltérképen szerepel a /kozossegi', /\/kozossegi/.test(await r.text()));
r = await fetch(BASE + '/privacy'); const priv = await r.text();
check('az adatkezelési tájékoztató leírja a közösségi titkosírásokat és az értesítéseket', /Közösségi Titkosírások/.test(priv) && /Személyes értesítések/.test(priv));
r = await post('/api/admin/feedback', { puzzleId: 'x' }, adm); check('a régi visszajelzés-végpont megszűnt: 404', r.status === 404, `(${r.status})`);
r = await post('/api/admin/reject', { id: 'x' }, adm); check('a régi elutasítás-végpont megszűnt: 404', r.status === 404, `(${r.status})`);

section('Fejléc hamburger menü nélkül, Statisztikáim a Profilomban');
r = await fetch(BASE + '/'); const navHtml = await r.text();
check('nincs hamburger menü', !/Menü megnyitása/.test(navHtml) && !/drawer-panel/.test(navHtml));
r = await fetch(BASE + '/stats', { redirect: 'manual' });
check('a /stats oldal a Profilomra irányít át', [307, 308].includes(r.status) && /\/account$/.test(r.headers.get('location') || ''), `(${r.status} ${r.headers.get('location')})`);
check('a közösség ikon elérhető', (await fetch(BASE + '/icons/Kozossegi.png')).status === 200);

section('Favicon (keresők és régebbi böngészők számára is)');
r = await fetch(BASE + '/favicon.ico'); const icoBuf = Buffer.from(await r.arrayBuffer());
check('a /favicon.ico elérhető, valódi ICO fájl (16, 32, 48 px)', r.status === 200 && icoBuf.readUInt16LE(2) === 1 && icoBuf.readUInt16LE(4) >= 3, `(${r.status})`);
r = await fetch(BASE + '/'); const icoHtml = await r.text();
check('a főoldal hirdeti a faviconokat (ico és 192 px-es png)', /rel="icon" href="\/favicon\.ico/.test(icoHtml) && /rel="icon" href="\/icon\.png[^"]*" sizes="192x192"/.test(icoHtml));
r = await fetch(BASE + '/robots.txt'); const rob = await r.text();
check('a robots.txt nem tiltja a faviconokat', !/Disallow: \/(icon|favicon)/.test(rob));

section('Közösségi titkosírás megosztott linkje');
r = await fetch(BASE + '/kozossegi?r=valami_azonosito-1'); check('a megosztott link oldala betölt (200)', r.status === 200);
r = await fetch(BASE + '/kozossegi?r=%3Cscript%3E'); check('hibás azonosítóval is biztonságosan betölt', r.status === 200 && !(await r.text()).includes('<script>alert'));

section('Közösségi: értesítés-elárasztás ellen, megfejtett-jelzés a listában');
await seedUser('spam-szerzo@teszt.hu', 'Spam-Szerzo-1', { name: 'Szerző Szilvi' });
const ssJar = (await credLogin('spam-szerzo@teszt.hu', 'Spam-Szerzo-1')).jar;
await seedUser('spam-reagalo@teszt.hu', 'Spam-Reagalo-1', { name: 'Reagáló Rudi' });
const srJar = (await credLogin('spam-reagalo@teszt.hu', 'Spam-Reagalo-1')).jar;
r = await post('/api/submissions', { clue: 'Spam ellen próba?', answer: 'IGEN' }, { cookie: ssJar.header() });
const spId = JSON.parse(await redis.get('submissions:list')).find((x) => x.clue === 'Spam ellen próba?')?.id;
await post(`/api/community/${spId}/solve`, { answer: 'IGEN' }, { cookie: srJar.header() });
for (const [k, v] of [[0, 3], [1, 4], [2, 5], [3, 2], [0, 1]]) await post(`/api/community/${spId}/rate`, { reaction: k, stars: v }, { cookie: srJar.header() });
await post(`/api/community/${spId}/rate`, { reaction: null }, { cookie: srJar.header() });
await post(`/api/community/${spId}/rate`, { reaction: 6 }, { cookie: srJar.header() });
j = await (await fetch(BASE + '/api/notifications/mine', { headers: { cookie: ssJar.header() } })).json();
const spN = (j.notifications || []).filter((n) => /Spam ellen/.test(n.text));
check('ide-oda kapcsolgatott reakció és értékelés: legfeljebb 1 értékelés- és 1 reakció-értesítés', spN.length === 2 && spN.filter((n) => /csillagra/.test(n.text)).length === 1 && spN.filter((n) => /reagált/.test(n.text)).length === 1, `(${spN.length})`);
j = await (await fetch(BASE + '/api/community', { headers: { cookie: srJar.header() } })).json();
check('a listában jelölve, melyiket fejtette meg', j.items.find((x) => x.id === spId)?.solved === true);
j = await (await fetch(BASE + '/api/community', { headers: { cookie: ssJar.header() } })).json();
check('más (aki nem fejtette meg) nem kap pipát', j.items.find((x) => x.id === spId)?.solved === false);
j = await (await fetch(BASE + '/api/community')).json();
check('vendégnél nincs megfejtett-jelzés', j.items.every((x) => x.solved === false));
r = await fetch(BASE + `/api/community/${spId}`, { method: 'DELETE', headers: { cookie: ssJar.header() } });
check('törléskor az értesítési jelzők is törlődnek', r.status === 200 && !(await redis.get(`community:notified:${spId}`)) && (await redis.keys(`community:*:${spId}`)).length === 0);
r = await fetch(BASE + '/'); const homeH2 = await r.text();
check('a főoldal a Kisokosra linkel, külön Tutorial gomb nincs', !/href="\/tutorial"/.test(homeH2) && !/href="\/help"/.test(homeH2));

section('Új trófeák szerveroldali tényei, "bekerült" jelzés, Új! jelzés adatai');
await seedUser('liga@teszt.hu', 'Liga-Jelszo-1', { name: 'Liga Lili' });
const ligaJar = (await credLogin('liga@teszt.hu', 'Liga-Jelszo-1')).jar;
j = await (await fetch(BASE + '/api/achievements/facts', { headers: { cookie: ligaJar.header() } })).json();
check('kezdetben se közösségi megfejtés, se napi titkosírásba került rejtvény', j.communitySolved === false && j.communitySolvedCount === 0 && j.bigLeagues === false, JSON.stringify(j));
r = await post('/api/submissions', { clue: 'Liga próba?', answer: 'LIGA' }, { cookie: ligaJar.header() });
const ligaId = JSON.parse(await redis.get('submissions:list')).find((x) => x.clue === 'Liga próba?')?.id;
j = await (await fetch(BASE + '/api/community/count')).json();
check('a darabszám-végpont a legutóbbi beküldés idejét is adja (az Új! jelzéshez)', typeof j.latestAt === 'number' && j.latestAt > Date.now() - 60000);
r = await post('/api/admin/community', { id: ligaId }, adm); j = await r.json(); const ligaPz = j.puzzleId;
j = await (await fetch(BASE + '/api/community', { headers: { cookie: ligaJar.header() } })).json();
check('beemelés után, megjelenés előtt még nincs "bekerült" jelzés', j.items.find((x) => x.id === ligaId)?.promoted === false);
const hist2 = JSON.parse((await redis.get('rotation:history')) || '[]');
hist2.push({ id: ligaPz, clue: 'Liga próba?', answer: 'LIGA', shownDate: '2020-01-01', hints: {} });
await redis.set('rotation:history', JSON.stringify(hist2));
j = await (await fetch(BASE + '/api/community', { headers: { cookie: ligaJar.header() } })).json();
check('napi rejtvényként megjelenés után (archívumban): "bekerült" jelzés', j.items.find((x) => x.id === ligaId)?.promoted === true);
j = await (await fetch(BASE + '/api/achievements/facts', { headers: { cookie: ligaJar.header() } })).json();
check('"A nagy ligák": a szerver szerint bekerült a rejtvénye', j.bigLeagues === true);
const otherSub = JSON.parse(await redis.get('submissions:list')).find((x) => x.id !== ligaId);
if (otherSub) {
  await post(`/api/community/${otherSub.id}/solve`, { answer: otherSub.answer }, { cookie: ligaJar.header() });
  j = await (await fetch(BASE + '/api/achievements/facts', { headers: { cookie: ligaJar.header() } })).json();
  check('"Közösségi": a szerver szerint megfejtett egy közösségi rejtvényt', j.communitySolved === true && j.communitySolvedCount === 1, JSON.stringify(j));
}
// A közösségi megfejtések száma (az 1, 5, 10 közösségi megfejtés trófeákhoz).
const others = JSON.parse(await redis.get('submissions:list')).filter((x) => x.id !== ligaId).slice(0, 6);
for (const o of others) await post(`/api/community/${o.id}/solve`, { answer: o.answer }, { cookie: ligaJar.header() });
j = await (await fetch(BASE + '/api/achievements/facts', { headers: { cookie: ligaJar.header() } })).json();
check('a szerver a közösségi megfejtések számát is adja', j.communitySolvedCount === others.length && others.length >= 5, JSON.stringify(j));
j = await (await fetch(BASE + '/api/achievements/facts')).json();
check('vendégnek üres válasz', Object.keys(j).length === 0);
r = await fetch(BASE + '/submit'); check('a beküldés oldal címe: Közösségi rejtvény beküldése', /Közösségi rejtvény beküldése/.test(await r.text()));

section('Közösségi "Új!" jelzés bejelentkezve a szerveren, RIP reakció');
await seedUser('uj-jelzes@teszt.hu', 'Uj-Jelzes-1', { name: 'Új Jelző' });
const ujJar = (await credLogin('uj-jelzes@teszt.hu', 'Uj-Jelzes-1')).jar;
j = await (await fetch(BASE + '/api/community/seen', { headers: { cookie: ujJar.header() } })).json();
check('még nem látta: van újdonság', j.latestAt > 0 && j.seenAt === 0 && j.latestAt > j.seenAt, JSON.stringify(j));
r = await post('/api/community/seen', {}, { cookie: ujJar.header() });
j = await (await fetch(BASE + '/api/community/seen', { headers: { cookie: ujJar.header() } })).json();
check('megnézés után nincs újdonság (a szerveren tárolva, újbóli bejelentkezés után is)', j.seenAt === j.latestAt);
const ujJar2 = (await credLogin('uj-jelzes@teszt.hu', 'Uj-Jelzes-1')).jar;
j = await (await fetch(BASE + '/api/community/seen', { headers: { cookie: ujJar2.header() } })).json();
check('kijelentkezés és újbóli belépés után sincs újra "Új!"', j.seenAt === j.latestAt);
r = await fetch(BASE + '/api/community/seen'); check('vendégnek: 401 (ő az eszközén tárolja)', r.status === 401);
check('megnézés után az új (nem látott, meg nem fejtett) titkosírások száma 0', j.newCount === 0, JSON.stringify(j));
{
  await seedUser('friss-bekuldo@teszt.hu', 'Friss-Bekuldo-1', { name: 'Friss Beküldő' });
  const fbkJar = (await credLogin('friss-bekuldo@teszt.hu', 'Friss-Bekuldo-1')).jar;
  await post('/api/community/seen', {}, { cookie: fbkJar.header() });
  await new Promise((res) => setTimeout(res, 5));
  r = await post('/api/submissions', { clue: 'Új jelzés próbája?', answer: 'JELZES', hints: {} }, { cookie: fbkJar.header() });
  const fresh = JSON.parse(await redis.get('submissions:list')).find((x) => x.clue === 'Új jelzés próbája?');
  j = await (await fetch(BASE + '/api/community/seen', { headers: { cookie: ujJar.header() } })).json();
  check('új közösségi titkosírás után: 1 új (a gombon „Új!”)', r.status === 200 && !!fresh && j.newCount === 1, `${r.status} ${JSON.stringify(j)}`);
  j = await (await fetch(BASE + '/api/community/seen', { headers: { cookie: fbkJar.header() } })).json();
  check('a saját beküldése nem számít újnak', j.newCount === 0 && j.latestAt > j.seenAt, JSON.stringify(j));
  await post(`/api/community/${fresh.id}/solve`, { answer: 'JELZES' }, { cookie: ujJar.header() });
  j = await (await fetch(BASE + '/api/community/seen', { headers: { cookie: ujJar.header() } })).json();
  check('a megfejtett nem számít újnak (akkor sem, ha a listát még nem nézte meg)', j.newCount === 0 && j.latestAt > j.seenAt, JSON.stringify(j));
}
const ripSub = JSON.parse(await redis.get('submissions:list'))[0];
await post(`/api/community/${ripSub.id}/solve`, { answer: ripSub.answer }, { cookie: ujJar.header() });
r = await post(`/api/community/${ripSub.id}/rate`, { reaction: 10 }, { cookie: ujJar.header() }); j = await r.json();
check('a 11. reakció (🪦) is megadható (régi sorszámmal)', r.status === 200 && j.reactions['🪦'] >= 1);
r = await post(`/api/community/${ripSub.id}/rate`, { reaction: '🦄' }, { cookie: ujJar.header() }); j = await r.json();
check('közösségi: a teljes készletből is lehet reagálni (emojival)', r.status === 200 && j.reactions['🦄'] === 1 && !j.reactions['🪦'], JSON.stringify(j.reactions));
r = await post(`/api/community/${ripSub.id}/rate`, { reaction: 'nem emoji' }, { cookie: ujJar.header() }); check('közösségi: nem emoji szöveg: 400', r.status === 400);
r = await post(`/api/community/${ripSub.id}/rate`, { reaction: 11 }, { cookie: ujJar.header() }); check('a 12. már érvénytelen: 400', r.status === 400);

section('Tutorial: Kezdetek szakasz');
await seedUser('kezdo@teszt.hu', 'Kezdo-Jelszo-1', { name: 'Kezdő Kata' });
const kdJar = (await credLogin('kezdo@teszt.hu', 'Kezdo-Jelszo-1')).jar;
r = await post('/api/account/tutorial', { kezdetek: 5, joker: 9 }, { cookie: kdJar.header() });
const kdUid = JSON.parse(await redis.get('au:userByEmail:kezdo@teszt.hu'));
const kdTut = JSON.parse((await redis.get(`tutorial:${kdUid}`)) || (await redis.get(`progress:tutorial:${kdUid}`)) || 'null');
r = await fetch(BASE + '/api/account/tutorial', { headers: { cookie: kdJar.header() } }); j = await r.json().catch(() => ({}));
const kdState = j.tutorial || j.progress || j;
check('a Kezdetek haladása mentődik, a maximumra (1) vágva; a Joker 3-ra (a Dobó-feladattal 3 gyakorlata van)', kdState.kezdetek === 1 && kdState.joker === 3, JSON.stringify(kdState));
r = await fetch(BASE + '/kisokos'); check('a Kisokos oldal betölt', r.status === 200);

section('Közösségi posztolás (Facebook, Instagram) hamis Graph API-val');
{
  const http = await import('node:http');
  const fs = await import('node:fs');
  const graphLog = [];
  let failIgMedia = false;
  let containerPolls = 0;
  const graphSrv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      const u = new URL(req.url, 'http://x');
      graphLog.push({ method: req.method, path: u.pathname, query: u.search, auth: req.headers.authorization || '', body: Object.fromEntries(new URLSearchParams(body)) });
      const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
      if (req.method === 'POST' && u.pathname === '/111/photos') return send(200, { id: 'ph1', post_id: '111_p1' });
      if (req.method === 'POST' && u.pathname === '/111_p1/comments') return send(200, { id: 'c1' });
      if (req.method === 'POST' && u.pathname === '/178/media') {
        if (failIgMedia) return send(400, { error: { message: 'Hamis Instagram-hiba', code: 9004 } });
        return send(200, { id: 'ct1' });
      }
      if (req.method === 'GET' && u.pathname === '/ct1') return send(200, { status_code: ++containerPolls < 2 ? 'IN_PROGRESS' : 'FINISHED' });
      if (req.method === 'POST' && u.pathname === '/178/media_publish') return send(200, { id: 'm1' });
      send(404, { error: { message: 'ismeretlen végpont' } });
    });
  });
  await new Promise((ok) => graphSrv.listen(3199, '127.0.0.1', ok));
  const cron = (auth) => fetch(BASE + '/api/cron/social', { headers: auth ? { authorization: auth } : {} });
  const posts = () => graphLog.filter((g) => g.method === 'POST');

  r = await cron(); check('cron hitelesítés nélkül: 401', r.status === 401);
  r = await cron('Bearer rossz-titok'); check('cron rossz titokkal: 401', r.status === 401);
  check('a hibás hívások nem érték el a Graph API-t', graphLog.length === 0);

  await redis.del('social:fb:' + budapestToday, 'social:ig:' + budapestToday, 'social:fbcombo:' + budapestToday, 'social:seq:fb', 'social:seq:ig');
  // A megszűnt kommentek egyszeri törléséhez: régi komment-listák és mellettük más kulcsok.
  await redis.rpush('comments:2026-01-01', JSON.stringify({ id: 'a', text: 'régi' }), JSON.stringify({ id: 'b', text: 'régi 2' }));
  await redis.rpush('comments:2026-01-02', JSON.stringify({ id: 'c', text: 'régi 3' }));
  await redis.rpush('comments:nem-datum', 'marad');
  await redis.set('comments:2026-01-03', 'nem lista, marad');
  await redis.set('commentsx:2026-01-01', 'marad');
  await redis.hset('community:reactions:valami', 'u:1', '2');
  const keysBefore = (await redis.keys('*')).filter((k) => !/^comments:2026-01-0[12]$/.test(k) && !k.startsWith('szo:puzzle:') && k !== 'szo:used').sort();
  const today = await getPuzzle();
  r = await cron('Bearer helyi-cron-titok'); j = await r.json();
  check('cron helyes titokkal: 200, mindkét platform rendben', r.status === 200 && j.fb?.status === 'ok' && j.ig?.status === 'ok' && j.fb.postId === '111_p1' && j.ig.mediaId === 'm1', JSON.stringify(j));
  check('a mai (budapesti) napra posztol', j.date === budapestToday);
  const photo = posts().find((g) => g.path === '/111/photos' && /\/api\/social\/card/.test(g.body.url));
  const combo = posts().find((g) => g.path === '/111/photos' && /\/api\/social\/combo-card/.test(g.body.url));
  const tOf = (u) => (String(u).match(/[?&]t=(light|dark)/) || [])[1];
  check('Facebook: naponta két poszt – titkosírás és szókereső + szólánc –, a kettő témája eltér', j.fbCombo?.status === 'ok' && combo && /^Mai Szókereső és Szólánc - /.test(combo.body.caption) && tOf(photo?.body.url) && tOf(combo.body.url) && tOf(photo.body.url) !== tOf(combo.body.url), JSON.stringify({ j, c: combo?.body }));
  check('a két facebookos poszt sorrendje a nap sorszámától függ (naponta cserélődik)', Array.isArray(j.fbOrder) && j.fbOrder.length === 2 && new Set(j.fbOrder).size === 2);
  {
    const cms = posts().filter((g) => /\/comments$/.test(g.path)).map((g) => g.body.message);
    const szoC = cms.filter((m) => /\/szokereso$/.test(m)), lancC = cms.filter((m) => /\/szolanc$/.test(m));
    check('szókereső + szólánc poszt: a két játék linkje két külön hozzászólásban', szoC.length === 1 && lancC.length === 1 && !cms.some((m) => /\/szokereso/.test(m) && /\/szolanc/.test(m)), JSON.stringify(cms));
  }
  {
    const ci = await fetch(combo.body.url); const cb = Buffer.from(await ci.arrayBuffer());
    check('szókereső + szólánc kép: PNG 1200×630', ci.status === 200 && cb.readUInt32BE(16) === 1200 && cb.readUInt32BE(20) === 630);
    const fut = await fetch(`${BASE}/api/social/combo-card?d=2099-01-01&t=light`); check('szókereső + szólánc kép jövőbeli napra: 404', fut.status === 404);
  }
  const comment = posts().find((g) => g.path === '/111_p1/comments');
  const media = posts().find((g) => g.path === '/178/media');
  const publish = posts().find((g) => g.path === '/178/media_publish');
  check('Facebook: fotó a napi képpel (a tartalom lenyomatával és a témával)', photo && new RegExp(`^${BASE}/api/social/card\\?d=${budapestToday}&f=fb&v=[a-f0-9]{12}&t=(light|dark)$`).test(photo.body.url), JSON.stringify(photo?.body));
  check('Facebook: az Instagram hashtagjei is', photo && photo.body.caption.includes('#kriptikusrejtvény #napirejtvény #fejtörő #magyarrejtvény #napititkos'));
  check('a poszt szövegében a rejtvény és a betűszám szerepel, a megfejtés nem', photo && photo.body.caption.includes(today.puzzle.clue) && /\(\d+(,\d+)*\)/.test(photo.body.caption) && !photo.body.caption.includes(today.puzzle.answer));
  check('Facebook: az első hozzászólás a linkkel', comment && comment.body.message.includes(BASE));
  check('Instagram: konténer a JPEG képpel, a link nélkül (nem kattintható ott)', media && new RegExp(`^${BASE}/api/social/card\\?d=${budapestToday}&f=ig&v=[a-f0-9]{12}&t=(light|dark)$`).test(media.body.image_url) && /profilban/.test(media.body.caption) && !media.body.caption.includes(today.puzzle.answer));
  const maint = j.maintenance?.legacyComments;
  check('karbantartás: a régi kommentek törölve (2 lista, 3 komment)', maint?.deletedKeys === 2 && maint?.deletedComments === 3, JSON.stringify(j.maintenance));
  // (a posztolás a napi szókereső rácsát is előállíthatja, ha még nem készült el: az nem karbantartás)
  const keysAfter = (await redis.keys('*')).filter((k) => !k.startsWith('social:') && !k.startsWith('maintenance:') && !k.startsWith('rl:') && !k.startsWith('lock:') && !k.startsWith('szo:puzzle:') && k !== 'szo:used').sort();
  check('karbantartás: minden más kulcs érintetlen (a nem dátumos és a nem lista komment-kulcs is)', JSON.stringify(keysAfter) === JSON.stringify(keysBefore.filter((k) => !k.startsWith('rl:') && !k.startsWith('lock:'))) && (await redis.get('comments:2026-01-03')) === 'nem lista, marad' && (await redis.lrange('comments:nem-datum', 0, -1))[0] === 'marad' && (await redis.hget('community:reactions:valami', 'u:1')) === '2', JSON.stringify({ új: keysAfter.filter((k) => !keysBefore.includes(k)), hiányzik: keysBefore.filter((k) => !keysAfter.includes(k) && !k.startsWith('rl:')) }));
  check('Instagram: a feldolgozást megvárja, majd publikál', containerPolls >= 2 && publish && publish.body.creation_id === 'ct1');
  check('a token csak fejlécben megy, URL-ben soha', graphLog.every((g) => g.auth === 'Bearer helyi-oldal-token' && !/token/i.test(g.query)));
  const fbFlag = JSON.parse(await redis.get('social:fb:' + budapestToday));
  const fbTtl = await redis.ttl('social:fb:' + budapestToday);
  check('a jelzők Redisben, lejárattal (legfeljebb 8 nap)', fbFlag?.postId === '111_p1' && fbFlag?.commentId === 'c1' && fbTtl > 0 && fbTtl <= 8 * 86400, `${JSON.stringify(fbFlag)} ttl=${fbTtl}`);

  const before = posts().length;
  r = await cron('Bearer helyi-cron-titok'); j = await r.json();
  check('ismételt futás aznap: nem posztol újra', r.status === 200 && posts().length === before && j.fb.status === 'ok' && j.ig.status === 'ok');
  check('karbantartás csak egyszer fut', j.maintenance?.legacyComments?.skipped === true && j.maintenance.legacyComments.deletedKeys === 2, JSON.stringify(j.maintenance));

  await redis.del('social:ig:' + budapestToday);
  failIgMedia = true;
  const before2 = posts().length;
  r = await cron('Bearer helyi-cron-titok'); j = await r.json();
  check('Instagram-hiba: 500, a hiba szövegével; a Facebook rendben marad', r.status === 500 && j.ig.status === 'error' && /Hamis Instagram-hiba/.test(j.ig.error) && j.fb.status === 'ok', JSON.stringify(j));
  check('a hiba miatt a Facebookra nem megy újra poszt', posts().slice(before2).every((g) => g.path.startsWith('/178/')));
  failIgMedia = false;
  r = await cron('Bearer helyi-cron-titok'); j = await r.json();
  check('kézi újrafuttatással az Instagram pótolható', r.status === 200 && j.ig.status === 'ok');

  // A posztolás előtti admin-módosítás (a mai rejtvény szövegének és beküldőjének átírása) a képen
  // és a szövegben is megjelenik, és a kép új címet (lenyomatot) kap.
  const oldUrl = photo.body.url;
  const oldPng = Buffer.from(await (await fetch(oldUrl)).arrayBuffer());
  const plist = JSON.parse(await redis.get('puzzles:list'));
  const savedList = JSON.stringify(plist);
  const cur = plist.find((p) => p.id === today.puzzle.id);
  cur.clue = 'Javított szöveg posztolás előtt.';
  cur.submittedBy = 'Beküldő Béla';
  cur.difficulty = 4;
  await redis.set('puzzles:list', JSON.stringify(plist));
  await redis.del('social:fb:' + budapestToday, 'social:ig:' + budapestToday, 'social:fbcombo:' + budapestToday);
  const before3 = posts().length;
  r = await cron('Bearer helyi-cron-titok'); j = await r.json();
  const photo2 = posts().slice(before3).find((g) => g.path === '/111/photos' && /\/api\/social\/card/.test(g.body.url));
  const media2 = posts().slice(before3).find((g) => g.path === '/178/media');
  check('módosítás után: a szövegben az új rejtvény és a beküldő', r.status === 200 && photo2?.body.caption.includes('„Javított szöveg posztolás előtt.”') && /\nBeküldte: Beküldő Béla\n/.test(photo2.body.caption) && /Beküldte: Beküldő Béla/.test(media2?.body.caption || ''), photo2?.body.caption);
  check('módosítás után: új képcím (más lenyomat)', photo2 && photo2.body.url !== oldUrl);
  check('a poszt "Mai rejtvényünk" sorral, dátummal kezdődik, és benne a nehézség', /^Mai rejtvényünk - \d{4}\. \d{2}\. \d{2}\.\n/.test(photo2?.body.caption || '') && /\nNehézség: 4\/5\n/.test(photo2.body.caption) && /\nNehézség: 4\/5\n/.test(media2?.body.caption || ''), photo2?.body.caption);
  const live = await getPuzzle();
  check('a napi rejtvény API-ja a nehézséget is adja', live.puzzle.difficulty === 4, String(live.puzzle.difficulty));
  const newPng = Buffer.from(await (await fetch(photo2.body.url)).arrayBuffer());
  check('módosítás után: a kép is az új szöveggel készül (eltér a korábbitól)', newPng.length > 0 && !newPng.equals(oldPng));
  await redis.set('puzzles:list', savedList);

  // Téma: a közös világos/sötét ritmusból (a kép a címében kapott témával készül).
  const sharp = require('sharp');
  const hist = JSON.parse(await redis.get('rotation:history'));
  const dayNo = hist.map((h) => h.shownDate).lastIndexOf(budapestToday) + 1;
  const px = (await sharp(newPng).removeAlpha().extract({ left: 2, top: 2, width: 1, height: 1 }).raw().toBuffer()).toString('hex');
  const t2 = tOf(photo2.body.url);
  // Alkalmi időszakban (karácsony, szilveszter stb., lib/season.js) a posztkép az alkalom színeivel készül.
  const paperOf = (light, d) => {
    const sp = SEASON_THEMES[seasonFor(d)]?.[light ? 'light' : 'dark']?.paper;
    return sp ? sp.slice(1).toLowerCase() : light ? 'f0f0fc' : '16121e';
  };
  check(`téma: a kép háttere a poszt témája (${t2})`, px === paperOf(t2 === 'light', budapestToday), px);
  const shiftedDate = (() => { const d = new Date(budapestToday + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); })();
  if (!hist.some((h) => h.shownDate === shiftedDate)) {
    hist.splice(hist.length - 1, 0, { ...hist[hist.length - 1], shownDate: shiftedDate });
    await redis.set('rotation:history', JSON.stringify(hist));
  }
  const h2 = JSON.parse(await redis.get('rotation:history'));
  const prevNo = h2.map((h) => h.shownDate).lastIndexOf(shiftedDate) + 1;
  const prevPng = Buffer.from(await (await fetch(`${BASE}/api/social/card?d=${shiftedDate}&f=fb`)).arrayBuffer());
  const px2 = (await sharp(prevPng).removeAlpha().extract({ left: 2, top: 2, width: 1, height: 1 }).raw().toBuffer()).toString('hex');
  check(`téma: a(z) ${prevNo}. napon (előző nap) ${prevNo % 2 ? 'világos' : 'sötét'} háttér`, px2 === paperOf(prevNo % 2 === 1, shiftedDate), `${prevNo}: ${px2}`);

  r = await fetch(`${BASE}/api/social/card?d=${budapestToday}&f=fb`);
  const fbImg = Buffer.from(await r.arrayBuffer());
  check('posztkép (Facebook): PNG, 1200×630', r.status === 200 && r.headers.get('content-type') === 'image/png' && fbImg.readUInt32BE(16) === 1200 && fbImg.readUInt32BE(20) === 630);
  // a „Fejtsd meg: napititkos.hu” alatt a beküldő neve (ha van): a kép megváltozik tőle
  {
    const hs = await redis.get('rotation:history');
    const hh = JSON.parse(hs);
    const ti = hh.map((h) => h.shownDate).lastIndexOf(budapestToday);
    if (ti >= 0) {
      const base0 = { ...hh[ti] }; delete base0.submittedBy;
      hh[ti] = base0; await redis.set('rotation:history', JSON.stringify(hh));
      // az élő listában is (ha a mai rejtvény ott is szerepel, az számít)
      const ls = await redis.get('puzzles:list');
      const ll = JSON.parse(ls || '[]').map((p) => (p.id === base0.id ? { ...p, submittedBy: '' } : p));
      await redis.set('puzzles:list', JSON.stringify(ll));
      const without = Buffer.from(await (await fetch(`${BASE}/api/social/card?d=${budapestToday}&f=fb&v=nb1`)).arrayBuffer());
      hh[ti] = { ...base0, submittedBy: 'Kitalált Beküldő' }; await redis.set('rotation:history', JSON.stringify(hh));
      await redis.set('puzzles:list', JSON.stringify(ll.map((p) => (p.id === base0.id ? { ...p, submittedBy: 'Kitalált Beküldő' } : p))));
      const withBy = Buffer.from(await (await fetch(`${BASE}/api/social/card?d=${budapestToday}&f=fb&v=nb2`)).arrayBuffer());
      check('posztkép: a beküldő neve a „Fejtsd meg: napititkos.hu” alatt megjelenik', !without.equals(withBy) && withBy.readUInt32BE(20) === 630, `${without.length} ${withBy.length} ${without.slice(0, 40).toString()}`);
      await redis.set('rotation:history', hs);
      if (ls == null) await redis.del('puzzles:list'); else await redis.set('puzzles:list', ls);
    }
  }
  r = await fetch(`${BASE}/api/social/card?d=${budapestToday}&f=ig`);
  const igImg = Buffer.from(await r.arrayBuffer());
  let igDims = null;
  for (let i = 2; i < igImg.length - 9; ) {
    if (igImg[i] !== 0xff) break;
    const m = igImg[i + 1];
    if (m >= 0xc0 && m <= 0xc3) { igDims = [igImg.readUInt16BE(i + 7), igImg.readUInt16BE(i + 5)]; break; }
    i += 2 + igImg.readUInt16BE(i + 2);
  }
  check('posztkép (Instagram): JPEG, 1080×1350', r.status === 200 && r.headers.get('content-type') === 'image/jpeg' && igDims?.[0] === 1080 && igDims?.[1] === 1350, JSON.stringify(igDims));
  r = await fetch(`${BASE}/api/social/card?d=2099-01-01&f=fb`); check('posztkép jövőbeli (meg nem jelent) napra: 404', r.status === 404);
  r = await fetch(`${BASE}/api/social/card?d=holnap`); check('posztkép hibás dátummal: 400', r.status === 400);
  const vj = JSON.parse(fs.readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  {
    const soc = (vj.crons || []).filter((c) => c.path.startsWith('/api/cron/social'));
    check('vercel.json: napi két cron (délelőtt és délután négykor) a /api/cron/social útvonalra', soc.length === 2 && soc[0].path === '/api/cron/social?slot=am' && soc[1].path === '/api/cron/social?slot=pm' && soc.every((c) => /^\d+ \d+ \* \* \*$/.test(c.schedule)) && soc[1].schedule === '0 15 * * *');
    const rd = (vj.crons || []).filter((c) => c.path === '/api/cron/reels?kind=daily').map((c) => c.schedule);
    const rw = (vj.crons || []).filter((c) => c.path === '/api/cron/reels?kind=weekly').map((c) => c.schedule);
    check('vercel.json: a napi videó indítója reggel 8 órakor (télen-nyáron: 6 és 7 óra UTC) és tartalékként később; a heti hétfőn', rd.includes('0 6 * * *') && rd.includes('0 7 * * *') && rd.length >= 3 && rw.length >= 1 && rw.every((x) => / \* \* 1$/.test(x)), JSON.stringify(vj.crons));
  }
  {
    // délelőtti és délutáni futás: az első és a második facebookos poszt külön megy ki
    await redis.del('social:fb:' + budapestToday, 'social:ig:' + budapestToday, 'social:fbcombo:' + budapestToday);
    const b0 = posts().length;
    let rr = await fetch(BASE + '/api/cron/social?slot=am', { headers: { authorization: 'Bearer helyi-cron-titok' } });
    const am = await rr.json();
    const amPhotos = posts().slice(b0).filter((g) => g.path === '/111/photos').length;
    const b1 = posts().length;
    rr = await fetch(BASE + '/api/cron/social?slot=pm', { headers: { authorization: 'Bearer helyi-cron-titok' } });
    const pm = await rr.json();
    const pmPhotos = posts().slice(b1).filter((g) => g.path === '/111/photos').length;
    check('délelőtt egy facebookos poszt (és az Instagram), délután négykor a másik', am.fbOrder?.length === 1 && pm.fbOrder?.length === 1 && am.fbOrder[0] !== pm.fbOrder[0] && amPhotos === 1 && pmPhotos === 1 && pm.ig?.status === 'later', JSON.stringify({ am: am.fbOrder, pm: pm.fbOrder, amPhotos, pmPhotos, ig: pm.ig }));
  }
  graphSrv.close();
}

section('Napi titkosírás: emoji-reakciók (bárki reagálhat)');
{
  const devA = 'a'.repeat(32);
  const devB = 'b'.repeat(32);
  const rget = (q, opts) => fetch(`${BASE}/api/reactions?${q}`, opts);
  r = await rget(`date=2099-01-01&device=${devA}`); check('meg nem jelent napra: 404', r.status === 404);
  r = await rget('date=hibas'); check('hibás dátum: 404', r.status === 404);
  r = await rget(`date=${budapestToday}&device=${devA}`); j = await r.json();
  check('mai nap: 200, az alap-emojik (10), még nincs reakció', r.status === 200 && j.presets?.length === 10 && j.presets[0] === '😍' && Object.keys(j.counts).length === 0 && j.mine === null, JSON.stringify(j));
  check('a válasz nem gyorsítótárazható', /no-store/.test(r.headers.get('cache-control') || ''));
  check('az alap-emojik között nincs 😤 és 😅, a 🫪 benne van', !j.presets.includes('😤') && !j.presets.includes('😅') && j.presets.includes('🫪'));
  r = await post('/api/reactions', { date: budapestToday, reaction: '😂', device: devA }); j = await r.json();
  check('vendég reagál (eszközazonosítóval): 200, a sajátja megjelölve', r.status === 200 && j.counts['😂'] === 1 && j.mine === '😂', JSON.stringify(j));
  r = await post('/api/reactions', { date: budapestToday, reaction: '😂', device: devB }); j = await r.json();
  check('másik vendég ugyanarra: 2 darab', j.counts['😂'] === 2 && j.mine === '😂');
  r = await post('/api/reactions', { date: budapestToday, reaction: '👏', device: devA }); j = await r.json();
  check('módosítás: egy eszköz egy reakció (😂→👏)', j.counts['😂'] === 1 && j.counts['👏'] === 1 && j.mine === '👏', JSON.stringify(j.counts));
  r = await post('/api/reactions', { date: budapestToday, reaction: null, device: devB }); j = await r.json();
  check('visszavonás (null)', !j.counts['😂'] && j.mine === null);
  r = await post('/api/reactions', { date: budapestToday, reaction: '🦄', device: devB }); j = await r.json();
  check('a teljes készletből is lehet reagálni (🦄)', r.status === 200 && j.counts['🦄'] === 1 && j.mine === '🦄');
  for (const e of ['🦔', '🧞', '🛶', '🥼']) {
    r = await post('/api/reactions', { date: budapestToday, reaction: e, device: devB }); j = await r.json();
    check(`a bővített készletből is választható (nem csak a népszerűek): ${e}`, r.status === 200 && j.mine === e);
  }
  for (const e of ['🇭🇺', '♻️', '🔣', '👍🏽']) {
    r = await post('/api/reactions', { date: budapestToday, reaction: e, device: devB });
    check(`zászló, szimbólum (ikon) és bőrszín-változat nem választható: ${e} 400`, r.status === 400);
  }
  r = await post('/api/reactions', { date: budapestToday, reaction: '🦄', device: devB }); j = await r.json();
  r = await post('/api/reactions', { date: budapestToday, reaction: 99, device: devA }); check('érvénytelen sorszám: 400', r.status === 400);
  r = await post('/api/reactions', { date: budapestToday, reaction: 'abc', device: devA }); check('nem emoji szöveg: 400', r.status === 400);
  r = await post('/api/reactions', { date: budapestToday, reaction: '🫥', device: devA }); check('a listában nem szereplő újabb emoji nem fogadható el: 400', r.status === 400);
  r = await post('/api/reactions', { date: budapestToday, reaction: '🫠', device: devA }); j = await r.json();
  check('a nagyon népszerű újabb emojik (képként) választhatók: 🫠', r.status === 200 && j.mine === '🫠');
  r = await post('/api/reactions', { date: budapestToday, reaction: '👏', device: devA }); j = await r.json();
  r = await post('/api/reactions', { date: budapestToday, reaction: '😂' }); check('vendég eszközazonosító nélkül: 400', r.status === 400);
  r = await post('/api/reactions', { date: budapestToday, reaction: '😂', device: 'nem-hex' }); check('hibás eszközazonosító: 400', r.status === 400);
  r = await post('/api/reactions', { date: '2099-01-01', reaction: '😂', device: devA }); check('jövőbeli napra nem lehet: 404', r.status === 404);
  r = await post('/api/reactions', { date: budapestToday, reaction: '😍', device: devA }, { cookie: cA.header() }); j = await r.json();
  check('bejelentkezve a fiókhoz kötődik (az eszköztől függetlenül)', j.counts['😍'] === 1 && j.counts['👏'] === 1 && j.mine === '😍', JSON.stringify(j.counts));
  // A régi, sorszámos tárolású reakciók megmaradnak (pl. a 😤 = 8).
  await redis.hset('daily:reactions:' + budapestToday, 'd:' + 'f'.repeat(32), '8');
  r = await rget(`date=${budapestToday}&device=${'f'.repeat(32)}`); j = await r.json();
  check('a régi (sorszámos) reakció, a 😤 is, megmarad és látszik', j.counts['😤'] === 1 && j.mine === '😤', JSON.stringify(j));
  const rk = await redis.hgetall('daily:reactions:' + budapestToday);
  check('tárolás: fiók "u:", vendég "d:" azonosítóval, név és IP nélkül', Object.keys(rk).every((k) => /^(u:[^@\s]+|d:[a-f0-9]{32})$/.test(k)) && Object.keys(rk).some((k) => k.startsWith('u:')) && Object.keys(rk).some((k) => k.startsWith('d:')), JSON.stringify(rk));
  r = await rget(`date=${budapestToday}&device=${devA}`); j = await r.json();
  check('a vendég a saját (eszközhöz kötött) reakcióját látja', j.mine === '👏');
  // A korábbi titkosírások listája a reakciókat előre adja (darabszám és a saját).
  const yd = (() => { const d = new Date(budapestToday + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 3); return d.toISOString().slice(0, 10); })();
  const hh = JSON.parse(await redis.get('rotation:history'));
  hh.splice(hh.length - 1, 0, { id: 'arch-react', clue: 'Archív reakció teszt.', answer: 'ALMA', hints: {}, shownDate: yd });
  await redis.set('rotation:history', JSON.stringify(hh));
  await post('/api/reactions', { date: yd, reaction: '🧠', device: devB });
  await post('/api/reactions', { date: yd, reaction: '🤯', device: devA }, { cookie: cA.header() });
  r = await fetch(BASE + '/api/archive', { headers: { cookie: cA.header() } }); j = await r.json();
  const ar = (j.archive || []).find((x) => x.shownDate === yd);
  check('archívum: az alap-emojik és a napi reakciók előre letöltve (a sajátja is)', j.presets?.length === 10 && ar?.reactions?.counts?.['🧠'] === 1 && ar.reactions.counts['🤯'] === 1 && ar.reactions.mine === '🤯', JSON.stringify(ar?.reactions));
  r = await fetch(BASE + '/api/community'); j = await r.json();
  check('közösségi lista: betűszám a kicsinyített nézethez, a megfejtés nélkül', (j.items || []).length > 0 && j.items.every((x) => /^\(\d+(,\d+)*\)$/.test(x.enumeration) && !('answer' in x)), JSON.stringify((j.items || []).slice(0, 2)));
}

section('Mini keresztrejtvény (admin): generálás, kérdések, bank, várólista, heti megjelenés');
{
  const mini = (body, headers = adm) => post('/api/admin/mini', body, headers);
  r = await fetch(BASE + '/api/admin/mini'); check('mini admin: bejelentkezés nélkül 401', r.status === 401);
  r = await mini({ action: 'generate' }, {}); check('mini generálás adminság nélkül: 401', r.status === 401);
  // Titkosírásból származó kérdés: csak a már megjelent (a mai előtti), egyszavas, max. 5 betűs.
  const hh = JSON.parse(await redis.get('rotation:history'));
  const past = (() => { const d = new Date(budapestToday + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 10); return d.toISOString().slice(0, 10); })();
  hh.splice(0, 0, { id: 'mini-tk1', clue: 'Régi titkosírás a cipőről.', answer: 'CIPŐ', shownDate: past, hints: {} }, { id: 'mini-tk2', clue: 'Hosszú megfejtés.', answer: 'HOSSZÚSÁG', shownDate: past, hints: {} }, { id: 'mini-tk3', clue: 'Két szó.', answer: 'KÉT SZÓ', shownDate: past, hints: {} });
  hh.push({ id: 'mini-tk4', clue: 'MAI titkosírás, nem szabad!', answer: 'MAI', shownDate: budapestToday, hints: {} });
  await redis.set('rotation:history', JSON.stringify(hh));
  // Az aktuális hétre már „van” megjelent rejtvény, így a beemelt rejtvény a várólistán marad.
  const thisWeek = (() => { const d = new Date(budapestToday + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); })();
  await redis.set('mini:published', JSON.stringify([{ id: 'eheti', rows: [], entries: [], week: thisWeek }]));
  r = await fetch(BASE + '/api/admin/mini', { headers: adm }); j = await r.json();
  check('mini: áttekintés (üres várólista, titkosírásból számolt szavak)', r.status === 200 && j.queue.length === 0 && j.titkosWords >= 1, JSON.stringify({ ...j, published: undefined }));
  r = await mini({ action: 'generate' }); j = await r.json();
  const pz = j.puzzle;
  const flat = pz?.rows?.flat() || [];
  check('generálás: 5x5 rács, legfeljebb 10 fekete négyzet', r.status === 200 && pz.rows.length === 5 && pz.rows.every((x) => x.length === 5) && flat.filter((x) => x === '#').length <= 10, JSON.stringify(pz?.rows));
  const lens = pz.entries.map((e) => e.len);
  check('generálás: legfeljebb egy egybetűs és két kétbetűs szó, nincs ismétlődés', lens.filter((x) => x === 1).length <= 1 && lens.filter((x) => x === 2).length <= 2 && new Set(pz.entries.map((e) => e.word)).size === pz.entries.length);
  check('generálás: a szavak egyeznek a rács betűivel', pz.entries.every((e) => Array.from(e.word).every((ch, k) => pz.rows[e.row + (e.dir === 'D' ? k : 0)][e.col + (e.dir === 'A' ? k : 0)] === ch)));
  // Beemelés: hiányzó kérdéssel nem, kitöltve igen; az új kérdések a bankba kerülnek
  const entries = pz.entries.map((e, i) => ({ dir: e.dir, row: e.row, col: e.col, word: e.word, clue: i === 0 ? '' : `Kérdés ${e.word}` }));
  r = await mini({ action: 'publish', rows: pz.rows, entries }); check('beemelés hiányzó kérdéssel: 400', r.status === 400);
  entries[0].clue = `Kérdés ${entries[0].word}`;
  const bad = JSON.parse(JSON.stringify(entries)); bad[0].word = 'xxxxx';
  r = await mini({ action: 'publish', rows: pz.rows, entries: bad }); check('beemelés a ráccsal nem egyező szóval: 400', r.status === 400);
  r = await mini({ action: 'publish', rows: pz.rows, entries }); j = await r.json();
  check('beemelés kitöltve: 200', r.status === 200 && j.ok, JSON.stringify(j));
  const bank = JSON.parse(await redis.get('mini:bank'));
  check('az új kérdések bekerültek a bankba', entries.every((e) => bank[e.word]?.some((x) => x.clue === `Kérdés ${e.word}`)));
  r = await fetch(BASE + '/api/admin/mini', { headers: adm }); j = await r.json();
  check('a várólistán megjelenik', j.queue.length === 1 && j.queue[0].entries.length === entries.length);
  // Új generálásnál a banki kérdés automatikusan kitöltve (ha a szó újra bekerül)
  r = await mini({ action: 'generate' }); j = await r.json();
  check('új generálás: minden szónál kérdéslista (a banki kérdésekkel)', j.puzzle.entries.every((e) => Array.isArray(e.clues)) && j.puzzle.entries.filter((e) => bank[e.word]).every((e) => e.clues.some((c) => c.src === 'kézi' || c.src === 'automatikus')));
  // Új szó felvitele, alternatív kérdés, titkosírás-kérdés
  r = await mini({ action: 'addWord', word: 'Kő', clue: 'Kemény ásvány' }); j = await r.json();
  check('új szó felvitele (kisbetűsítve): 200', r.status === 200 && j.word === 'kő' && j.variants === 1);
  r = await mini({ action: 'addWord', word: 'kő', clue: 'Nehéz, mint a ...' }); j = await r.json();
  check('ugyanahhoz a szóhoz második kérdés: két változat', j.variants === 2);
  r = await mini({ action: 'addWord', word: 'hosszúság', clue: 'x' }); check('5 betűnél hosszabb szó: 400', r.status === 400);
  r = await mini({ action: 'addWord', word: 'két szó', clue: 'x' }); check('szóközös szó: 400', r.status === 400);
  r = await mini({ action: 'addWord', word: 'abc', clue: '' }); check('kérdés nélkül: 400', r.status === 400);
  // Szó törlése a bankból: kérdések törlődnek, a szó kizárt
  r = await mini({ action: 'deleteWord', word: 'kő' }); check('szó törlése a bankból: 200', r.status === 200);
  check('törlés után nincs a bankban, és kizárt', !JSON.parse(await redis.get('mini:bank'))['kő'] && JSON.parse(await redis.get('mini:excluded')).includes('kő'));
  r = await mini({ action: 'addWord', word: 'kő', clue: 'Újra felvett' }); check('újrafelvétel feloldja a kizárást', r.status === 200 && !JSON.parse(await redis.get('mini:excluded')).includes('kő'));
  // Heti megjelenés: ha a legutóbbi megjelent egy korábbi hétről való, az első lekéréskor a várólista eleje lesz az aktuális
  await redis.set('mini:published', JSON.stringify([{ id: 'regi', rows: pz.rows, entries: [], week: '2020-01-06' }]));
  r = await fetch(BASE + '/api/admin/mini', { headers: adm }); j = await r.json();
  check('heti váltás: a várólista első eleme megjelent (hétfő 00:00-tól)', j.queue.length === 0 && j.current && j.current.week === j.week && j.current.id !== 'regi', JSON.stringify({ week: j.week, cur: j.current?.week, q: j.queue.length }));
  check('a hét kezdete hétfő', new Date(j.week + 'T12:00:00Z').getUTCDay() === 1);
  r = await fetch(BASE + '/api/admin/mini', { headers: adm }); j = await r.json();
  check('ugyanazon a héten nincs újabb váltás', j.published.length === 2);
  // Törlés a várólistáról
  r = await mini({ action: 'generate' }); const pz2 = (await r.json()).puzzle;
  await mini({ action: 'publish', rows: pz2.rows, entries: pz2.entries.map((e) => ({ ...e, clue: e.clues[0]?.clue || 'K' })) });
  j = await (await fetch(BASE + '/api/admin/mini', { headers: adm })).json();
  r = await mini({ action: 'removeQueued', id: j.queue[0].id }); j = await (await fetch(BASE + '/api/admin/mini', { headers: adm })).json();
  check('rejtvény törlése a várólistáról', r.status === 200 && j.queue.length === 0);
  r = await fetch(BASE + '/admin/mini'); check('/admin/mini: elérhető, noindex', r.status === 200 && /noindex/.test(r.headers.get('x-robots-tag') || ''));
}

section('Mini keresztrejtvény: piszkozatok (mentés kész kérdések nélkül, közös szerkesztés, kézi tábla)');
{
  const dr = (body, headers = adm) => post('/api/admin/mini/drafts', body, headers);
  const mini = (body, headers = adm) => post('/api/admin/mini', body, headers);
  const getDrafts = async (q = '') => fetch(BASE + `/api/admin/mini/drafts${q}`, { headers: adm });
  const emptyRows = () => Array.from({ length: 5 }, () => Array(5).fill(''));
  const miniState = async () => (await fetch(BASE + '/api/admin/mini', { headers: adm })).json();

  r = await fetch(BASE + '/api/admin/mini/drafts'); check('piszkozatok: bejelentkezés nélkül 401', r.status === 401);
  r = await dr({ action: 'save', rows: emptyRows() }, {}); check('piszkozat mentése adminság nélkül: 401', r.status === 401);

  // Kézzel készített, hiányos tábla: csak néhány betű, egy kérdés - mentés generálás nélkül.
  const rows1 = emptyRows();
  rows1[0] = ['a', 'l', 'm', 'a', '#'];
  rows1[1][0] = 'l';
  const clues1 = { 'A:0:0': { clue: 'Gyümölcs.', word: 'alma' }, 'D:0:0': { clue: 'Nem teljes szóhoz írt kérdés', word: '' } };
  r = await dr({ action: 'save', title: '  Kézi   tábla ', rows: rows1, clues: clues1 }); j = await r.json();
  const d1 = j.draft;
  check('hiányos tábla mentése: 200, rev 1, tisztított cím, szerző', r.status === 200 && d1?.rev === 1 && d1.title === 'Kézi tábla' && !!d1.createdBy?.name && d1.updatedBy?.id === d1.createdBy?.id, JSON.stringify(j).slice(0, 200));
  check('a mentett kérdések megmaradtak, a rács kisbetűs', d1.clues['A:0:0']?.clue === 'Gyümölcs.' && d1.rows[0][0] === 'a' && d1.rows[0][4] === '#');
  {
    const bk = JSON.parse((await redis.get('mini:bank')) || '{}');
    check('piszkozat mentésekor a kész szó kérdése egyből a bankba kerül, a hiányos szóé nem', bk.alma?.some((v) => v.clue === 'Gyümölcs.') && !Object.values(bk).flat().some((v) => v.clue === 'Nem teljes szóhoz írt kérdés'));
  }
  let list = await (await getDrafts()).json();
  const it = list.drafts.find((x) => x.id === d1.id);
  check('a lista tartalmazza, haladással (szó/kész/kérdés)', !!it && it.progress.total > 0 && it.progress.complete >= 1 && it.progress.clued >= 1 && it.rows.length === 5 && !('clues' in it), JSON.stringify(it?.progress));
  r = await getDrafts(`?id=${d1.id}`); j = await r.json();
  check('egy piszkozat teljes tartalma lekérhető', r.status === 200 && j.draft.rev === 1 && j.draft.clues['A:0:0']?.word === 'alma');
  r = await getDrafts('?id=nincs-ilyen!'); check('hibás azonosító: 404', r.status === 404);
  r = await getDrafts('?id=abcdef123456'); check('nem létező piszkozat: 404', r.status === 404);

  // Közös szerkesztés: a mentésszám (rev) véd az egymás felülírása ellen.
  rows1[2][2] = 'x';
  r = await dr({ action: 'save', id: d1.id, rev: 1, title: 'Kézi tábla 2', rows: rows1, clues: clues1 }); j = await r.json();
  check('mentés a friss rev-vel: 200, rev 2', r.status === 200 && j.draft.rev === 2 && j.draft.title === 'Kézi tábla 2');
  r = await dr({ action: 'save', id: d1.id, rev: 1, title: 'Elavult mentés', rows: rows1, clues: clues1 }); j = await r.json();
  check('mentés elavult rev-vel: 409 és a friss változat', r.status === 409 && j.error === 'conflict' && j.draft.rev === 2 && j.draft.title === 'Kézi tábla 2');
  j = await (await getDrafts(`?id=${d1.id}`)).json();
  check('az elavult mentés nem írt felül semmit', j.draft.title === 'Kézi tábla 2' && j.draft.rev === 2);
  const par = await Promise.all([1, 2, 3, 4].map((n) => dr({ action: 'save', id: d1.id, rev: 2, title: `Párhuzamos ${n}`, rows: rows1, clues: clues1 })));
  const codes = par.map((x) => x.status).sort().join();
  check('4 párhuzamos mentés ugyanarra a rev-re: pontosan egy sikeres, a többi 409', codes === '200,409,409,409', codes);

  // Érvénytelen bemenetek
  r = await dr({ action: 'save', rows: emptyRows().slice(0, 4) }); check('hiányos rács: 400', r.status === 400);
  const badRows = emptyRows(); badRows[1][1] = 'ab';
  r = await dr({ action: 'save', rows: badRows }); check('többbetűs négyzet: 400', r.status === 400);
  badRows[1][1] = '5';
  r = await dr({ action: 'save', rows: badRows }); check('számjegy a rácsban: 400', r.status === 400);
  r = await dr({ action: 'save', id: 'x', rev: 1, rows: emptyRows() }); check('hibás azonosító mentéskor: 400', r.status === 400);
  r = await dr({ action: 'save', id: d1.id, rows: emptyRows() }); check('rev nélküli frissítés: 400', r.status === 400);
  r = await dr({ action: 'save', id: 'abcdef123456', rev: 1, rows: emptyRows() }); check('nem létező piszkozat frissítése: 404', r.status === 404);
  r = await dr({ action: 'nincs' }); check('ismeretlen művelet: 400', r.status === 400);

  // Szótár-ellenőrzés és kérdésjavaslat
  r = await dr({ action: 'check', words: ['alma', 'Qqqqq', 'ő', 'hosszúszó', '', 'a b'] }); j = await r.json();
  check('ellenőrzés: ismert szó true, ismeretlen false, érvénytelenek kimaradnak', r.status === 200 && j.words.alma?.known === true && j.words.qqqqq?.known === false && 'ő' in j.words && Object.keys(j.words).length === 3, JSON.stringify(j));
  r = await dr({ action: 'template' }); j = await r.json();
  check('véletlen minta: 5x5, csak # és üres, legfeljebb 10 fekete', r.status === 200 && j.rows.length === 5 && j.rows.every((x) => x.length === 5 && x.every((v) => v === '' || v === '#')) && j.rows.flat().filter((v) => v === '#').length <= 10);

  // Beemelés: hiányos tábla nem, teljes (generált alapon, kézzel módosított) igen.
  const before = (await miniState()).queue.length;
  r = await dr({ action: 'publish', id: d1.id, rev: (await (await getDrafts(`?id=${d1.id}`)).json()).draft.rev }); j = await r.json();
  check('hiányos tábla beemelése: 400 és magyarázat', r.status === 400 && /kitöltve|kérdés/.test(j.message || ''), JSON.stringify(j));
  r = await mini({ action: 'generate' }); const gen = (await r.json()).puzzle;
  const genClues = Object.fromEntries(gen.entries.map((e) => [`${e.dir}:${e.row}:${e.col}`, { clue: e.clues[0]?.clue || `Kérdés ${e.word}`, word: e.word }]));
  r = await dr({ action: 'save', title: 'Generált alap', rows: gen.rows, clues: genClues }); j = await r.json();
  const d2 = j.draft;
  check('generált tábla mentése piszkozatként: 200', r.status === 200 && d2.rev === 1);
  // Egy szó átírása: a kérdése elavulttá válik, amíg valaki át nem nézi.
  const e0 = gen.entries[0];
  const changed = gen.rows.map((x) => [...x]);
  const lastCell = e0.dir === 'A' ? [e0.row, e0.col + e0.len - 1] : [e0.row + e0.len - 1, e0.col];
  const orig = changed[lastCell[0]][lastCell[1]];
  changed[lastCell[0]][lastCell[1]] = orig === 'z' ? 'y' : 'z';
  r = await dr({ action: 'save', id: d2.id, rev: 1, title: 'Generált alap', rows: changed, clues: genClues }); j = await r.json();
  r = await dr({ action: 'publish', id: d2.id, rev: j.draft.rev }); const staleRes = await r.json();
  check('módosított szó elavult kérdéssel nem emelhető be: 400', r.status === 400 && /megváltozott|ismétl|szó/.test(staleRes.message || ''), JSON.stringify(staleRes));
  r = await dr({ action: 'save', id: d2.id, rev: j.draft.rev, title: 'Generált alap', rows: gen.rows, clues: genClues }); j = await r.json();
  const rev2 = j.draft.rev;
  r = await dr({ action: 'publish', id: d2.id, rev: rev2 - 1 }); check('beemelés elavult rev-vel: 409', r.status === 409);
  // Egy korábban kizárt szó beemeléskor feloldódik (a többi kizárt szó marad).
  const reusedWord = gen.entries[0].word;
  await mini({ action: 'deleteWord', word: reusedWord });
  await mini({ action: 'deleteWord', word: 'qzqzq' });
  const exBefore = JSON.parse(await redis.get('mini:excluded') || '[]');
  check('kizárás előtte: a szó és egy másik kizárt szó a listán van', exBefore.includes(reusedWord) && exBefore.includes('qzqzq'), JSON.stringify(exBefore));
  r = await dr({ action: 'publish', id: d2.id, rev: rev2 }); j = await r.json();
  check('teljes tábla beemelése: 200', r.status === 200 && !!j.id, JSON.stringify(j));
  const st = await miniState();
  check('a várólista nőtt, a beemelt rejtvény a generált tábla', st.queue.length === before + 1 && st.queue.at(-1).rows.flat().join('') === gen.rows.flat().join(''));
  check('a piszkozat beemelés után megszűnt', (await getDrafts(`?id=${d2.id}`)).status === 404);
  const bank = JSON.parse(await redis.get('mini:bank') || '{}');
  check('az új kérdések a bankba kerültek', gen.entries.some((e) => (bank[e.word] || []).length > 0));
  const exAfter = JSON.parse(await redis.get('mini:excluded') || '[]');
  check('beemelés után a használt szó már nem kizárt, a többi kizárt szó megmaradt', !exAfter.includes(reusedWord) && exAfter.includes('qzqzq') && (bank[reusedWord] || []).length > 0, JSON.stringify(exAfter));

  // Részleges kitöltés: a beírt betűk és a fekete négyzetek maradnak, a maradékot a generátor tölti ki
  r = await mini({ action: 'generate' }); const g2 = (await r.json()).puzzle;
  const part = g2.rows.map((x, ri) => x.map((ch) => (ch === '#' || ri === 0 ? ch : '')));
  r = await mini({ action: 'complete', rows: part }, {}); check('maradék kitöltése adminság nélkül: 401', r.status === 401);
  r = await mini({ action: 'complete', rows: part }); j = await r.json();
  check('maradék kitöltése: 200, a beírt sor és a fekete négyzetek változatlanok, nincs üres négyzet',
    r.status === 200 && j.puzzle.rows.every((x, ri) => x.every((ch, ci) => (part[ri][ci] ? ch === part[ri][ci] : !!ch && ch !== '#'))), JSON.stringify(j).slice(0, 200));
  check('maradék kitöltése: minden szóhoz van kérdésjavaslat-lista, nincs ismétlődő szó', j.puzzle.entries.every((e) => Array.isArray(e.clues)) && new Set(j.puzzle.entries.map((e) => e.word)).size === j.puzzle.entries.length);
  r = await mini({ action: 'complete', rows: g2.rows }); j = await r.json();
  check('teljesen kitöltött tábla: 400, nincs mit kitölteni', r.status === 400 && j.error === 'nothing-to-fill');
  r = await mini({ action: 'complete', rows: part.slice(0, 4) }); check('hibás rács a kitöltésnél: 400', r.status === 400);
  const impossibleRows = Array.from({ length: 5 }, () => Array(5).fill(''));
  impossibleRows[0][0] = 'q'; impossibleRows[1][0] = 'x'; impossibleRows[2][0] = 'q';
  r = await mini({ action: 'complete', rows: impossibleRows }); j = await r.json();
  check('lehetetlen kitöltés: 422 és magyarázat', r.status === 422 && /nem találtam/.test(j.message || ''), JSON.stringify(j));

  // Törlés
  r = await dr({ action: 'delete', id: d1.id, rev: 1 }); check('törlés elavult rev-vel: 409', r.status === 409);
  const cur = (await (await getDrafts(`?id=${d1.id}`)).json()).draft;
  r = await dr({ action: 'delete', id: d1.id, rev: cur.rev }); check('törlés friss rev-vel: 200', r.status === 200);
  r = await dr({ action: 'delete', id: d1.id, rev: cur.rev }); check('már törölt piszkozat törlése: 404', r.status === 404);
  await redis.del('mini:drafts');
}

section('Mini: szóbank és kérdésbank áttekintése (csak olvasás, keresés, szűrők, lapozás)');
{
  const bank = async (q = '', headers = adm) => fetch(BASE + `/api/admin/mini/bank${q}`, { headers });
  r = await bank('', {}); check('szóbank: bejelentkezés nélkül 401', r.status === 401);

  // Ismert tartalom: 2 kézi kérdés az "alma"-hoz, 1 a "kő"-höz, egy titkosírásból származó a "cipő"-höz.
  const past = (() => { const d = new Date(budapestToday + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 12); return d.toISOString().slice(0, 10); })();
  const hist = JSON.parse((await redis.get('rotation:history')) || '[]').filter((h) => h.id !== 'bank-tk');
  hist.unshift({ id: 'bank-tk', clue: 'Régi titkosírás a cipőről (szóbank).', answer: 'CIPŐ', shownDate: past, hints: {} });
  await redis.set('rotation:history', JSON.stringify(hist));
  await redis.set('mini:bank', JSON.stringify({
    alma: [{ id: 'a1', clue: 'Gyümölcs.', at: '2026-10-01T10:00:00.000Z' }, { id: 'a2', clue: 'Piros vagy zöld, fán terem.', at: '2026-10-05T10:00:00.000Z' }],
    kő: [{ id: 'k1', clue: 'Kemény ásvány', at: '2026-11-01T10:00:00.000Z' }],
    xqzvw: [{ id: 'x1', clue: 'Nem létező szó', at: '2026-09-01T10:00:00.000Z' }], // nincs az alap szótárban
  }));
  await redis.set('mini:excluded', JSON.stringify(['ló', 'qzqzq']));
  await redis.set('mini:queue', JSON.stringify([{ id: 'q1', rows: [], entries: [{ word: 'alma', clue: 'Sorban lévő kérdés' }] }]));
  await redis.set('mini:published', JSON.stringify([{ id: 'p1', week: '2026-10-26', rows: [], entries: [{ word: 'alma' }, { word: 'kő' }] }]));

  r = await bank(); j = await r.json();
  const byWord = Object.fromEntries(j.rows.map((x) => [x.word, x]));
  check('alapnézet: a kérdéssel rendelkező szavak (alma, kő, cipő), kérdés nélküli nincs', r.status === 200 && ['alma', 'kő', 'cipő'].every((w) => byWord[w]) && !byWord.ablak && j.filter === 'clues', JSON.stringify(j.rows.map((x) => x.word)));
  const almaOwn = byWord.alma.clues.filter((c) => c.src === 'kézi');
  check('az alma kérdései: a legújabb kézi elöl, forrás és dátum; a kéziek a titkosírásból származók előtt',
    almaOwn.length === 2 && byWord.alma.clues[0].clue.startsWith('Piros') && !!byWord.alma.clues[0].at && byWord.alma.clues.slice(0, 2).every((c) => c.src === 'kézi') && byWord.alma.clues.slice(2).every((c) => c.src === 'titkosírás'), JSON.stringify(byWord.alma.clues));
  check('a cipő kérdése titkosírásból származik', byWord['cipő'].clues[0].src === 'titkosírás' && /cipőről/.test(byWord['cipő'].clues[0].clue));
  check('használat: az alma 2 rejtvényben (várólista + megjelent), utoljára 2026-10-26', byWord.alma.used === 2 && byWord.alma.lastWeek === '2026-10-26' && byWord['kő'].used === 1);
  r = await bank('?q=xqzvw'); const nx = (await r.json()).rows[0];
  check('az alap szótárban szereplő szó (alma) és az onnan hiányzó (xqzvw) megkülönböztetve', byWord.alma.inDict === true && nx?.word === 'xqzvw' && nx.inDict === false && nx.clues[0].src === 'kézi');
  check('összesítők: 3 szó 4 kézi kérdéssel, 2 kizárt, 8000+ szótári szó', j.stats.bankWords === 3 && j.stats.bankClues === 4 && j.stats.excluded === 2 && j.stats.dictWords > 8000 && j.stats.noClue > 8000, JSON.stringify(j.stats));

  r = await bank('?filter=excluded&sort=word'); j = await r.json();
  check('kizárt szűrő: a ló és a (szótárban sem szereplő) qzqzq', j.rows.map((x) => x.word).sort().join() === 'ló,qzqzq' && j.rows.every((x) => x.excluded));
  r = await bank('?q=GYÜMÖLCS'); j = await r.json();
  check('keresés a kérdés szövegében (kis/nagybetű mindegy)', j.rows.length === 1 && j.rows[0].word === 'alma');
  r = await bank('?filter=noclue&q=ablak'); j = await r.json();
  check('kérdés nélküli szűrő + keresés: az alap szótár szava', j.rows.length === 1 && j.rows[0].word === 'ablak' && j.rows[0].clues.length === 0);
  r = await bank('?filter=bank&sort=recent'); j = await r.json();
  check('kézi kérdés szűrő, legutóbb felvitt elöl: kő, alma, xqzvw', j.rows.map((x) => x.word).join() === 'kő,alma,xqzvw', j.rows.map((x) => x.word).join());
  r = await bank('?filter=titkos'); j = await r.json();
  check('titkosírásból szűrő: csak titkosírásból származó kérdéssel rendelkező szavak (cipő köztük)', j.rows.length > 0 && j.rows.some((x) => x.word === 'cipő') && j.rows.every((x) => x.clues.some((c) => c.src === 'titkosírás')) && !j.rows.some((x) => x.word === 'xqzvw'));

  r = await bank('?filter=all&sort=word'); j = await r.json();
  const p1 = j;
  check('minden szó: lapozva (50 / oldal), több mint 8000 szó', j.rows.length === 50 && j.total > 8000 && j.pages > 100 && j.page === 1, JSON.stringify([j.rows.length, j.total, j.pages]));
  r = await bank('?filter=all&sort=word&page=2'); j = await r.json();
  check('a 2. oldal más szavakat ad, folytatja az ábécét', j.page === 2 && j.rows[0].word !== p1.rows[0].word && !j.rows.some((x) => p1.rows.some((y) => y.word === x.word)));
  r = await bank('?filter=all&page=99999999'); j = await r.json();
  check('túl nagy oldalszám: az utolsó oldalra esik', j.page === j.pages && j.rows.length > 0 && j.rows.length <= 50);
  r = await bank('?filter=all&page=abc'); j = await r.json();
  check('hibás oldalszám: az 1. oldal', r.status === 200 && j.page === 1);
  r = await bank('?filter=hamis&sort=hamis&q=' + 'x'.repeat(500)); j = await r.json();
  check('hibás szűrő/rendezés/hosszú keresés: alapértelmezés, nincs hiba', r.status === 200 && j.filter === 'clues' && j.sort === 'word');
  // ---- Hossz és kezdőbetű szerinti szűrés ----
  r = await bank('?filter=all&len=5&sort=word'); j = await r.json();
  check('hosszszűrő: csak 5 betűs szavak, a darabszámok a gombsorhoz', r.status === 200 && j.len === 5 && j.total > 1000 && j.rows.every((x) => x.len === 5) && j.lenCounts[5] === j.total && j.lenCounts[4] > 100, JSON.stringify(j.lenCounts));
  r = await bank('?filter=all&letter=k&sort=word'); j = await r.json();
  check('kezdőbetű: a K alatt csak k-val kezdődő szavak, sok van belőlük', j.letter === 'k' && j.total > 100 && j.rows.every((x) => x.word.startsWith('k')));
  r = await bank('?filter=bank&letter=k'); j = await r.json();
  check('kezdőbetű + kézi kérdés szűrő: a kő', j.rows.map((x) => x.word).join() === 'kő', j.rows.map((x) => x.word).join());
  r = await bank('?filter=all&letter=%C3%A9&sort=word'); j = await r.json();
  check('ékezetes betű (é) az alapbetűt (e) jelenti', j.letter === 'e' && j.rows.length > 0 && j.rows.every((x) => /^[eé]/.test(x.word)));
  r = await bank('?filter=all&len=2&letter=k'); j = await r.json();
  check('hossz + kezdőbetű együtt: kő', j.rows.every((x) => x.len === 2 && x.word.startsWith('k')) && j.rows.some((x) => x.word === 'kő'));
  check('a betűsáv a hosszt követi: 2 betűsnél csak a ténylegesen előforduló betűk', j.letters.length > 0 && j.letters.length < 26 && j.letters.every(([ch, n]) => /^[a-z]$/.test(ch) && n > 0) && j.letters.some(([ch]) => ch === 'k'));
  r = await bank('?filter=clues&len=4'); j = await r.json();
  check('"Van kérdése" + 4 betű: csak 4 betűs szavak, köztük az alma és a cipő', j.rows.every((x) => x.len === 4 && x.clues.length > 0) && ['alma', 'cipő'].every((w) => j.rows.some((x) => x.word === w)), j.rows.map((x) => x.word).join());
  r = await bank('?filter=all&len=99&letter=%3Cb%3E'); j = await r.json();
  check('hibás hossz/betű: nincs szűrés, nincs hiba', r.status === 200 && j.len === 0 && j.letter === '' && j.total > 8000);
  // ---- Ékezetfüggetlen keresés, mintakeresés, találati sorrend ----
  r = await bank('?filter=all&q=ko&sort=rel'); j = await r.json();
  const koWords = j.rows.map((x) => x.word);
  check('ékezetfüggetlen: a "ko" megtalálja a kő-t, keresésnél a találat szerinti sorrend: a pontos egyezés (kő) az első', koWords[0] === 'kő' && j.sort === 'rel', koWords.slice(0, 10).join());
  r = await bank('?filter=all&q=k%C5%91&sort=rel'); j = await r.json();
  const ko2 = j.rows.map((x) => x.word);
  check('az ékezetes és az ékezet nélküli keresés ugyanazt adja', ko2.join() === koWords.join());
  r = await bank('?filter=all&q=asvany'); j = await r.json();
  check('a kérdés szövegében is ékezetfüggetlen (ásvány)', j.rows.some((x) => x.word === 'kő'));
  r = await bank('?filter=all&q=alm&sort=rel'); j = await r.json();
  const relWords = j.rows.map((x) => x.word);
  const firstInner = relWords.findIndex((w) => !w.startsWith('alm'));
  check('találati sorrend: előbb az alm- kezdetű szavak (köztük az alma), csak utánuk a szó belsejében találók', relWords.indexOf('alma') >= 0 && firstInner > relWords.indexOf('alma') && relWords.slice(0, firstInner).every((w) => w.startsWith('alm')), relWords.slice(0, 8).join());
  r = await bank('?filter=all&q=a??a&sort=rel'); j = await r.json();
  check('minta: a??a — csak 4 betűs, a-val kezdődő és végződő szavak (alma köztük)', j.rows.length > 5 && j.rows.every((x) => x.len === 4 && /^[aá].*[aá]$/.test(x.word)) && j.rows.some((x) => x.word === 'alma') && j.total === j.lenCounts[4], JSON.stringify([j.total, j.lenCounts]));
  r = await bank('?filter=all&q=k*%C5%91&sort=rel&len=2'); j = await r.json();
  check('minta: k*ő — k-val kezdődő, ő-re végződő szavak (kő köztük)', j.rows.length > 0 && j.rows.every((x) => /^k.*[oóöő]$/.test(x.word)) && j.rows.some((x) => x.word === 'kő'));
  r = await bank('?filter=all&q=%3F%3F'); j = await r.json();
  check('minta: ?? — pontosan 2 betűs szavak', j.rows.length > 20 && j.rows.every((x) => x.len === 2) && j.total === j.lenCounts[2]);
  r = await bank('?filter=all&q=' + encodeURIComponent('a.*(')); j = await r.json();
  check('regex-karakterek a keresésben: nincs hiba, sima szövegként keres', r.status === 200 && j.total === 0);
  r = await bank('?filter=all&q=' + encodeURIComponent('*'.repeat(40))); j = await r.json();
  check('hosszú, csupa * keresés: nincs hiba', r.status === 200);
  // ---- Kérdésváltozatok szerkesztése, törlése, új változat, kizárás feloldása ----
  const mut =(body, headers = adm) => post('/api/admin/mini/bank', body, headers);
  const rowOf = async (word) => ((await (await bank(`?filter=all&sort=rel&q=${encodeURIComponent(word)}`)).json()).rows || []).find((x) => x.word === word);
  r = await mut({ action: 'addClue', word: 'alma', clue: 'x' }, {}); check('szóbank módosítása adminság nélkül: 401', r.status === 401);
  r = await mut({ action: 'addClue', word: 'hosszúszó', clue: 'x' }); check('hibás szó: 400', r.status === 400);
  r = await mut({ action: 'nincs', word: 'alma' }); check('ismeretlen művelet: 400', r.status === 400);
  r = await mut({ action: 'editClue', word: 'alma', clue: 'x' }); check('szerkesztés azonosító nélkül: 404', r.status === 404);

  // Egy szóhoz több változat
  r = await mut({ action: 'addClue', word: 'alma', clue: '  Harmadik változat.  ' }); j = await r.json();
  check('új változat egy meglévő szóhoz: 200, most 3 kézi változat', r.status === 200 && j.variants === 3, JSON.stringify(j));
  let al = await rowOf('alma');
  const own = al.clues.filter((c) => c.src === 'kézi');
  check('a lista mutatja: 3 kézi változat azonosítóval, a legújabb elöl, szóközök levágva', own.length === 3 && own.every((c) => c.id) && own[0].clue === 'Harmadik változat.', JSON.stringify(own));
  r = await mut({ action: 'addClue', word: 'alma', clue: 'Gyümölcs.' }); check('ismétlődő kérdés: 409', r.status === 409);
  r = await mut({ action: 'addClue', word: 'alma', clue: '   ' }); check('üres kérdés: 400', r.status === 400);

  // Szerkesztés
  const a1 = own.find((c) => c.clue === 'Gyümölcs.');
  r = await mut({ action: 'editClue', word: 'alma', id: a1.id, clue: 'Édes gyümölcs.' }); check('változat átírása: 200', r.status === 200);
  al = await rowOf('alma');
  const a1after = al.clues.find((c) => c.id === a1.id);
  check('az átírt szöveg megjelenik, a létrehozás ideje változatlan, a szerkesztésé rögzítve', a1after.clue === 'Édes gyümölcs.' && a1after.at === a1.at && !!a1after.editedAt, JSON.stringify(a1after));
  check('a sorrend nem változott', al.clues.filter((c) => c.src === 'kézi').map((c) => c.id).join() === own.map((c) => c.id).join());
  r = await mut({ action: 'editClue', word: 'alma', id: a1.id, clue: 'Piros vagy zöld, fán terem.' }); check('átírás egy másik változattal egyező szövegre: 409', r.status === 409);
  check('az elutasított átírás nem változtatott semmit', (await rowOf('alma')).clues.find((c) => c.id === a1.id).clue === 'Édes gyümölcs.');
  r = await mut({ action: 'editClue', word: 'alma', id: 'nincs-ilyen', clue: 'x' }); check('ismeretlen azonosító: 404', r.status === 404);
  const koId = (await rowOf('kő')).clues.find((c) => c.src === 'kézi').id;
  r = await mut({ action: 'editClue', word: 'alma', id: koId, clue: 'Másik szó azonosítója' }); check('másik szó változatának azonosítója nem használható: 404', r.status === 404);
  check('a várólistán lévő rejtvény kérdése nem változott a bank szerkesztésekor', JSON.parse(await redis.get('mini:queue'))[0].entries[0].clue === 'Sorban lévő kérdés');

  // Törlés
  r = await mut({ action: 'deleteClue', word: 'alma', id: a1.id }); check('változat törlése: 200', r.status === 200);
  al = await rowOf('alma');
  check('a törölt változat eltűnt, a többi megmaradt', !al.clues.some((c) => c.id === a1.id) && al.clues.filter((c) => c.src === 'kézi').length === 2);
  r = await mut({ action: 'deleteClue', word: 'alma', id: a1.id }); check('már törölt változat törlése: 404', r.status === 404);
  const xId = (await rowOf('xqzvw')).clues[0].id;
  r = await mut({ action: 'deleteClue', word: 'xqzvw', id: xId }); check('az utolsó változat törlése: 200', r.status === 200);
  const gone = await rowOf('xqzvw');
  check('az utolsó változat törlése után a szónak nincs kézi kérdése, kikerült a bankból', !gone || (gone.ownCount === 0 && gone.clues.length === 0));
  check('a mini:bank-ban sincs már az xqzvw kulcs', !('xqzvw' in JSON.parse(await redis.get('mini:bank'))));

  // Kizárás feloldása
  r = await mut({ action: 'unexclude', word: 'ló' }); check('kizárás feloldása: 200', r.status === 200);
  check('a ló nincs többé a kizártak között, a többi kizárt szó megmaradt', !JSON.parse(await redis.get('mini:excluded')).includes('ló') && JSON.parse(await redis.get('mini:excluded')).includes('qzqzq'));
  r = await mut({ action: 'unexclude', word: 'ló' }); check('ismételt feloldás: 200 (nincs hiba)', r.status === 200);
  r = await mut({ action: 'exclude', word: 'ló' }); check('kizárás a szóbankból: 200', r.status === 200);
  check('a kizárt szó a kizártak között, a kérdései megmaradnak', JSON.parse(await redis.get('mini:excluded')).includes('ló'));
  r = await mut({ action: 'exclude', word: 'ló' }); check('ismételt kizárás: 200 (nincs duplikáció)', r.status === 200 && JSON.parse(await redis.get('mini:excluded')).filter((w) => w === 'ló').length === 1);
  await mut({ action: 'unexclude', word: 'ló' });
  r = await mut({ action: 'addClue', word: 'qzqzq', clue: 'Új kérdés egy kizárt szóhoz' }); check('új változat egy kizárt szóhoz: 200', r.status === 200);
  check('az új kérdés felvitele feloldja a kizárást is', !JSON.parse(await redis.get('mini:excluded')).includes('qzqzq'));
  await redis.del('mini:excluded', 'mini:queue');
}

section('Mini keresztrejtvény: élesítés utáni felhasználói rész (oldal, megfejtés, statisztika, ranglista, reakciók, értesítés, heti poszt)');
{
  const wk = (() => { const d = new Date(budapestToday + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); })();
  const prevWk = (() => { const d = new Date(wk + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 7); return d.toISOString().slice(0, 10); })();
  const rows = [['k', 'o', 's', '#', '#'], ['o', 'k', 'o', 's', '#'], ['s', 'o', 'k', '#', '#'], ['#', 's', '#', '#', '#'], ['#', '#', '#', '#', '#']];
  const pz = { id: 'mini-elo', rows, entries: [{ dir: 'A', row: 0, col: 0, len: 3, word: 'kos', clue: 'Hím juh' }, { dir: 'A', row: 1, col: 0, len: 4, word: 'okos', clue: 'Eszes' }] };
  // Lejárat: az értesítések 1 hónap után eltűnnek (a nyilvános listából és a személyesek közül is)
  {
    const savedN = await redis.get('notifications:list');
    const old = Date.now() - 31 * 86400000;
    await redis.set('notifications:list', JSON.stringify([{ id: 'friss1', text: 'Friss hír', ts: Date.now() - 86400000 }, { id: 'regi1', text: 'Régi hír', ts: old }, { id: 'mini-regi', text: 'Régi Mini', ts: Date.now() - 8 * 86400000, href: '/mini' }]));
    const pub = (await (await fetch(BASE + '/api/notifications')).json()).notifications.map((n) => n.id);
    check('értesítések: az 1 hónapnál régebbi és az 1 hétnél régebbi Mini-értesítés nem jön', pub.includes('friss1') && !pub.includes('regi1') && !pub.includes('mini-regi'), JSON.stringify(pub));
    if (savedN == null) await redis.del('notifications:list'); else await redis.set('notifications:list', savedN);
    const ukey = 'notifications:user:kozossegi@teszt.hu';
    const savedU = await redis.get(ukey);
    await redis.set(ukey, JSON.stringify([{ id: 'u-friss', text: 'Friss', ts: Date.now() }, { id: 'u-regi', text: 'Régi visszajelzés', ts: old }]));
    const mineN = (await (await fetch(BASE + '/api/notifications/mine', { headers: { cookie: kkJar.header() } })).json()).notifications.map((n) => n.id);
    check('személyes értesítések: az 1 hónapnál régebbi (pl. visszajelzés) eltűnik', mineN.includes('u-friss') && !mineN.includes('u-regi'), JSON.stringify(mineN));
    if (savedU == null) await redis.del(ukey); else await redis.set(ukey, savedU);
  }
  // Az első megjelenés: bejelentő értesítés; utána heti értesítés.
  await redis.set('mini:published', JSON.stringify([]));
  await redis.set('mini:queue', JSON.stringify([{ ...pz }]));
  const notifBefore = JSON.parse((await redis.get('notifications:list')) || '[]').length;
  r = await fetch(BASE + '/api/mini'); j = await r.json();
  check('élesítés után: a heti mini elérhető (rács, kérdések, statisztika)', r.status === 200 && j.live === true && j.week === wk && j.puzzle?.id === 'mini-elo' && j.stats?.count === 0, JSON.stringify(j).slice(0, 300));
  let nl = JSON.parse(await redis.get('notifications:list'));
  check('az első megjelenéskor a bejelentő értesítés megy ki, gombbal a minihez', nl.length <= notifBefore + 1 && nl.filter((n) => String(n.id).startsWith('mini-')).length === 1 && /^Új játékkal bővült az oldal!/.test(nl[0].text) && nl[0].href === '/mini' && !!nl[0].linkText, JSON.stringify(nl[0]));
  j = await (await fetch(BASE + '/api/notifications')).json();
  check('az értesítés a nyilvános listában is a gombbal', j.notifications[0].href === '/mini' && !!j.notifications[0].linkText);
  await redis.set('mini:published', JSON.stringify([{ ...pz, id: 'mini-mult', week: prevWk }]));
  await redis.set('mini:queue', JSON.stringify([{ ...pz }]));
  r = await fetch(BASE + '/api/mini'); j = await r.json();
  nl = JSON.parse(await redis.get('notifications:list'));
  check('a következő heteken: „Új Heti Mini keresztrejtvény érhető el!” értesítés, és az előző Mini-értesítés (a bejelentő is) törlődik', nl.filter((n) => String(n.id).startsWith('mini-')).length === 1 && nl[0].text === 'Új Heti Mini keresztrejtvény érhető el!' && nl[0].href === '/mini');
  r = await fetch(BASE + '/api/mini'); nl = JSON.parse(await redis.get('notifications:list'));
  check('ugyanazon a héten nincs újabb értesítés', nl[0].text === 'Új Heti Mini keresztrejtvény érhető el!' && nl.filter((n) => n.text === 'Új Heti Mini keresztrejtvény érhető el!').length === 1);
  j = await (await fetch(BASE + '/api/mini/status')).json(); check('állapot: él, a hét', j.live === true && j.week === wk);
  r = await fetch(BASE + '/mini'); check('/mini oldal: 200', r.status === 200);
  // Megfejtés és statisztika
  const dA = 'a'.repeat(32), dB = 'b'.repeat(32);
  const solve = (b, h = {}) => post('/api/mini/solve', b, h);
  r = await solve({ week: prevWk, elapsed: 30000, device: dA }); check('régi hétre nem lehet: 409', r.status === 409);
  r = await solve({ week: wk, elapsed: 500, device: dA }); check('irreálisan gyors idő: 400', r.status === 400);
  r = await solve({ week: wk, elapsed: 30000 }); check('vendég eszközazonosító nélkül: 400', r.status === 400);
  r = await solve({ week: wk, elapsed: 40000, device: dA, name: 'Vendég Vilma' }); j = await r.json();
  check('vendég megfejtése: első, statisztikában', r.status === 200 && j.first === true && j.stats.count === 1 && j.stats.mine === 40000 && j.stats.avg === 40000, JSON.stringify(j));
  r = await solve({ week: wk, elapsed: 20000, device: dA, name: 'Vendég Vilma' }); j = await r.json();
  check('ismételt beküldés: az első idő marad', j.first === false && j.stats.mine === 40000 && j.stats.count === 1);
  r = await solve({ week: wk, elapsed: 20000, device: dB }, { cookie: cA.header() }); j = await r.json();
  check('bejelentkezve: a fiókhoz kötődik; átlag számolva', j.first === true && j.stats.count === 2 && j.stats.avg === 30000 && j.stats.mine === 20000, JSON.stringify(j.stats));
  j = await (await fetch(BASE + `/api/mini?device=${dA}`)).json();
  check('a heti mini lekérése a saját időt is adja', j.stats.mine === 40000 && j.stats.count === 2);
  j = await (await fetch(BASE + '/api/mini/leaderboard')).json();
  check('heti ranglista idő szerint (gyorsabb elöl), fióknévvel és vendégnévvel', j.entries.length === 2 && j.entries[0].elapsed === 20000 && j.entries[0].name === 'Kommentelő Kata' && j.entries[1].name === 'Vendég Vilma', JSON.stringify(j.entries));
  // Reakciók a heti minire
  r = await fetch(BASE + `/api/reactions?scope=mini&date=${wk}&device=${dA}`); j = await r.json();
  check('mini reakciók: 200, még nincs', r.status === 200 && Object.keys(j.counts).length === 0);
  r = await post('/api/reactions', { scope: 'mini', date: wk, reaction: '🤯', device: dA }); j = await r.json();
  check('mini reakció mentve, külön a napi reakcióktól', r.status === 200 && j.counts['🤯'] === 1 && j.mine === '🤯' && (await redis.hget('daily:reactions:' + wk, 'd:' + dA)) !== '🤯' && (await redis.hget('mini:reactions:' + wk, 'd:' + dA)) === '🤯', JSON.stringify({ s: r.status, j }));
  r = await post('/api/reactions', { scope: 'mini', date: '2020-01-06', reaction: '🤯', device: dA }); check('meg nem jelent hétre: 404', r.status === 404);
  // A heti mini közösségi posztja megszűnt: a napi futás nem posztolja, a képe sincs már.
  r = await fetch(BASE + '/api/social/mini-card?f=fb&t=light');
  check('a heti mini poszt képe megszűnt (404)', r.status === 404);
}

section('Mini: Korábbi rejtvények (minik), a megszűnt közösségi minik, profil, adatok');
{
  const wk = (() => { const d = new Date(budapestToday + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); })();
  const old = (() => { const d = new Date(wk + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 14); return d.toISOString().slice(0, 10); })();
  const rows = [['k', 'o', 's', '#', '#'], ['o', 'k', 'o', 's', '#'], ['s', 'o', 'k', '#', '#'], ['#', 's', '#', '#', '#'], ['#', '#', '#', '#', '#']];
  const slots = [['A', 0, 0, 'kos'], ['A', 1, 0, 'okos'], ['A', 2, 0, 'sok'], ['A', 3, 1, 's'], ['D', 0, 0, 'kos'], ['D', 0, 1, 'okos'], ['D', 0, 2, 'sok'], ['D', 1, 3, 's']];
  const ent = (pfx) => slots.map(([dir, row, col, word]) => ({ dir, row, col, word, clue: `${pfx} ${word}` }));
  const pub = JSON.parse((await redis.get('mini:published')) || '[]');
  await redis.set('mini:published', JSON.stringify([{ id: 'mini-regi', rows, entries: ent('Régi').map((e) => ({ ...e, len: Array.from(e.word).length })), week: old }, ...pub]));
  r = await fetch(BASE + '/api/mini/archive'); check('korábbi minik vendégként: 401', r.status === 401);
  r = await fetch(BASE + '/api/mini/archive', { headers: { cookie: cA.header() } }); j = await r.json();
  const regi = j.items?.find((x) => x.id === 'mini-regi');
  check('korábbi minik: csak a mostani hét előttiek, a saját idővel', r.status === 200 && regi && regi.solvedMs === null && !j.items.some((x) => x.week === wk), JSON.stringify(j.items?.map((x) => x.week)));
  r = await post('/api/mini/archive', { week: old, elapsed: 61000 }, { cookie: cA.header() }); check('korábbi mini megfejtése: 200', r.status === 200);
  r = await post('/api/mini/archive', { week: wk, elapsed: 61000 }, { cookie: cA.header() }); check('a mostani hét nem korábbi: 404', r.status === 404);
  j = await (await fetch(BASE + '/api/mini/archive', { headers: { cookie: cA.header() } })).json();
  check('megfejtés után a lista jelzi (kitöltött előnézethez)', j.items.find((x) => x.id === 'mini-regi').solvedMs === 61000);
  // A közösségi minik megszűntek: az API nincs meg, a régi oldal a közösségi titkosírásokra visz
  j = await (await fetch(BASE + '/api/account/export', { headers: { cookie: cA.header() } })).json();
  check('adatletöltés: a mini megfejtések', j.miniSolves?.some((x) => x.week === old && x.ms === 61000), JSON.stringify({ s: j.miniSolves }));
  r = await fetch(BASE + '/api/community/minis'); check('a közösségi minik API-ja megszűnt: 404', r.status === 404, `(${r.status})`);
  r = await fetch(BASE + '/kozossegi/sajat-mini', { redirect: 'manual' }); check('/kozossegi/sajat-mini: átirányít a közösségi titkosírásokra', [301, 307, 308].includes(r.status) && /\/kozossegi$/.test(r.headers.get('location') || ''), `(${r.status} ${r.headers.get('location')})`);
  r = await fetch(BASE + '/kozossegi'); const kh = await r.text();
  check('a közösségi oldalon nincs játékválasztó (Titkosírások / Minik)', r.status === 200 && !/Minik/.test(kh), '');
}

section('Mini kérdésbank: automatikus készletek egyszeri beemelése');
{
  check('az első admin lekéréskor lefutott (jelző)', !!(await redis.get('mini:import:v1')));
  // (a korábbi tesztek felülírták a bankot, ezért itt tiszta lappal újra lefuttatjuk)
  await redis.del('mini:import:v1');
  await fetch(BASE + '/api/admin/mini', { headers: adm });
  const bank0 = JSON.parse((await redis.get('mini:bank')) || '{}');
  check('benne vannak a készletek: országkód, vegyjel, mértékegység, intézmény, informatika', bank0.hu?.some((v) => v.src === 'auto:orszagkod2' && /Magyarország/.test(v.clue)) && bank0.fe?.some((v) => v.clue === 'A vas vegyjele') && bank0.km?.some((v) => v.src === 'auto:mertekegyseg') && bank0.nav?.some((v) => v.src === 'auto:intezmeny') && bank0.dvd?.some((v) => v.src === 'auto:informatika'));
  // Újrafuttatás: a jelző törlése után sem duplikál, a kézi kérdések megmaradnak.
  bank0.fe = [...(bank0.fe || []), { id: 'kezi-fe', clue: 'Kézi kérdés a vasra', at: new Date().toISOString() }];
  await redis.set('mini:bank', JSON.stringify(bank0));
  await redis.del('mini:import:v1');
  await fetch(BASE + '/api/admin/mini', { headers: adm });
  const bank1 = JSON.parse(await redis.get('mini:bank'));
  check('ismételt futás: nem duplikál, a kézi kérdés megmarad', bank1.fe.filter((v) => v.clue === 'A vas vegyjele').length === 1 && bank1.fe.some((v) => v.id === 'kezi-fe'));
  r = await fetch(BASE + '/api/admin/mini/bank?q=fe&filter=all', { headers: adm }); j = await r.json();
  const fe = (j.rows || j.items || []).find((x) => x.word === 'fe');
  check('a szóbankban a forrás látszik (automatikus készlet)', fe && fe.clues.some((c) => c.src === 'auto:vegyjel'), JSON.stringify(fe).slice(0, 300));
}

section('Napi szókereső: rács, haladás, ranglista, admin szólista');
{
  r = await fetch(BASE + '/api/szo?device=' + 'a'.repeat(32)); j = await r.json();
  const sz = j;
  check('élesítés után: a mai szókereső (3x3 rács, 9 betűs napi szó, szavak útjai)', r.status === 200 && sz.live && sz.grid.length === 9 && Array.from(sz.word).length === 9 && sz.required.length >= 3 && sz.required.every((w) => Array.isArray(sz.paths[w])), JSON.stringify({ g: sz.grid, n: sz.required?.length }));
  r = await fetch(BASE + '/api/szo?date=2099-01-01'); check('jövőbeli nap: 404', r.status === 404);
  r = await fetch(BASE + '/api/szo?date=2020-01-01'); check('nem generált régi nap: 404 (nem generál visszamenőleg)', r.status === 404);
  const dev = 'a'.repeat(32);
  const two = sz.required.slice(0, 2);
  const prog = (b, h = {}) => post('/api/szo/progress', { date: sz.date, device: dev, ...b }, h);
  r = await prog({ words: [...two, 'nemletezoszo', 'xx'], elapsed: 30000, name: 'Szó Sári' }); j = await r.json();
  check('haladás: csak a rács érvényes szavai számítanak', r.status === 200 && j.count === 2 && j.total === sz.required.length && !j.found.includes('nemletezoszo'), JSON.stringify(j));
  r = await prog({ words: [], elapsed: 1000 }); j = await r.json();
  check('a korábban megtalált szavak megmaradnak (eszközök közti szinkron)', j.count === 2 && j.found.length >= 2);
  j = await (await fetch(BASE + '/api/szo?device=' + dev)).json();
  check('újratöltéskor a szerver visszaadja a megtalált szavakat és az eredményt', j.mine.found.length >= 2 && j.mine.count === 2 && j.mine.elapsed === 30000);
  r = await post('/api/szo/progress', { date: sz.date, words: sz.required.slice(0, 3), elapsed: 50000 }, { cookie: cA.header() }); j = await r.json();
  check('bejelentkezve a fiókhoz kötődik', j.count === 3);
  await post('/api/szo/progress', { date: sz.date, device: 'b'.repeat(32), words: sz.required.slice(0, 3), elapsed: 40000, name: 'Gyors Gizi' });
  j = await (await fetch(BASE + '/api/szo/leaderboard')).json();
  const names = j.entries.map((e) => `${e.name}:${e.count}`);
  const pts = (ws) => ws.reduce((a, w) => a + ({ 3: 3, 4: 5, 5: 10, 6: 15, 7: 25, 8: 40, 9: 65 }[Array.from(w).length] || 0), 0);
  check('ranglista: több pont elöl, egyenlőségnél a gyorsabb', names[0] === 'Gyors Gizi:3' && names[1] === 'Kommentelő Kata:3' && names[2] === 'Szó Sári:2', JSON.stringify(names));
  check('ranglista: a pontszám a szavak hossza szerint', j.entries[0].points === pts(sz.required.slice(0, 3)) && j.entries[2].points === pts(sz.required.slice(0, 2)), JSON.stringify(j.entries));
  await post('/api/szo/progress', { date: sz.date, device: 'c'.repeat(32), words: [sz.word], elapsed: 90000, name: 'Hosszú Hugó' });
  j = await (await fetch(BASE + '/api/szo/leaderboard')).json();
  check('ranglista: kevesebb, de hosszabb szó (a 9 betűs napi szó, 65 pont) előrébb van', j.entries[0].name === 'Hosszú Hugó' && j.entries[0].points === 65 && j.entries[0].count === 1, JSON.stringify(j.entries.slice(0, 2)));
  const ttl = await redis.ttl('szo:lb:' + sz.date);
  check('a ranglista 2 nap után lejár, a saját eredmény (archívum) megmarad', ttl > 0 && ttl <= 2 * 86400 && (await redis.ttl('szo:res:' + sz.date)) === -1, String(ttl));
  // Admin szólista
  r = await fetch(BASE + '/api/admin/szo?q=' + encodeURIComponent(sz.required[0]), { headers: adm }); j = await r.json();
  check('admin: a mai rács és a keresés állapottal', r.status === 200 && j.today?.word === sz.word && j.results.some((x) => x.word === sz.required[0] && x.status === 'kötelező'), JSON.stringify(j.results?.slice(0, 3)));
  r = await fetch(BASE + '/api/admin/szo'); check('admin szólista adminság nélkül: 401', r.status === 401);
  r = await post('/api/admin/szo', { action: 'ban', word: sz.required[0] }, adm); check('tiltás: 200', r.status === 200);
  j = await (await fetch(BASE + '/api/admin/szo', { headers: adm })).json();
  check('a tiltott szó átkerül a tiltott listába', j.banned.includes(sz.required[0]));
  r = await post('/api/admin/szo', { action: 'unban', word: sz.required[0] }, adm); j = await (await fetch(BASE + '/api/admin/szo', { headers: adm })).json();
  check('tiltás feloldása', !j.banned.includes(sz.required[0]));
  r = await post('/api/admin/szo', { action: 'add', word: 'Kosbéka' }, adm); j = await (await fetch(BASE + '/api/admin/szo', { headers: adm })).json();
  check('új szó hozzáadása (kisbetűsítve)', r.status === 200 && j.added.includes('kosbéka'));
  r = await post('/api/admin/szo', { action: 'add', word: 'ab' }, adm); check('túl rövid szó: 400', r.status === 400);
  r = await fetch(BASE + '/szokereso'); check('/szokereso oldal: 200', r.status === 200);
  r = await fetch(BASE + '/admin/szokereso'); check('/admin/szokereso: 200, noindex', r.status === 200 && /noindex/.test(r.headers.get('x-robots-tag') || ''));
}

section('Élesítés után: főoldal (játékok), /titkosiras, szókereső archívum, hibajelzés');
{
  r = await fetch(BASE + '/'); let html = await r.text();
  check('a főoldal a három játék csempéje', r.status === 200 && html.includes('href="/titkosiras"') && html.includes('href="/szokereso"') && html.includes('href="/mini"') && !html.includes('letter-box'));
  r = await fetch(BASE + '/titkosiras'); check('/titkosiras: a napi titkosírás oldala', r.status === 200);
  // Szókereső archívum: a mai előtti, már generált napok
  const sz = await (await fetch(BASE + '/api/szo')).json();
  const y = (() => { const d = new Date(sz.date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); })();
  await redis.set('szo:puzzle:' + y, JSON.stringify({ date: y, grid: sz.grid, word: sz.word, path: [], required: sz.required, bonus: sz.bonus, paths: sz.paths }));
  r = await fetch(BASE + '/api/szo/archive'); check('szókereső archívum vendégként: 401', r.status === 401);
  await post('/api/szo/progress', { date: y, words: sz.required.slice(0, 2), elapsed: 20000 }, { cookie: cA.header() });
  j = await (await fetch(BASE + '/api/szo/archive', { headers: { cookie: cA.header() } })).json();
  const it = j.items?.find((x) => x.date === y);
  check('szókereső archívum: csak a korábbi napok, a saját eredménnyel', it && it.count === 2 && it.total === sz.required.length && !j.items.some((x) => x.date === sz.date), JSON.stringify(it));
  check('a korábbi napi eredmény nem kerül a mai ranglistára', !(await redis.hget('szo:lb:' + y, 'u:' + JSON.parse(await redis.get('au:userByEmail:kommentelo@teszt.hu')))));
  // Hibajelzés
  r = await post('/api/szo/report', { date: sz.date, type: 'nincs', text: 'x' }); check('hibajelzés: érvénytelen típus 400', r.status === 400);
  r = await post('/api/szo/report', { date: sz.date, type: 'missing', text: '' }); check('hibajelzés: üres szöveg 400', r.status === 400);
  r = await post('/api/szo/report', { date: sz.date, type: 'missing', text: '  kosbéka  ' }); check('hibajelzés: 200', r.status === 200);
  j = await (await fetch(BASE + '/api/admin/szo', { headers: adm })).json();
  const rep = j.reports?.[0];
  check('az admin látja a jelzést', rep && rep.type === 'missing' && rep.text === 'kosbéka' && rep.date === sz.date, JSON.stringify(rep));
  {
    const grid = JSON.parse(await redis.get('szo:puzzle:' + sz.date)).grid;
    check('a jelzéssel a jelzett nap rácsa is elmentődik (és az admin látja)', JSON.stringify(rep.grid) === JSON.stringify(grid) && JSON.stringify(JSON.parse(await redis.get('szo:reports'))[0].grid) === JSON.stringify(grid), JSON.stringify(rep.grid));
    // régebbi, rács nélkül mentett jelzés: az admin a nap elmentett rácsát mutatja
    const list = JSON.parse(await redis.get('szo:reports'));
    await redis.set('szo:reports', JSON.stringify([{ id: 'regi1', date: sz.date, type: 'other', text: 'régi', at: new Date().toISOString(), name: null }, ...list]));
    j = await (await fetch(BASE + '/api/admin/szo', { headers: adm })).json();
    check('rács nélküli régi jelzés: a nap rácsa pótolva', JSON.stringify(j.reports.find((x) => x.id === 'regi1')?.grid) === JSON.stringify(grid));
    const sm = await (await fetch(BASE + '/api/admin/szo?summary=1', { headers: adm })).json();
    check('admin főoldal: a nyitott jelzések száma (a csempe felkiáltójeléhez)', sm.reports === list.length + 1, JSON.stringify(sm));
    r = await fetch(BASE + '/api/admin/szo?summary=1');
    check('a jelzések száma csak adminnak: 401', r.status === 401);
    await post('/api/admin/szo', { action: 'dismissReport', id: 'regi1' }, adm);
  }
  check('vendég jelzésére nem lehet válaszolni (és e-mail-cím sosem megy ki az adminnak)', rep.canReply === false && !('email' in rep) && !j.reports.some((x) => 'email' in x));
  r = await post('/api/admin/szo', { action: 'replyReport', id: rep.id, text: 'Köszi!' }, adm);
  check('vendég jelzésére válasz: 400', r.status === 400);
  // Bejelentkezett játékos jelzése: az admin válaszolhat, a játékos értesítést kap, és visszaírhat.
  r = await post('/api/szo/report', { date: sz.date, type: 'missing', text: 'kosbéka2' }, { cookie: cA.header() });
  j = await (await fetch(BASE + '/api/admin/szo', { headers: adm })).json();
  const rep2 = j.reports.find((x) => x.text === 'kosbéka2');
  check('bejelentkezett játékos jelzésére lehet válaszolni (e-mail-cím nélkül)', rep2 && rep2.canReply === true && !('email' in rep2), JSON.stringify(rep2));
  r = await post('/api/admin/szo', { action: 'replyReport', id: rep2.id, text: '' }, adm); check('üres válasz: 400', r.status === 400);
  r = await post('/api/admin/szo', { action: 'replyReport', id: rep2.id, text: 'Köszi, felvettük a listába!' });
  check('válasz adminság nélkül: 401', r.status === 401);
  r = await post('/api/admin/szo', { action: 'replyReport', id: rep2.id, text: 'Köszi, felvettük a listába!' }, adm);
  check('válasz a jelzésre: 200', r.status === 200);
  j = await (await fetch(BASE + '/api/admin/szo', { headers: adm })).json();
  check('a jelzés megválaszoltként látszik', j.reports.find((x) => x.id === rep2.id)?.repliedAt && j.reports.find((x) => x.id === rep2.id)?.reply === 'Köszi, felvettük a listába!');
  const mineN = await (await fetch(BASE + '/api/notifications/mine', { headers: { cookie: cA.header() } })).json();
  const nItem = (mineN.notifications || []).find((x) => /Szókereső-jelzésedre/.test(x.text));
  check('a játékos személyes értesítést kap a válaszról, és visszaírhat rá', nItem && /kosbéka2/.test(nItem.text) && /felvettük a listába/.test(nItem.text) && nItem.canReply === true, JSON.stringify(mineN.notifications?.[0]));
  await post('/api/admin/szo', { action: 'dismissReport', id: rep2.id }, adm);
  r = await post('/api/admin/szo', { action: 'dismissReport', id: rep.id }, adm);
  j = await (await fetch(BASE + '/api/admin/szo', { headers: adm })).json();
  check('a jelzés lezárható', !j.reports.some((x) => x.id === rep.id));
}

section('Szókereső admin: szóbank szűrés, rendezés, lapozás; tiltás a mai rácsból');
{
  const g = (qs) => fetch(BASE + '/api/admin/szo?' + qs, { headers: adm }).then((r) => r.json());
  j = await g('filter=required&len=3&sort=abc');
  check('szűrés: kötelező, 3 betűs, ABC-sorrendben, lapozva (50/oldal)', j.results.length === 50 && j.results.every((x) => Array.from(x.word).length === 3 && x.status === 'kötelező') && j.pages > 1 && j.results[0].word.localeCompare(j.results[1].word, 'hu') <= 0, JSON.stringify(j.results.slice(0, 3)));
  const p2 = await g('filter=required&len=3&sort=abc&page=2');
  check('a második oldal más szavakat ad', p2.page === 2 && p2.results[0].word !== j.results[0].word);
  j = await g('filter=bonus&letter=k&sort=len');
  check('szűrés: bónusz, k kezdőbetű, hossz szerint', j.results.length > 0 && j.results.every((x) => x.status === 'bónusz' && /^k/.test(x.word)) && Array.from(j.results[0].word).length <= Array.from(j.results[j.results.length - 1].word).length);
  j = await g('q=' + encodeURIComponent('sz?k'));
  check('mintakeresés: sz?k', j.results.length > 0 && j.results.every((x) => /^sz.k$/.test(x.word)), JSON.stringify(j.results.slice(0, 5)));
  j = await g('q=szek');
  check('ékezet nélküli keresés is talál (szék)', j.results.some((x) => x.word === 'szék'));
  // Tiltás a mai rácsból: kikerül a mai szavak közül is, és a tiltottak között látszik
  const today = (await g('')).today;
  const victim = today.required.find((w) => w !== today.word);
  r = await post('/api/admin/szo', { action: 'ban', word: victim }, adm); check('mai szó tiltása: 200', r.status === 200);
  j = await g('filter=banned');
  check('a tiltott szó a mai rácsból kikerült, és a tiltottak között van', !j.today.required.includes(victim) && !j.today.paths[victim] && j.results.some((x) => x.word === victim && x.status === 'tiltott'));
  const pub = await (await fetch(BASE + '/api/szo')).json();
  check('a játékosok is már nélküle kapják a mai rácsot', !pub.required.includes(victim));
  await post('/api/admin/szo', { action: 'unban', word: victim }, adm);
}

section('Szókereső admin: a következő 7 nap, csere');
{
  j = await (await fetch(BASE + '/api/admin/szo', { headers: adm })).json();
  const up = j.upcoming || [];
  const words = [j.today.word, ...up.map((u) => u.word)];
  check('a következő 7 nap tervezett rácsai (különböző napi szavakkal)', up.length === 7 && up.every((u, i) => u.grid.length === 9 && u.date > j.today.date) && new Set(words).size === words.length, JSON.stringify(up.map((u) => u.date + ':' + u.word)));
  r = await fetch(BASE + '/api/szo?date=' + up[0].date); check('a jövőbeli nap a játékosoknak nem érhető el', r.status === 404);
  const old = up[2];
  r = await post('/api/admin/szo', { action: 'regenerate', date: old.date }, adm); j = await r.json();
  check('csere: 200, új napi szó', r.status === 200 && j.word && j.word !== old.word, JSON.stringify(j));
  const after = (await (await fetch(BASE + '/api/admin/szo', { headers: adm })).json()).upcoming.find((u) => u.date === old.date);
  check('a lista a cserélt rácsot mutatja', after.word === j.word);
  const used = JSON.parse(await redis.get('szo:used'));
  check('a régi napi szó felszabadul, az új foglalt', !used.includes(old.word) && used.includes(j.word));
  r = await post('/api/admin/szo', { action: 'regenerate', date: (await (await fetch(BASE + '/api/szo')).json()).date }, adm); check('a mai rács nem cserélhető: 400', r.status === 400);
  r = await post('/api/admin/szo', { action: 'regenerate', date: '2099-01-01' }, adm); check('7 napon túli: 400', r.status === 400);
  r = await post('/api/admin/szo', { action: 'regenerate', date: old.date }); check('csere adminság nélkül: 401', r.status === 401);
  // a 9 betűs napi szó tiltása: tiltás + új rács egyben
  j = await (await fetch(BASE + '/api/admin/szo', { headers: adm })).json();
  const day = j.upcoming[4];
  r = await post('/api/admin/szo', { action: 'banDaily', date: day.date }, adm); const bd = await r.json();
  check('napi szó tiltása: 200, tiltva, új napi szó', r.status === 200 && bd.banned === day.word && bd.word && bd.word !== day.word, JSON.stringify(bd));
  j = await (await fetch(BASE + '/api/admin/szo', { headers: adm })).json();
  check('a nap új rácsot kapott, a régi napi szó a tiltottak között', j.upcoming.find((u) => u.date === day.date).word === bd.word && j.banned.includes(day.word));
  r = await post('/api/admin/szo', { action: 'banDaily', date: j.today.date }, adm); check('a mai napi szó így nem tiltható: 400', r.status === 400);
  r = await post('/api/admin/szo', { action: 'banDaily', date: day.date }); check('napi szó tiltása adminság nélkül: 401', r.status === 401);
  await post('/api/admin/szo', { action: 'unban', word: day.word }, adm);
}

section('Mini admin: várólistás rejtvény szerkesztése a helyén, készítő, tervezett hét');
{
  const rowsQ = [['k', 'e', 'r', 't', '#'], ['#', '#', '#', '#', '#'], ['#', '#', '#', '#', '#'], ['#', '#', '#', '#', '#'], ['#', '#', '#', '#', '#']];
  const entQ = [['A', 0, 0, 'kert'], ['D', 0, 0, 'k'], ['D', 0, 1, 'e'], ['D', 0, 2, 'r'], ['D', 0, 3, 't']].map(([dir, row, col, word]) => ({ dir, row, col, len: word.length, word, clue: 'Q ' + word }));
  await redis.set('mini:queue', JSON.stringify([{ id: 'q1', rows: rowsQ, entries: entQ, author: 'Első' }, { id: 'q2', rows: rowsQ, entries: entQ, author: 'Második' }, { id: 'q3', rows: rowsQ, entries: entQ }]));
  j = await (await fetch(BASE + '/api/admin/mini', { headers: adm })).json();
  check('a várólista elemeinek tervezett hete (hétfők, egymást követő hetek)', j.scheduled?.length === 3 && j.scheduled.every((d, i) => new Date(d + 'T12:00:00Z').getUTCDay() === 1 && (i === 0 || (Date.parse(d) - Date.parse(j.scheduled[i - 1])) === 7 * 86400000)), JSON.stringify(j.scheduled));
  r = await post('/api/admin/mini/drafts', { action: 'editQueued', id: 'q2' }, adm); j = await r.json();
  check('várólistás mini szerkesztése: piszkozat lesz belőle', r.status === 200 && j.id);
  const did = j.id;
  check('szerkesztés közben a várólistán a helyén marad', JSON.parse(await redis.get('mini:queue')).map((x) => x.id).join() === 'q1,q2,q3');
  r = await post('/api/admin/mini/drafts', { action: 'editQueued', id: 'q2' }, adm); j = await r.json();
  check('ugyanahhoz a minihez a meglévő piszkozat nyílik meg (nem lesz kettő)', j.id === did);
  r = await fetch(BASE + `/api/admin/mini/drafts?id=${did}`, { headers: adm }); const dj = await r.json();
  const d = dj.draft || dj;
  check('a piszkozatban a rács és a kérdések', d.rows?.[0]?.[0] === 'k' && d.clues?.['A:0:0']?.clue === 'Q kert', JSON.stringify(d).slice(0, 200));
  // a kérdés átírása, majd mentés a helyén
  const input = { title: d.title, rows: d.rows, clues: { ...d.clues, 'A:0:0': { clue: 'Átírt kérdés', word: 'kert' } } };
  r = await post('/api/admin/mini/drafts', { action: 'save', id: did, rev: d.rev, ...input }, adm); const sj = await r.json();
  const rev2 = sj.draft?.rev ?? d.rev;
  r = await post('/api/admin/mini/drafts', { action: 'publish', id: did, rev: rev2 }, adm); j = await r.json();
  const q = JSON.parse(await redis.get('mini:queue'));
  check('mentéskor a helyén (2.) cserélődik: ugyanaz az azonosító, a készítő neve és az új kérdés', r.status === 200 && j.where === 'queue' && q.length === 3 && q[1].id === 'q2' && q[1].author === 'Második' && q[1].entries.find((e) => e.dir === 'A').clue === 'Átírt kérdés' && q[0].id === 'q1', JSON.stringify({ j, q: q.map((x) => x.id + ':' + (x.author || '')) , sj }).slice(0, 300));
  check('a piszkozat megszűnt', (await (await fetch(BASE + '/api/admin/mini/drafts', { headers: adm })).json()).drafts.every((x) => x.id !== did));
  // már megjelent (aktuális heti) mini szerkesztése: a hetén marad
  const pubBefore = JSON.parse((await redis.get('mini:published')) || '[]');
  await redis.set('mini:published', JSON.stringify([...pubBefore, { id: 'pszerk', rows: rowsQ, entries: entQ, week: '2026-11-16', publishedAt: '2026-11-16T00:00:00Z' }]));
  const pubList = JSON.parse(await redis.get('mini:published'));
  const target = pubList[pubList.length - 1];
  r = await post('/api/admin/mini/drafts', { action: 'editQueued', id: target.id }, adm); j = await r.json();
  check('megjelent mini is szerkeszthető', r.status === 200 && j.id);
  const pd = (await (await fetch(BASE + `/api/admin/mini/drafts?id=${j.id}`, { headers: adm })).json()).draft;
  const firstKey = Object.keys(pd.clues)[0];
  r = await post('/api/admin/mini/drafts', { action: 'save', id: pd.id, rev: pd.rev, title: pd.title, rows: pd.rows, clues: { ...pd.clues, [firstKey]: { ...pd.clues[firstKey], clue: 'Megjelent, átírva' } } }, adm); const ps = await r.json();
  r = await post('/api/admin/mini/drafts', { action: 'publish', id: pd.id, rev: ps.draft?.rev ?? pd.rev }, adm); j = await r.json();
  const pubAfter = JSON.parse(await redis.get('mini:published'));
  const t2 = pubAfter.find((x) => x.id === target.id);
  check('megjelent mini mentése a hetén marad, a várólista nem változik', r.status === 200 && j.where === 'published' && t2.week === target.week && t2.entries.some((e) => e.clue === 'Megjelent, átírva') && pubAfter.length === pubList.length && JSON.parse(await redis.get('mini:queue')).length === 3, JSON.stringify(j));
  r = await post('/api/admin/mini/drafts', { action: 'editQueued', id: 'nincs' }, adm); check('nem létező várólistás elem: 404', r.status === 404);
}

section('Szókereső admin: tiltás a következő napok tervezett rácsaiból is');
{
  j = await (await fetch(BASE + '/api/admin/szo', { headers: adm })).json();
  const day = j.upcoming.find((u) => u.required.some((w) => w !== u.word));
  const victim = day.required.find((w) => w !== day.word);
  r = await post('/api/admin/szo', { action: 'ban', word: victim }, adm); check('tiltás egy tervezett napról: 200', r.status === 200);
  j = await (await fetch(BASE + '/api/admin/szo', { headers: adm })).json();
  check('a szó kikerült a tervezett nap(ok) szavai közül, és tiltott', !j.upcoming.some((u) => u.required.includes(victim) || u.bonus.includes(victim)) && !j.today.required.includes(victim) && j.banned.includes(victim));
  const d = j.upcoming.find((u) => u.date === day.date);
  check('a nap rácsa és napi szava változatlan', d.word === day.word && d.grid.join('') === day.grid.join(''));
  await post('/api/admin/szo', { action: 'unban', word: victim }, adm);
}

section('Napi sudoku');
{
  j = await (await fetch(BASE + '/api/sudoku?device=' + 'd'.repeat(32))).json();
  check('a napi sudoku: 36 cella, nehézség, sorszám, a megoldás nem megy ki', j.live && j.givens?.length === 36 && j.level >= 1 && j.level <= 5 && j.number >= 1 && !('solution' in j), JSON.stringify(j).slice(0, 200));
  const today = j.date;
  const stored = JSON.parse(await redis.get('sudoku:puzzle:' + today));
  r = await fetch(BASE + '/api/sudoku?date=2099-01-01'); check('jövőbeli nap: 404', r.status === 404);
  r = await post('/api/sudoku/solve', { date: today, grid: stored.givens, elapsed: 10000, device: 'd'.repeat(32) }); check('hiányos rács: 400', r.status === 400);
  const wrong = stored.solution.slice(); [wrong[0], wrong[1]] = [wrong[1], wrong[0]];
  r = await post('/api/sudoku/solve', { date: today, grid: wrong, elapsed: 10000, device: 'd'.repeat(32) }); check('hibás rács: 400', r.status === 400);
  r = await post('/api/sudoku/solve', { date: today, grid: stored.solution, elapsed: 61000, device: 'd'.repeat(32), name: 'Sudoku Sanyi' }); j = await r.json();
  check('helyes megoldás: 200, statisztika', r.status === 200 && j.stats.mine === 61000 && j.stats.count === 1, JSON.stringify(j));
  r = await post('/api/sudoku/solve', { date: today, grid: stored.solution, elapsed: 5000, device: 'd'.repeat(32) }); j = await r.json();
  check('az első megoldás ideje marad', j.stats.mine === 61000);
  await post('/api/sudoku/solve', { date: today, grid: stored.solution, elapsed: 45000, device: 'e'.repeat(32), name: 'Gyors Gyuri' });
  j = await (await fetch(BASE + '/api/sudoku/leaderboard')).json();
  check('ranglista idő szerint', j.entries.map((e) => e.name).join() === 'Gyors Gyuri,Sudoku Sanyi', JSON.stringify(j.entries));
  j = await (await fetch(BASE + '/api/sudoku?device=' + 'd'.repeat(32))).json();
  check('újratöltéskor a saját idő és a statisztika', j.mine === 61000 && j.stats.count === 2 && j.stats.avg === 53000, JSON.stringify(j));
  // korábbi sudokuk
  const y = (() => { const d = new Date(today + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); })();
  await redis.set('sudoku:puzzle:' + y, JSON.stringify({ ...stored, date: y }));
  r = await fetch(BASE + '/api/sudoku/archive'); check('archívum vendégként: 401', r.status === 401);
  j = await (await fetch(BASE + '/api/sudoku/archive', { headers: { cookie: cA.header() } })).json();
  check('archívum: csak a korábbi napok', Array.isArray(j.items) && !j.items.some((x) => x.date === today), JSON.stringify(j).slice(0, 200));
  // a Sudoku admin felülete megszűnt (a játék marad)
  r = await fetch(BASE + '/api/admin/sudoku', { headers: adm }); check('a Sudoku admin API-ja megszűnt: 404', r.status === 404, `(${r.status})`);
  r = await fetch(BASE + '/admin/sudoku'); check('a Sudoku admin oldala megszűnt: 404', r.status === 404, `(${r.status})`);
}

section('Javítások: bejelentkezés utáni haladás, vendégnév, megoldott sudoku');
{
  // szókereső: vendégként talált szavak bejelentkezés után is megvannak (ugyanazon az eszközön)
  const sz = await (await fetch(BASE + '/api/szo')).json();
  const dev = 'f'.repeat(32);
  await post('/api/szo/progress', { date: sz.date, words: sz.required.slice(0, 2), elapsed: 9000, device: dev, name: 'Vendég Vera' });
  j = await (await fetch(BASE + `/api/szo?device=${dev}`, { headers: { cookie: cA.header() } })).json();
  check('szókereső: bejelentkezés után a vendégként talált szavak is az övéi', sz.required.slice(0, 2).every((w) => j.mine.found.includes(w)), JSON.stringify(j.mine));
  // vendég neve a szókereső ranglistáján
  j = await (await fetch(BASE + '/api/szo/leaderboard')).json();
  check('szókereső ranglista: a vendég a vendégnevével szerepel', j.entries.some((e) => e.name === 'Vendég Vera'), JSON.stringify(j.entries.map((e) => e.name)));
  // sudoku: vendégnév a ranglistán; a megoldott nap megoldása visszajön
  const su = await (await fetch(BASE + '/api/sudoku')).json();
  const st = JSON.parse(await redis.get('sudoku:puzzle:' + su.date));
  const dev2 = '9'.repeat(32);
  await post('/api/sudoku/solve', { date: su.date, grid: st.solution, elapsed: 77000, device: dev2, name: 'Vendég Viktor' });
  j = await (await fetch(BASE + '/api/sudoku/leaderboard')).json();
  check('sudoku ranglista: a vendég a vendégnevével szerepel', j.entries.some((e) => e.name === 'Vendég Viktor'), JSON.stringify(j.entries.map((e) => e.name)));
  j = await (await fetch(BASE + `/api/sudoku?device=${dev2}`)).json();
  check('sudoku: a megoldónak a megoldás is visszajön (más eszközön is kitöltve látja)', j.mine === 77000 && j.solution?.join() === st.solution.join());
  j = await (await fetch(BASE + `/api/sudoku?device=${'8'.repeat(32)}`)).json();
  check('sudoku: aki még nem oldotta meg, nem kapja meg a megoldást', !j.mine && !('solution' in j));
  j = await (await fetch(BASE + `/api/sudoku?device=${dev2}`, { headers: { cookie: cA.header() } })).json();
  check('sudoku: bejelentkezve az eszközön vendégként beküldött megoldás is az övé', j.mine === 77000 && j.solution?.length === 36);
}

section('Szókereső: a mai rácsból kitiltott szó levonódik a ranglistáról');
{
  const sz = await (await fetch(BASE + '/api/szo')).json();
  const pts = (w) => ({ 3: 3, 4: 5, 5: 10, 6: 15, 7: 25, 8: 40, 9: 65 })[Array.from(w).length] || 0;
  const cand = sz.required.filter((w) => w !== sz.word);
  const victim = cand[cand.length - 1];
  const other = cand.filter((w) => w !== victim).slice(0, 2);
  const devA = 'd1'.repeat(16); const devB = 'd2'.repeat(16);
  await post('/api/szo/progress', { date: sz.date, words: [victim, ...other], elapsed: 41000, device: devA, name: 'Levonandó Lili' });
  await post('/api/szo/progress', { date: sz.date, words: other, elapsed: 52000, device: devB, name: 'Érintetlen Ernő' });
  const row = async (n) => (await (await fetch(BASE + '/api/szo/leaderboard')).json()).entries.find((e) => e.name === n);
  const a0 = await row('Levonandó Lili'); const b0 = await row('Érintetlen Ernő');
  r = await post('/api/admin/szo', { action: 'ban', word: victim }, adm);
  check('tiltás a mai rácsból: 200', r.status === 200);
  const a1 = await row('Levonandó Lili'); const b1 = await row('Érintetlen Ernő');
  check('akinél megvolt, annál a szó pontja és darabja levonódik, az idő marad', a1 && a1.points === a0.points - pts(victim) && a1.count === a0.count - 1 && a1.elapsed === a0.elapsed, JSON.stringify({ a0, a1, victim }));
  check('akinél nem volt meg, annak az eredménye nem változik', b1 && b1.points === b0.points && b1.count === b0.count, JSON.stringify({ b0, b1 }));
  const res = await redis.hgetall('szo:res:' + sz.date);
  const resA = Object.values(res).find((v) => v.endsWith(`:${a1.points}`) && v.startsWith(`${a1.count}:`));
  check('a saját eredmény (archívum) is újraszámolódik', !!resA, JSON.stringify(res));
  const foundA = Object.values(await redis.hgetall('szo:found:' + sz.date)).map((v) => JSON.parse(v));
  check('a kitiltott szó a megtalált szavak közül is kikerül', foundA.every((ws) => !ws.includes(victim)));
  await post('/api/admin/szo', { action: 'unban', word: victim }, adm);
}

section('Sudoku 9x9: külön rejtvény, ranglista, archívum, admin');
{
  const s6 = await (await fetch(BASE + '/api/sudoku')).json();
  const s9 = await (await fetch(BASE + '/api/sudoku?size=9')).json();
  check('9x9: 81 mező, a 6x6-ossal azonos nehézség és sorszám', s9.size === 9 && s9.givens?.length === 81 && s9.level === s6.level && s9.number === s6.number && s6.size === 6, JSON.stringify({ l6: s6.level, l9: s9.level }));
  check('9x9: a megoldás nem megy ki', !('solution' in s9));
  const st9 = JSON.parse(await redis.get('sudoku9:puzzle:' + s9.date));
  const dev9 = '7a'.repeat(16);
  let rr = await post('/api/sudoku/solve', { date: s9.date, size: 9, grid: st9.solution.map((x, i) => (i === 0 ? (x % 9) + 1 : x)), elapsed: 300000, device: dev9, name: 'Kilences Klára' });
  check('9x9: hibás rács: 400', rr.status === 400);
  rr = await post('/api/sudoku/solve', { date: s9.date, size: 9, grid: st9.solution.slice(0, 36), elapsed: 300000, device: dev9, name: 'Kilences Klára' });
  check('9x9: 36 elemű rács a 9x9-esre: 400', rr.status === 400);
  rr = await post('/api/sudoku/solve', { date: s9.date, size: 9, grid: st9.solution, elapsed: 300000, device: dev9, name: 'Kilences Klára' });
  const rj9 = await rr.json();
  check('9x9: helyes megoldás elfogadva, statisztikával', rr.status === 200 && rj9.stats?.mine === 300000, JSON.stringify(rj9));
  const lb9 = await (await fetch(BASE + '/api/sudoku/leaderboard?size=9')).json();
  const lb6 = await (await fetch(BASE + '/api/sudoku/leaderboard')).json();
  check('9x9: a saját ranglistáján szerepel, a 6x6-oson nem', lb9.size === 9 && lb9.entries.some((e) => e.name === 'Kilences Klára') && !lb6.entries.some((e) => e.name === 'Kilences Klára'));
  const again = await (await fetch(BASE + `/api/sudoku?size=9&device=${dev9}`)).json();
  check('9x9: a megoldó megkapja a megoldást és az idejét', again.mine === 300000 && again.solution?.length === 81);
  const mine6 = await (await fetch(BASE + `/api/sudoku?device=${dev9}`)).json();
  check('9x9: a 6x6-os eredményét nem érinti', !mine6.mine);
  // korábbi nap 9x9-ese utólag is elkészül (az indulás óta), jövőbeli nem
  const past = '2026-11-12';
  const p9 = await (await fetch(BASE + `/api/sudoku?size=9&date=${past}`)).json();
  check('9x9: korábbi nap 9x9-ese utólag is elérhető, azonos nehézséggel', p9.givens?.length === 81 && p9.level === 2, JSON.stringify(p9).slice(0, 120));
  const early = await fetch(BASE + '/api/sudoku?size=9&date=2026-11-01');
  check('9x9: az indulás előtti napra nincs', early.status === 404);
  // archívum: bejelentkezve külön 6x6 és 9x9 idő
  const arcDate = '2026-11-12';
  await redis.set('sudoku:puzzle:' + arcDate, JSON.stringify({ date: arcDate, level: 2, givens: Array(36).fill(0), solution: Array(36).fill(1), clues: 0 }));
  await redis.hset('sudoku9:res:' + arcDate, 'u:' + (await (await fetch(BASE + '/api/auth/session', { headers: { cookie: cA.header() } })).json()).user.id, '123000');
  const arc = await (await fetch(BASE + '/api/sudoku/archive', { headers: { cookie: cA.header() } })).json();
  const it = (arc.items || []).find((x) => x.date === arcDate);
  check('archívum (6x6): a 9x9-es idő nem keveredik bele', it && it.solvedMs == null && it.size === 6 && it.givens.length === 36, JSON.stringify(it));
  const arc9 = await (await fetch(BASE + '/api/sudoku/archive?size=9', { headers: { cookie: cA.header() } })).json();
  const it9 = (arc9.items || []).find((x) => x.date === arcDate);
  check('külön 9x9-es archívum: a 9x9-es rács és idő, a hiányzó korábbi 9x9-es elkészül', arc9.size === 9 && it9 && it9.solvedMs === 123000 && it9.givens.length === 81 && it9.level === 2, JSON.stringify(it9).slice(0, 160));
}

section('Heti mini admin: sorrend, ütemezés, készítő (mint a titkosírásnál)');
{
  const rowsS = [['k','e','r','t','#'],['#','#','#','#','#'],['#','#','#','#','#'],['#','#','#','#','#'],['#','#','#','#','#']];
  const entS = [['A',0,0,'kert'],['D',0,0,'k'],['D',0,1,'e'],['D',0,2,'r'],['D',0,3,'t']].map(([dir,row,col,word])=>({dir,row,col,len:word.length,word,clue:'Q '+word}));
  const savedQ = await redis.get('mini:queue'); const savedP = await redis.get('mini:published');
  // a mostani hét már megjelent (különben a lekérés kitenné a várólista elsőjét)
  const mon = (() => { const d = new Date(`${budapestToday}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); })();
  await redis.set('mini:published', JSON.stringify([{ id: 'pcur', rows: rowsS, entries: entS, week: mon, publishedAt: new Date().toISOString() }]));
  await redis.set('mini:queue', JSON.stringify(['s1','s2','s3'].map((id) => ({ id, rows: rowsS, entries: entS }))));
  let st = await (await fetch(BASE + '/api/admin/mini', { headers: adm })).json();
  const w0 = st.week;
  const add = (n) => { const d = new Date(`${w0}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 7 * n); return d.toISOString().slice(0, 10); };
  let rr = await post('/api/admin/mini', { action: 'moveQueued', id: 's3', to: 0 }, adm);
  st = await (await fetch(BASE + '/api/admin/mini', { headers: adm })).json();
  check('sorrend: a 3. elem az első helyre kerül', rr.status === 200 && st.queue.map((q) => q.id).join() === 's3,s1,s2');
  rr = await post('/api/admin/mini', { action: 'patchQueued', id: 's2', scheduledWeek: add(1), author: '  Kovács  Anna ' }, adm);
  st = await (await fetch(BASE + '/api/admin/mini', { headers: adm })).json();
  const s2 = st.queue.find((q) => q.id === 's2');
  check('ütemezés és készítő mentése (a név körüli szóközök levágva)', rr.status === 200 && s2.scheduledWeek === add(1) && s2.author === 'Kovács  Anna', JSON.stringify(s2).slice(0, 200));
  check('várható hetek: a beütemezett a saját hetén, a többi sorban körülötte', JSON.stringify(st.scheduled) === JSON.stringify([add(2), add(3), add(1)]), JSON.stringify(st.scheduled));
  rr = await post('/api/admin/mini', { action: 'patchQueued', id: 's2', scheduledWeek: '2026-11-17' }, adm);
  check('nem hétfő: 400', rr.status === 400);
  rr = await post('/api/admin/mini', { action: 'patchQueued', id: 's2', scheduledWeek: add(-1) }, adm);
  check('elmúlt hét: 400', rr.status === 400);
  rr = await post('/api/admin/mini', { action: 'patchQueued', id: 's2', scheduledWeek: '', author: '' }, adm);
  st = await (await fetch(BASE + '/api/admin/mini', { headers: adm })).json();
  check('ütemezés és készítő törlése', !st.queue.find((q) => q.id === 's2').scheduledWeek && !st.queue.find((q) => q.id === 's2').author);
  rr = await post('/api/admin/mini', { action: 'moveQueued', id: 'nincs', to: 0 }, adm);
  check('nem létező elem áthelyezése: 404', rr.status === 404);
  // szerkesztőből: készítő és ütemezés a piszkozattal együtt mentődik és kerül a várólistára
  rr = await post('/api/admin/mini/drafts', { action: 'editQueued', id: 's1' }, adm); let j = await rr.json();
  const dd = (await (await fetch(BASE + `/api/admin/mini/drafts?id=${j.id}`, { headers: adm })).json()).draft;
  rr = await post('/api/admin/mini/drafts', { action: 'save', id: dd.id, rev: dd.rev, title: dd.title, rows: dd.rows, clues: dd.clues, author: 'Szerkesztő Szilvi', scheduledWeek: add(3) }, adm); const sv = await rr.json();
  rr = await post('/api/admin/mini/drafts', { action: 'publish', id: dd.id, rev: sv.draft.rev }, adm);
  st = await (await fetch(BASE + '/api/admin/mini', { headers: adm })).json();
  const s1 = st.queue.find((q) => q.id === 's1');
  check('szerkesztőből: készítő és ütemezett hét a helyén maradó elemen', rr.status === 200 && s1.author === 'Szerkesztő Szilvi' && s1.scheduledWeek === add(3) && st.queue.map((q) => q.id).join() === 's3,s1,s2', JSON.stringify(s1).slice(0, 200));
  if (savedQ) await redis.set('mini:queue', savedQ); else await redis.del('mini:queue');
  if (savedP) await redis.set('mini:published', savedP); else await redis.del('mini:published');
}

section('Szólánc: megoldás ellenőrzése, ranglista (előbb a lépések, aztán az idő)');
{
  const L = await import(pathToFileURL(`${REPO}/lib/szolanc.js`).href);
  const p = await (await fetch(BASE + '/api/szolanc')).json();
  check('szólánc: a mai feladvány elérhető', !!p.start && !!p.end && p.par >= 4, JSON.stringify(p));
  const best = L.shortestPath(p.start, p.end);
  // egy eggyel hosszabb, de érvényes lánc: a kezdőszóból egy olyan szomszédra lépünk, amelyből a cél
  // ugyanolyan messze van, mint a kezdőszóból
  let longer = null;
  const { SZOLANC_WORDS } = await import(pathToFileURL(`${REPO}/lib/szolancData.js`).href);
  for (const w of SZOLANC_WORDS) {
    if (w === p.start || !L.oneLetterApart(p.start, w)) continue;
    const rest = L.shortestPath(w, p.end);
    if (rest.length === best.length && !rest.includes(p.start)) { longer = [p.start, ...rest]; break; }
  }
  const sub = (chain, elapsed, dev, name) => post('/api/szolanc/solve', { date: budapestToday, chain, elapsed, device: dev.repeat(32).slice(0, 32), name });
  let rr = await sub([p.start, p.end], 50000, 'a', 'Csaló Csaba');
  check('szólánc: érvénytelen lánc: 400', rr.status === 400);
  rr = await sub(best, 90000, 'b', 'Lassú Lóránt');
  const j = await rr.json();
  check('szólánc: a legrövidebb lánc elfogadva', rr.status === 200 && j.stats?.mine?.s === best.length - 1, JSON.stringify(j));
  rr = await sub(best, 40000, 'c', 'Gyors Gizi');
  if (longer) rr = await sub(longer, 10000, 'd', 'Kerülő Kati');
  const lb = await (await fetch(BASE + '/api/szolanc/leaderboard')).json();
  const names = lb.entries.map((e) => e.name);
  check('szólánc ranglista: azonos lépésszámnál a gyorsabb elöl, a hosszabb lánc (gyorsabb idővel is) hátrébb', names.indexOf('Gyors Gizi') < names.indexOf('Lassú Lóránt') && (!longer || names.indexOf('Kerülő Kati') > names.indexOf('Lassú Lóránt')) && !names.includes('Csaló Csaba'), JSON.stringify(lb.entries));
  rr = await sub(best, 1000, 'b', 'Lassú Lóránt');
  const lb2 = await (await fetch(BASE + '/api/szolanc/leaderboard')).json();
  check('szólánc: szereplőnként az első megoldás számít', lb2.entries.find((e) => e.name === 'Lassú Lóránt').elapsed === 90000);
}

section('Szólánc: már megfejtett állapot a szerverről (más eszközön és bejelentkezés után is)');
{
  const p = await (await fetch(BASE + '/api/szolanc')).json();
  const L = await import(pathToFileURL(`${REPO}/lib/szolanc.js`).href);
  const best = L.shortestPath(p.start, p.end);
  const dev = 'e7'.repeat(16);
  let j = await (await fetch(BASE + `/api/szolanc?device=${dev}`)).json();
  check('még nem fejtette meg: nincs saját eredmény', j.mine === null);
  await post('/api/szolanc/solve', { date: budapestToday, chain: best, elapsed: 33000, device: dev, name: 'Vendég Vera' });
  j = await (await fetch(BASE + `/api/szolanc?device=${dev}`)).json();
  check('ugyanazon az eszközön: megfejtett, a lánccal együtt', j.mine?.steps === best.length - 1 && j.mine.elapsed === 33000 && JSON.stringify(j.mine.chain) === JSON.stringify(best), JSON.stringify(j.mine));
  // bejelentkezve ugyanezzel az eszközzel: az eredmény átkerül a fiókhoz
  j = await (await fetch(BASE + `/api/szolanc?device=${dev}`, { headers: { cookie: cA.header() } })).json();
  check('bejelentkezve ugyanezen az eszközön: megfejtettként jön', j.mine?.steps === best.length - 1);
  j = await (await fetch(BASE + `/api/szolanc?device=${'f8'.repeat(16)}`, { headers: { cookie: cA.header() } })).json();
  check('a fiókkal másik eszközön is megfejtettként jön', j.mine?.steps === best.length - 1 && Array.isArray(j.mine.chain));
}

section('Egyedi linkek: közösségi és korábbi Titkosírások saját oldala, előnézeti képpel (megfejtés nélkül)');
{
  const hist = JSON.parse((await redis.get('rotation:history')) || '[]');
  const live = JSON.parse((await redis.get('puzzles:list')) || '[]');
  const pastIdx = hist.findLastIndex((h) => h?.shownDate && h.shownDate < budapestToday);
  const past = hist[pastIdx];
  const src = live.find((x) => x.id === past?.id) || past;
  if (past && src?.answer) {
    const ans = String(src.answer).trim().toUpperCase();
    let rr = await fetch(BASE + `/archive/titkosiras/${past.shownDate}`);
    const h = await rr.text();
    const clue = String(src.clue).replace(/\s*\([\d,\s-]+\)\s*$/, '').trim();
    const titleTag = (h.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
    check('korábbi Titkosírás saját oldala: 200, a címben a rejtvény szövege, előnézeti kép (og:image) hivatkozva', rr.status === 200 && titleTag.includes('Titkosírás #') && h.includes('og:image') && /archive\/titkosiras\/[\d-]+\/opengraph-image/.test(h), titleTag);
    check('korábbi Titkosírás oldala: a megfejtés nincs benne', !new RegExp(`\\b${ans}\\b`).test(h.replace(/<script[\s\S]*?<\/script>/g, '')), '');
    check('korábbi Titkosírás oldala: külön oldal a listán kívül (vissza gomb a Korábbi Titkosírásokhoz, „Titkosírás #” fejléc, a rejtvény szövege), szűrők és évek nélkül', h.includes('Vissza a Korábbi Titkosírásokhoz') && h.includes('puzzle-title') && h.includes('clue-text') && !h.includes('archive-month-head') && !h.includes('Vissza a mai rejtvényhez'), '');
    rr = await fetch(BASE + `/archive/titkosiras/${past.shownDate}/opengraph-image`);
    const buf = Buffer.from(await rr.arrayBuffer());
    check('korábbi Titkosírás előnézeti képe: PNG', rr.status === 200 && /png/.test(rr.headers.get('content-type') || '') && buf.length > 5000 && buf.slice(1, 4).toString() === 'PNG', `(${rr.status} ${buf.length})`);
    rr = await fetch(BASE + `/archive/titkosiras/${budapestToday}`); check('a mai (még futó) Titkosírásnak nincs ilyen oldala: 404', rr.status === 404, `(${rr.status})`);
    rr = await fetch(BASE + '/archive/titkosiras/2001-01-01'); check('nem létező nap: 404', rr.status === 404, `(${rr.status})`);
    const smx2 = await (await fetch(BASE + '/sitemap.xml')).text();
    check('az oldaltérképen a korábbi Titkosírások saját oldalai is szerepelnek', smx2.includes(`/archive/titkosiras/${past.shownDate}<`), '');
  } else check('korábbi Titkosírás a teszthez', false, 'nincs');
  const items = (await (await fetch(BASE + '/api/community')).json()).items || [];
  const it = items[0];
  if (it) {
    let rr = await fetch(BASE + `/kozossegi/${it.id}`);
    const h = await rr.text();
    const titleTag = (h.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
    check('közösségi Titkosírás saját oldala: 200, a címben a rejtvény szövege, előnézeti kép hivatkozva', rr.status === 200 && /Közösségi Titkosírás #\d+:/.test(titleTag) && /kozossegi\/[^"/]+\/opengraph-image/.test(h), titleTag);
    rr = await fetch(BASE + `/kozossegi/${it.id}/opengraph-image`);
    const buf = Buffer.from(await rr.arrayBuffer());
    check('közösségi Titkosírás előnézeti képe: PNG', rr.status === 200 && buf.slice(1, 4).toString() === 'PNG' && buf.length > 5000, `(${rr.status})`);
    rr = await fetch(BASE + '/kozossegi/nincs-ilyen-azonosito'); check('nem létező közösségi Titkosírás: 404', rr.status === 404, `(${rr.status})`);
    const smx3 = await (await fetch(BASE + '/sitemap.xml')).text();
    check('az oldaltérképen a közösségi Titkosírások saját oldalai is szerepelnek', smx3.includes(`/kozossegi/${it.id}<`), '');
  } else check('közösségi Titkosírás a teszthez', false, 'nincs');
  {
    // Sorszám: a beküldés időrendjében, egyedi, és a lista elemei is megkapják.
    const nums = items.map((x) => x.number);
    const chron = [...items].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    check('közösségi Titkosírások sorszáma: mindegyiknek van, egyedi, időrendben növekvő', nums.every((n) => n > 0) && new Set(nums).size === nums.length && chron.every((x, i) => i === 0 || x.number > chron[i - 1].number), JSON.stringify(chron.map((x) => [x.createdAt, x.number])));
    const again = (await (await fetch(BASE + '/api/community')).json()).items || [];
    check('a sorszám nem változik újratöltéskor', again.every((x) => items.find((y) => y.id === x.id)?.number === x.number), '');
  }
  // A közösségi Titkosírás saját oldala: csak ez a rejtvény, a lista (rendezés, beküldés gomb) nélkül.
  if (it) {
    const h = await (await fetch(BASE + `/kozossegi/${it.id}`)).text();
    check('közösségi Titkosírás oldala: külön oldal a listán kívül (vissza gomb, „Közösségi Titkosírás” fejléc), rendezés és beküldés gomb nélkül', h.includes('Vissza a Közösségi Titkosírásokhoz') && h.includes('puzzle-title') && h.includes('community-single') && !h.includes('Írj te is Titkosírást') && !h.includes('Rendezés'), '');
    const rr = await fetch(BASE + `/kozossegi?r=${it.id}`);
    check('a régi megosztott link (/kozossegi?r=…) továbbra is megnyílik', rr.status === 200, `(${rr.status})`);
  }
  // A többi játék korábbi rejtvényeinek saját oldalai (tegnapi nap; a rejtvények előtte elkészülnek).
  const y = (() => { const d = new Date(budapestToday + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); })();
  await fetch(BASE + `/api/szo?date=${y}`);
  await fetch(BASE + `/api/sudoku?date=${y}&size=6`);
  const smx4 = await (await fetch(BASE + '/sitemap.xml')).text();
  const pages = [
    ['Szókereső', `/archive/szokereso/${y}`, 'Vissza a Korábbi Szókeresőkhöz', 'Szókereső #'],
    ['Szólánc', `/archive/szolanc/${y}`, 'Vissza a Korábbi Szóláncokhoz', 'Szólánc #'],
    ['Sudoku 6×6', `/archive/sudoku/${y}`, 'Vissza a Korábbi Sudokukhoz', 'Sudoku 6×6 #'],
    ['Sudoku 9×9', `/archive/sudoku9/${y}`, 'Vissza a Korábbi Sudokukhoz', 'Sudoku 9×9 #'],
  ];
  const pubs = JSON.parse((await redis.get('mini:published')) || '[]');
  const thisWk = (() => { const d = new Date(budapestToday + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); })();
  const pastMini = pubs.filter((x) => x.week && x.week < thisWk).pop();
  if (pastMini) pages.push(['Heti Mini', `/archive/mini/${pastMini.week}`, 'Vissza a Korábbi Heti Minikhez', 'Heti Mini #']);
  else check('korábbi Heti Mini a teszthez', false, 'nincs');
  for (const [name, path, back, head] of pages) {
    let rr = await fetch(BASE + path);
    const h = await rr.text();
    const titleTag = (h.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
    check(`korábbi ${name} saját oldala: 200, cím, vissza gomb, napi fejléc, előnézeti kép, a lista szűrői nélkül`, rr.status === 200 && titleTag.includes(head) && h.includes(back) && h.includes('puzzle-title') && h.includes(`${path}/opengraph-image`) && !h.includes('archive-month-head'), `${rr.status} ${titleTag}`);
    rr = await fetch(BASE + `${path}/opengraph-image`);
    const buf = Buffer.from(await rr.arrayBuffer());
    check(`korábbi ${name} előnézeti képe: PNG 1200×630`, rr.status === 200 && buf.slice(1, 4).toString() === 'PNG' && buf.readUInt32BE(16) === 1200 && buf.readUInt32BE(20) === 630, `(${rr.status} ${buf.length})`);
    check(`az oldaltérképen a korábbi ${name} saját oldala`, smx4.includes(`${path}<`), '');
  }
  for (const path of [`/archive/szokereso/${budapestToday}`, `/archive/szolanc/${budapestToday}`, `/archive/sudoku/${budapestToday}`, `/archive/mini/${thisWk}`, '/archive/szolanc/2001-01-01', '/archive/sudoku9/nem-datum']) {
    const rr = await fetch(BASE + path);
    check(`a mai, jövőbeli vagy nem létező rejtvénynek nincs saját oldala: ${path} 404`, rr.status === 404, `(${rr.status})`);
  }
  {
    // a Heti Mini oldala és képe a megfejtés betűit nem tartalmazza
    if (pastMini) {
      const h = (await (await fetch(BASE + `/archive/mini/${pastMini.week}`)).text()).replace(/<script[\s\S]*?<\/script>/g, '');
      const words = (pastMini.entries || []).map((e) => String(e.word || '').toUpperCase()).filter((w) => w.length >= 3);
      check('korábbi Heti Mini oldala: a megfejtés szavai nincsenek benne', words.every((w) => !h.includes(w)), '');
    }
  }
}

section('Szólánc: a félkész lánc a szerveren is mentődik (máshol vagy később onnan folytatódik)');
{
  const p = await (await fetch(BASE + '/api/szolanc')).json();
  const L = await import(pathToFileURL(`${REPO}/lib/szolanc.js`).href);
  const best = L.shortestPath(p.start, p.end);
  const part = best.slice(0, -1);
  const dev = 'a9'.repeat(16);
  const prog = (b, h = {}) => post('/api/szolanc/progress', { date: budapestToday, device: dev, elapsed: 21000, ...b }, h);
  let j = await (await fetch(BASE + `/api/szolanc?device=${dev}`)).json();
  check('szólánc: még nincs mentett haladás', j.progress === null, JSON.stringify(j.progress));
  let rr = await prog({ chain: [p.start, p.end] });
  check('szólánc haladás: a célszót tartalmazó (kész) lánc nem haladás: 400', rr.status === 400);
  rr = await prog({ chain: [p.start, 'qqqq'] });
  check('szólánc haladás: érvénytelen lépés: 400', rr.status === 400);
  rr = await prog({ chain: part });
  check('szólánc haladás: a félkész lánc elmentve', rr.status === 200, `(${rr.status})`);
  j = await (await fetch(BASE + `/api/szolanc?device=${dev}`)).json();
  check('szólánc: újra megnyitva a félkész lánc és az idő a szerverről jön', JSON.stringify(j.progress?.chain) === JSON.stringify(part) && j.progress.elapsed === 21000, JSON.stringify(j.progress));
  await post('/api/szolanc/solve', { date: budapestToday, chain: best, elapsed: 30000, device: dev, name: 'Folytató Feri' });
  j = await (await fetch(BASE + `/api/szolanc?device=${dev}`)).json();
  check('szólánc: megfejtés után már nem a félkész lánc jön', !!j.mine && j.progress === null, JSON.stringify(j));
}

section('Ranglisták: nem kerülhetnek CDN-gyorsítótárba (különben megfejtés után nem látszik az új eredmény)');
for (const u of ['/api/leaderboard', '/api/szo/leaderboard', '/api/szolanc/leaderboard', '/api/sudoku/leaderboard', '/api/sudoku/leaderboard?size=9', '/api/mini/leaderboard']) {
  const rr = await fetch(BASE + u);
  check(`${u}: Cache-Control no-store`, /no-store/.test(rr.headers.get('cache-control') || ''), rr.headers.get('cache-control'));
}
{
  // sudoku: megfejtés után azonnal rajta van a ranglistán
  const s6 = await (await fetch(BASE + '/api/sudoku')).json();
  const st6 = JSON.parse(await redis.get('sudoku:puzzle:' + s6.date));
  const rr = await post('/api/sudoku/solve', { date: s6.date, size: 6, grid: st6.solution, elapsed: 77000, device: '9c'.repeat(16), name: 'Azonnal Anna' });
  const lb = await (await fetch(BASE + '/api/sudoku/leaderboard')).json();
  check('sudoku: a megfejtő azonnal a ranglistán', rr.status === 200 && lb.entries.some((e) => e.name === 'Azonnal Anna'));
}

section('Szólánc archívum');
{
  let rr = await fetch(BASE + '/api/szolanc/archive');
  check('szólánc archívum vendégként: 401', rr.status === 401);
  rr = await fetch(BASE + '/api/szolanc/archive', { headers: { cookie: cA.header() } });
  const j = await rr.json();
  check('szólánc archívum bejelentkezve: lista (a mai nap nincs benne)', rr.status === 200 && Array.isArray(j.items) && j.items.every((x) => x.date < budapestToday && x.start && x.end && x.level >= 1), JSON.stringify(j).slice(0, 200));
}

section('Szólánc admin: javaslatok, beemelés a következő szabad napra, törlés');
{
  let st = await (await fetch(BASE + '/api/admin/szolanc', { headers: adm })).json();
  check('admin: a mai és a következő 20 nap, a következő szabad nap holnaptól', st.days?.length === 21 && st.next > st.today && st.nextLevel >= 1, JSON.stringify({ next: st.next, lv: st.nextLevel }));
  let rr = await post('/api/admin/szolanc', { action: 'suggest', level: st.nextLevel, count: 10 }, adm);
  const sg = (await rr.json()).suggestions || [];
  check('admin: 10 javaslat a következő nap nehézségével, mindegyiknél a legrövidebb utak', sg.length === 10 && sg.every((x) => x.level === st.nextLevel && x.allPaths.length === x.paths && x.allPaths.every((pp) => pp.length === x.par + 1)), JSON.stringify(sg[0]));
  const ex = sg.slice(0, 3).map((x) => `${x.start}>${x.end}`);
  rr = await post('/api/admin/szolanc', { action: 'suggest', level: st.nextLevel, count: 3, exclude: ex }, adm);
  const sg2 = (await rr.json()).suggestions || [];
  check('admin: pótlás – a kizárt párok nem jönnek újra', sg2.length === 3 && sg2.every((x) => !ex.includes(`${x.start}>${x.end}`)));
  const next = st.next;
  rr = await post('/api/admin/szolanc', { action: 'pick', start: sg[0].start, end: sg[0].end }, adm);
  let j = await rr.json();
  const dd = j.days?.find((d) => d.date === next);
  check('admin: beemelés a következő szabad napra', rr.status === 200 && j.date === next && dd?.picked && dd.start === sg[0].start && j.next > next, JSON.stringify({ date: j.date, dd }));
  // rossz nehézségű feladvány nem emelhető be
  // biztosan eltérő lépésszámú nehézség (4 lépéses ↔ 5 lépéses), hogy egyik szóhosszon se illeszkedjen
  const wantLv = j.nextLevel <= 2 ? 5 : 1;
  const wrongLv = (await (await post('/api/admin/szolanc', { action: 'suggest', level: wantLv, count: 1 }, adm)).json()).suggestions[0];
  rr = await post('/api/admin/szolanc', { action: 'pick', start: wrongLv.start, end: wrongLv.end }, adm);
  check('admin: más nehézségű feladvány nem emelhető be: 400', rr.status === 400);
  rr = await post('/api/admin/szolanc', { action: 'remove', date: next }, adm);
  j = await rr.json();
  check('admin: törlés után a nap ismét automatikus', rr.status === 200 && !j.days.find((d) => d.date === next).picked && j.next === next);
  rr = await post('/api/admin/szolanc', { action: 'remove', date: st.today }, adm);
  check('admin: a mai nap nem törölhető: 400', rr.status === 400);
  rr = await fetch(BASE + '/api/admin/szolanc');
  check('admin nélkül: 401', rr.status === 401);
}

section('Heti összesítő videó (Reels): adat-végpont a renderelőnek');
{
  const { reelWeekFor, addDays } = await import(pathToFileURL(`${REPO}/lib/reelData.js`).href);
  const { from, to } = reelWeekFor(budapestToday);
  const savedHistory = await redis.get('rotation:history');
  const savedList = await redis.get('puzzles:list');
  const hist = JSON.parse(savedHistory || '[]');
  const week = Array.from({ length: 7 }, (_, i) => ({
    id: `reel${i}`, shownDate: addDays(from, i), clue: `Hét ${i}. napja, (javítás előtt) (4)`, answer: `NAP${i}`,
    hints: { definicio: { enabled: true, text: 'd', words: [0] }, indikator: { enabled: true, text: 'i', words: [1] }, fodder: { enabled: false, text: '', words: [2] } },
  }));
  await redis.set('rotation:history', JSON.stringify([...hist, ...week]));
  const live = JSON.parse(savedList || '[]');
  await redis.set('puzzles:list', JSON.stringify([...live, { ...week[2], clue: 'Szerdai, javítva', answer: 'JAVÍTOTT' }]));
  await redis.del(`social:reelfb:${from}`, `social:reelig:${from}`);
  const CRON = { authorization: 'Bearer helyi-cron-titok' };
  const get = (q = '', headers = CRON) => fetch(`${BASE}/api/social/reel${q}`, { headers });

  let rr = await get('', {}); check('reel adatok hitelesítés nélkül: 401', rr.status === 401);
  rr = await get('', { authorization: 'Bearer rossz' }); check('reel adatok rossz titokkal: 401', rr.status === 401);
  const seqFb = await redis.get('social:seq:fb');
  rr = await get('?dry=1'); let j = await rr.json();
  check('próbafuttatás: 200, az előző teljes hét 7 rejtvénye sorban', rr.status === 200 && j.from === from && j.to === to && j.puzzles.length === 7 && j.puzzles.every((p, i) => p.date === addDays(from, i)), JSON.stringify({ from: j.from, n: j.puzzles?.length }));
  check('próbafuttatás: a téma nincs kiosztva (a ritmus nem lép)', (await redis.get('social:seq:fb')) === seqFb && !(await redis.get(`social:reelfb:${from}`)));
  const p0 = j.puzzles[0];
  check('a szavak a tipptípusokkal (kikapcsolt tipp nélkül), az enumeráció a szövegből lekerül', p0.tokens[0].m?.[0] === 'definicio' && p0.tokens.find((t) => t.w === 1)?.m?.[0] === 'indikator' && !p0.tokens.find((t) => t.w === 2)?.m && !p0.tokens.some((t) => t.t.includes('(4)')) && p0.enumeration === '(4)', JSON.stringify(p0.tokens.slice(0, 5)));
  check('az élő listában javított rejtvény a javított szöveggel és megfejtéssel', j.puzzles[2].answer === 'JAVÍTOTT' && j.puzzles[2].tokens[0].t === 'Szerdai');
  check('feliratok: dátumtartomány, a mai titkosírás linkje hozzászólásban, az Instagramon link nélkül', j.captions.fb.includes(`${from.replace(/-/g, '.')}.`) && /\/titkosiras$/.test(j.captions.fbComment) && !/https?:\/\//.test(j.captions.ig));
  check('alkalmi kinézet (pl. karácsony) a mai nap szerint', j.xmas === seasonFor(budapestToday), String(j.xmas));
  // a mai rejtvény a videó végére: megfejtés és tipp-kiemelés nélkül
  {
    const h2 = JSON.parse((await redis.get('rotation:history')) || '[]');
    await redis.set('rotation:history', JSON.stringify([...h2, { id: 'reelma', shownDate: budapestToday, clue: 'Mai titok, szép (5)', answer: 'TITOK', hints: { definicio: { enabled: true, text: 'd', words: [0] } } }]));
    const jt = await (await get('?dry=1')).json();
    const tp = jt.todayPuzzle;
    check('a mai rejtvény: dátum, betűszám, szavak tipp-jelölés nélkül, megfejtés nélkül', tp && tp.date === budapestToday && tp.enumeration === '(5)' && tp.tokens.length > 0 && tp.tokens.every((t) => !t.m) && !('answer' in tp) && !JSON.stringify(tp).includes('TITOK'), JSON.stringify(tp));
    await redis.set('rotation:history', JSON.stringify(h2));
  }

  rr = await get(); j = await rr.json();
  const themes1 = j.themes;
  {
    const { weekTheme } = await import(pathToFileURL(`${REPO}/lib/reelData.js`).href);
    check('éles lekérés: minden platformon ugyanaz a téma, a hét sorszáma szerint (páros hét világos, páratlan sötét); a képes posztok ritmusa nem lép', themes1.fb === weekTheme(from) && themes1.ig === weekTheme(from) && (await redis.get('social:seq:fb')) === seqFb, JSON.stringify(themes1));
  }
  rr = await get(); j = await rr.json();
  check('ismételt lekérés: ugyanaz a téma (a ritmus nem lép tovább)', j.themes.fb === themes1.fb && j.themes.ig === themes1.ig && !j.done.fb && !j.done.ig);

  const mark = (body, headers = CRON) => fetch(`${BASE}/api/social/reel`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  rr = await mark({ from, platform: 'fb', id: 'v1' }, {}); check('kiment poszt jelzése hitelesítés nélkül: 401', rr.status === 401);
  rr = await mark({ from, platform: 'x', id: 'v1' }); check('jelzés ismeretlen platformmal: 400', rr.status === 400);
  rr = await mark({ from: addDays(from, 1), platform: 'fb', id: 'v1' }); check('jelzés nem hétfői dátummal: 400', rr.status === 400);
  rr = await mark({ from, platform: 'fb', id: '1234_5678' }); check('jelzés: 200', rr.status === 200);
  j = await (await get()).json();
  check('a kiment Facebook poszt jelölve, a téma megmaradt, az Instagram még hátravan', j.done.fb === '1234_5678' && !j.done.ig && j.themes.fb === themes1.fb);
  // dupla posztolás elleni zár: egy platformot csak egy futás foglalhat le
  await redis.del(`social:reelig:${from}:zar`, `social:reelfb:${from}:zar`);
  rr = await mark({ action: 'claim', from, platform: 'ig' }, {}); check('zár hitelesítés nélkül: 401', rr.status === 401);
  rr = await mark({ action: 'claim', from: addDays(from, 1), platform: 'ig' }); check('zár nem hétfői dátummal: 400', rr.status === 400);
  rr = await mark({ action: 'claim', from, platform: 'fb' }); check('a már kiment platform nem foglalható le: 409', rr.status === 409);
  const claims = await Promise.all([1, 2, 3].map(() => mark({ action: 'claim', from, platform: 'ig' })));
  check('egyszerre több futás: csak egy foglalhatja le az Instagramot (200, a többi 409)', claims.filter((r) => r.status === 200).length === 1 && claims.filter((r) => r.status === 409).length === 2, claims.map((r) => r.status).join(','));
  rr = await mark({ action: 'release', from, platform: 'ig' }); check('a zár feloldása: 200', rr.status === 200);
  rr = await mark({ action: 'claim', from, platform: 'ig' }); check('feloldás után újra lefoglalható', rr.status === 200);
  await redis.del(`social:reelig:${from}:zar`);

  rr = await get(`?from=${addDays(from, 2)}`); check('nem hétfői hét: 400', rr.status === 400);
  rr = await get(`?from=${reelWeekFor(addDays(budapestToday, 7)).from}`); check('a folyamatban lévő hét nem kérhető: 400', rr.status === 400);
  rr = await get(`?from=${addDays(from, -7)}&dry=1`); j = await rr.json();
  check('korábbi hét kérhető (ott most nincs rejtvény)', rr.status === 200 && j.from === addDays(from, -7) && Array.isArray(j.puzzles) && !j.puzzles.some((p) => p.answer.startsWith('NAP')));

  if (savedHistory == null) await redis.del('rotation:history'); else await redis.set('rotation:history', savedHistory);
  if (savedList == null) await redis.del('puzzles:list'); else await redis.set('puzzles:list', savedList);
  await redis.del(`social:reelfb:${from}`, `social:reelig:${from}`);
}

section('TikTok: fiók összekapcsolása (hamis TikTok API), token a renderelőnek, leválasztás');
{
  const http = await import('node:http');
  const ttLog = [];
  let refreshN = 0;
  let failRefresh = false;
  const ttSrv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      const u = new URL(req.url, 'http://x');
      const form = Object.fromEntries(new URLSearchParams(body));
      ttLog.push({ path: u.pathname, form, auth: req.headers.authorization || '' });
      const send = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
      if (u.pathname === '/v2/oauth/token/') {
        if (form.client_key !== 'tk-kulcs' || form.client_secret !== 'tk-titok') return send(400, { error: 'invalid_client' });
        if (form.grant_type === 'authorization_code') {
          if (form.code !== 'jo-kod') return send(400, { error: 'invalid_grant', error_description: 'rossz kód' });
          return send(200, { access_token: 'act.elso', expires_in: 86400, open_id: 'oid1', refresh_token: 'rft.elso', refresh_expires_in: 15552000, scope: 'user.info.basic,video.upload', token_type: 'Bearer' });
        }
        if (form.grant_type === 'refresh_token') {
          if (failRefresh) return send(400, { error: 'invalid_grant', error_description: 'lejárt frissítő token' });
          refreshN++;
          return send(200, { access_token: `act.uj${refreshN}`, expires_in: 86400, open_id: 'oid1', refresh_token: `rft.uj${refreshN}`, refresh_expires_in: 15552000, scope: 'user.info.basic,video.upload' });
        }
      }
      if (u.pathname === '/v2/user/info/') return send(200, { data: { user: { open_id: 'oid1', display_name: 'napititkos' } }, error: { code: 'ok' } });
      if (u.pathname === '/v2/oauth/revoke/') return send(200, {});
      send(404, { error: 'ismeretlen' });
    });
  });
  await new Promise((ok) => ttSrv.listen(3198, '127.0.0.1', ok));
  await redis.del('tiktok:auth');
  const CRON = { authorization: 'Bearer helyi-cron-titok' };
  const loc = (r) => r.headers.get('location') || '';

  const vids = async () => (await fetch(BASE + '/api/admin/videos', { headers: adm })).json();
  let rr = await fetch(BASE + '/api/admin/videos');
  check('Videók admin állapot admin nélkül: 401', rr.status === 401);
  rr = await fetch(BASE + '/api/admin/videos', { headers: adm }); let j0 = await rr.json(); let j = j0.tiktok;
  check('Videók admin: a TikTok beállítva, még nincs összekapcsolva, az átirányítási cím a saját oldal', rr.status === 200 && j.configured && !j.connected && j.redirectUri === `${BASE}/api/tiktok/callback` && /^\d{4}-\d{2}-\d{2}$/.test(j0.week.from) && j0.week.caption.includes(BASE.replace(/^https?:\/\//, '')), JSON.stringify(j0));
  check('a Videók admin válaszában nincs token', !JSON.stringify(j0).includes('act.') && !JSON.stringify(j0).includes('rft.'));
  rr = await fetch(BASE + '/admin/videok'); check('/admin/videok oldal betölt (noindex)', rr.status === 200 && /noindex/.test(rr.headers.get('x-robots-tag') || ''));
  rr = await fetch(BASE + '/admin/tiktok', { redirect: 'manual' }); check('a régi /admin/tiktok cím a Videók oldalra visz', [307, 308].includes(rr.status) && /\/admin\/videok$/.test(rr.headers.get('location') || ''), String(rr.status));

  rr = await fetch(BASE + '/api/admin/tiktok/connect', { redirect: 'manual' });
  check('összekapcsolás indítása admin nélkül: 401', rr.status === 401);
  rr = await fetch(BASE + '/api/admin/tiktok/connect', { headers: adm, redirect: 'manual' });
  const au = new URL(loc(rr));
  const state = au.searchParams.get('state');
  check('összekapcsolás indítása: átirányítás a TikTok belépésre (kulcs, jogosultságok, visszatérési cím, állapotkód)', rr.status === 303 && au.origin + au.pathname === 'https://www.tiktok.com/v2/auth/authorize/' && au.searchParams.get('client_key') === 'tk-kulcs' && au.searchParams.get('scope') === 'user.info.basic,video.upload' && au.searchParams.get('redirect_uri') === `${BASE}/api/tiktok/callback` && state?.length >= 20, loc(rr));
  check('az átirányítás nem tartalmazza a titkot', !loc(rr).includes('tk-titok'));

  const cb = (q, headers = {}) => fetch(`${BASE}/api/tiktok/callback?${q}`, { headers, redirect: 'manual' });
  rr = await cb('code=jo-kod&state=hamis-allapot-kod-123456789'); check('visszatérés ismeretlen állapotkóddal: hiba', /\/admin\/videok\?hiba=allapot$/.test(loc(rr)));
  rr = await cb(`code=jo-kod&state=${state}`); check('visszatérés bejelentkezés nélkül: hiba (az állapotkód elhasználódik)', /hiba=jogosultsag$/.test(loc(rr)));
  rr = await cb(`code=jo-kod&state=${state}`, adm); check('az elhasznált állapotkód nem használható újra', /hiba=allapot$/.test(loc(rr)));
  rr = await fetch(BASE + '/api/admin/tiktok/connect', { headers: adm, redirect: 'manual' });
  let st2 = new URL(loc(rr)).searchParams.get('state');
  rr = await cb(`code=rossz-kod&state=${st2}`, adm); check('rossz kód: hiba=token, nincs mentett token', /hiba=token$/.test(loc(rr)) && !(await redis.get('tiktok:auth')));
  rr = await fetch(BASE + '/api/admin/tiktok/connect', { headers: adm, redirect: 'manual' });
  st2 = new URL(loc(rr)).searchParams.get('state');
  rr = await cb(`error=access_denied&state=${st2}`, adm); check('elutasított hozzáférés: hiba=elutasitva', /hiba=elutasitva$/.test(loc(rr)));
  rr = await fetch(BASE + '/api/admin/tiktok/connect', { headers: adm, redirect: 'manual' });
  st2 = new URL(loc(rr)).searchParams.get('state');
  rr = await cb(`code=jo-kod&state=${st2}`, adm);
  const saved = JSON.parse((await redis.get('tiktok:auth')) || '{}');
  check('sikeres összekapcsolás: ok=1, a tokenek a szerveren', /\/admin\/videok\?ok=1$/.test(loc(rr)) && saved.accessToken === 'act.elso' && saved.refreshToken === 'rft.elso' && saved.openId === 'oid1' && saved.displayName === 'napititkos', JSON.stringify(saved));
  const tokReq = ttLog.find((l) => l.form.grant_type === 'authorization_code' && l.form.code === 'jo-kod');
  check('a kódcsere a regisztrált visszatérési címmel történt', tokReq?.form.redirect_uri === `${BASE}/api/tiktok/callback`);
  j = (await vids()).tiktok;
  check('admin állapot: összekapcsolva, a fiók nevével', j.connected && j.displayName === 'napititkos' && j.refreshExpiresAt);

  const tok = () => fetch(BASE + '/api/social/reel/tiktok', { headers: CRON });
  rr = await fetch(BASE + '/api/social/reel/tiktok'); check('renderelő token hitelesítés nélkül: 401', rr.status === 401);
  rr = await tok(); j = await rr.json();
  check('renderelő token: a még érvényes token, frissítés nélkül, frissítő token nélkül', rr.status === 200 && j.accessToken === 'act.elso' && refreshN === 0 && !JSON.stringify(j).includes('rft.'));
  await redis.set('tiktok:auth', JSON.stringify({ ...saved, expiresAt: Date.now() + 60000 }));
  rr = await tok(); j = await rr.json();
  const after = JSON.parse(await redis.get('tiktok:auth'));
  check('lejáróban lévő token: megújítva, az új frissítő token elmentve', j.accessToken === 'act.uj1' && after.refreshToken === 'rft.uj1' && after.accessToken === 'act.uj1' && refreshN === 1);
  rr = await tok(); j = await rr.json(); check('az új token újrahasznosul (nincs fölösleges frissítés)', j.accessToken === 'act.uj1' && refreshN === 1);

  const reel = await (await fetch(`${BASE}/api/social/reel?dry=1`, { headers: CRON })).json();
  check('heti videó adatai: a TikTok be van kapcsolva, saját témával és szöveggel', reel.configured?.tt === true && ['light', 'dark'].includes(reel.themes.tt) && reel.captions.tt.includes(BASE.replace(/^https?:\/\//, '')) && reel.done.tt === null, JSON.stringify({ c: reel.configured, t: reel.themes }));
  rr = await fetch(`${BASE}/api/social/reel`, { method: 'POST', headers: { ...CRON, 'content-type': 'application/json' }, body: JSON.stringify({ from: reel.from, platform: 'tt', id: 'v_inbox_file~v2.7654321' }) });
  check('TikTok piszkozat jelzése (a publish_id-ban ~ és . is lehet)', rr.status === 200);
  j = await vids();
  check('admin: a heti videó feltöltve jelzés látszik (TikTok)', j.week.status.tt.id === 'v_inbox_file~v2.7654321' && !!j.week.status.tt.postedAt);
  await redis.del(`social:reeltt:${reel.from}`);

  failRefresh = true;
  await redis.set('tiktok:auth', JSON.stringify({ ...after, expiresAt: Date.now() - 1000 }));
  rr = await tok(); j = await rr.json();
  check('sikertelen frissítés: 502, a hiba az admin felületen látszik', rr.status === 502 && (await vids()).tiktok.lastError?.includes('lejárt'), JSON.stringify(j));
  failRefresh = false;

  rr = await post('/api/admin/videos', { action: 'disconnect', platform: 'tt' }); check('leválasztás admin nélkül: 401', rr.status === 401);
  rr = await post('/api/admin/videos', { action: 'valami', platform: 'tt' }, adm); check('ismeretlen művelet: 400', rr.status === 400);
  rr = await post('/api/admin/videos', { action: 'disconnect', platform: 'xx' }, adm); check('ismeretlen platform: 400', rr.status === 400);
  rr = await post('/api/admin/videos', { action: 'disconnect', platform: 'tt' }, adm); j = (await rr.json()).tiktok;
  check('leválasztás: a token törölve, a TikTokon visszavonva', rr.status === 200 && !j.connected && !(await redis.get('tiktok:auth')) && ttLog.some((l) => l.path === '/v2/oauth/revoke/'));
  rr = await tok(); check('leválasztás után a renderelő nem kap tokent: 409', rr.status === 409);

  ttSrv.close();
}

section('Korábbi rejtvények: betöltés közben is a hosszú vissza gomb (ne villanjon fel a régi)');
{
  const r = await fetch(BASE + '/archive');
  const h = await r.text();
  check('/archive első HTML-je: a hosszú „Vissza a mai rejtvényhez” gomb, a régi rövid „Mai rejtvény” nélkül', r.status === 200 && h.includes('Vissza a mai rejtvényhez') && /back-long/.test(h) && !/bp-label">Mai rejtvény</.test(h));
}

section('YouTube-összekapcsolás (hamis Google OAuth), linkek és a zene forrásmegjelölése');
{
  const http = await import('node:http');
  const ytLog = [];
  let ytRefresh = 0;
  const YT_SCOPE = 'https://www.googleapis.com/auth/youtube.upload';
  const ytSrv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      const u = new URL(req.url, 'http://x');
      const form = Object.fromEntries(new URLSearchParams(body));
      ytLog.push({ path: u.pathname, form });
      const send = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
      if (u.pathname === '/token') {
        if (form.client_id !== 'yt-kliens' || form.client_secret !== 'yt-titok') return send(401, { error: 'invalid_client' });
        if (form.grant_type === 'authorization_code') {
          if (form.code === 'yt-jo-kod') return send(200, { access_token: 'ya29.elso', expires_in: 3599, refresh_token: '1//rft-yt', scope: YT_SCOPE, token_type: 'Bearer' });
          if (form.code === 'yt-szuk-kod') return send(200, { access_token: 'ya29.x', expires_in: 3599, refresh_token: '1//x', scope: 'openid', token_type: 'Bearer' });
          return send(400, { error: 'invalid_grant' });
        }
        if (form.grant_type === 'refresh_token') { ytRefresh++; return send(200, { access_token: `ya29.uj${ytRefresh}`, expires_in: 3599, scope: YT_SCOPE, token_type: 'Bearer' }); }
      }
      if (u.pathname === '/revoke') return send(200, {});
      send(404, { error: 'ismeretlen' });
    });
  });
  await new Promise((ok) => ytSrv.listen(3197, '127.0.0.1', ok));
  await redis.del('youtube:auth');
  const CRON = { authorization: 'Bearer helyi-cron-titok' };
  const loc = (r) => r.headers.get('location') || '';
  const vids = async () => (await fetch(BASE + '/api/admin/videos', { headers: adm })).json();

  let j = await vids();
  check('Videók admin: a YouTube beállítva, nincs összekapcsolva, a visszatérési cím a saját oldal', j.youtube.configured && !j.youtube.connected && j.youtube.redirectUri === `${BASE}/api/youtube/callback`, JSON.stringify(j.youtube));
  let rr = await fetch(BASE + '/api/admin/youtube/connect', { redirect: 'manual' });
  check('YouTube összekapcsolás indítása admin nélkül: 401', rr.status === 401);
  rr = await fetch(BASE + '/api/admin/youtube/connect', { headers: adm, redirect: 'manual' });
  const gu = new URL(loc(rr));
  check('YouTube: átirányítás a Google belépésre (kliens, csak feltöltési jogosultság, offline hozzáférés, visszatérési cím)', rr.status === 303 && gu.origin + gu.pathname === 'https://accounts.google.com/o/oauth2/v2/auth' && gu.searchParams.get('client_id') === 'yt-kliens' && gu.searchParams.get('scope') === YT_SCOPE && gu.searchParams.get('access_type') === 'offline' && gu.searchParams.get('redirect_uri') === `${BASE}/api/youtube/callback` && !loc(rr).includes('yt-titok'), loc(rr));
  const ycb = (q, headers = {}) => fetch(`${BASE}/api/youtube/callback?${q}`, { headers, redirect: 'manual' });
  rr = await ycb(`code=yt-jo-kod&state=${gu.searchParams.get('state')}`);
  check('YouTube visszatérés bejelentkezés nélkül: hiba', /\/admin\/videok\?yt_hiba=jogosultsag$/.test(loc(rr)));
  const ystate = async () => new URL(loc(await fetch(BASE + '/api/admin/youtube/connect', { headers: adm, redirect: 'manual' }))).searchParams.get('state');
  rr = await ycb(`code=yt-szuk-kod&state=${await ystate()}`, adm);
  check('YouTube: feltöltési jogosultság nélkül nem kapcsol össze', /yt_hiba=jogosultsag-feltoltes$/.test(loc(rr)) && !(await redis.get('youtube:auth')));
  rr = await ycb(`code=yt-jo-kod&state=${await ystate()}`, adm);
  const ysaved = JSON.parse((await redis.get('youtube:auth')) || '{}');
  check('YouTube: sikeres összekapcsolás, a tokenek a szerveren', /\/admin\/videok\?yt_ok=1$/.test(loc(rr)) && ysaved.accessToken === 'ya29.elso' && ysaved.refreshToken === '1//rft-yt');
  j = await vids();
  check('Videók admin: YouTube összekapcsolva, token nélkül a válaszban', j.youtube.connected && !JSON.stringify(j).includes('ya29') && !JSON.stringify(j).includes('rft-yt'));
  const ytok = () => fetch(BASE + '/api/social/reel/youtube', { headers: CRON });
  rr = await fetch(BASE + '/api/social/reel/youtube'); check('YouTube feltöltő token hitelesítés nélkül: 401', rr.status === 401);
  rr = await ytok(); let t = await rr.json();
  check('YouTube feltöltő token: a még érvényes token, frissítés nélkül', rr.status === 200 && t.accessToken === 'ya29.elso' && ytRefresh === 0 && !JSON.stringify(t).includes('rft'));
  await redis.set('youtube:auth', JSON.stringify({ ...ysaved, expiresAt: Date.now() + 1000 }));
  rr = await ytok(); t = await rr.json();
  const yafter = JSON.parse(await redis.get('youtube:auth'));
  check('YouTube: lejáróban lévő token megújítva, a frissítő token megmarad', t.accessToken === 'ya29.uj1' && yafter.refreshToken === '1//rft-yt' && ytRefresh === 1);

  // heti videó: a YouTube is bekerül, link a jelzésben
  const reel = await (await fetch(`${BASE}/api/social/reel?dry=1`, { headers: CRON })).json();
  check('heti videó: YouTube be van kapcsolva, saját témával és címmel', reel.configured?.yt === true && ['light', 'dark'].includes(reel.themes.yt) && /#Shorts/.test(reel.captions.ytTitle) && reel.captions.ytTitle.length <= 100 && reel.done.yt === null, JSON.stringify(reel.themes));
  const markW = (body) => fetch(`${BASE}/api/social/reel`, { method: 'POST', headers: { ...CRON, 'content-type': 'application/json' }, body: JSON.stringify({ from: reel.from, ...body }) });
  rr = await markW({ platform: 'yt', id: 'abcDEF12345', url: 'https://www.youtube.com/shorts/abcDEF12345' }); check('heti YouTube jelzés linkkel: 200', rr.status === 200);
  rr = await markW({ platform: 'fb', id: '999', url: 'https://evil.example.com/x' }); check('idegen oldalra mutató link: 400', rr.status === 400);
  rr = await markW({ platform: 'ig', id: '17900', url: 'https://www.instagram.com/reel/AbC/' }); check('Instagram jelzés linkkel: 200', rr.status === 200);
  j = await vids();
  check('Videók admin: a heti videó linkjei (YouTube, Instagram)', j.week.status.yt.url === 'https://www.youtube.com/shorts/abcDEF12345' && j.week.status.ig.url === 'https://www.instagram.com/reel/AbC/' && !j.week.status.fb.id);
  await redis.del(`social:reelyt:${reel.from}`, `social:reelig:${reel.from}`);

  // a zene forrásmegjelölése: a jelzésben tárolva, a TikTok-szövegbe az admin felület teszi
  rr = await markW({ platform: 'tt', id: 'v_inbox~9', music: 'Chillpeach - In Dreamland : https://youtu.be/DSWYAclv2I8' }); check('TikTok jelzés a zene forrásmegjelölésével: 200', rr.status === 200);
  rr = await markW({ platform: 'fb', id: '9', music: 'x\u0000y' }); check('vezérlőkaraktert tartalmazó zene-szöveg: 400', rr.status === 400);
  j = await vids();
  check('Videók admin: a TikTok-szöveg végén a zene kötelező forrásmegjelölése', j.week.music === 'Chillpeach - In Dreamland : https://youtu.be/DSWYAclv2I8' && j.week.caption.endsWith('🎵 Chillpeach - In Dreamland : https://youtu.be/DSWYAclv2I8') && !('tutorial' in j));
  await redis.del(`social:reeltt:${reel.from}`);
  rr = await fetch(`${BASE}/api/social/tutorial`, { headers: CRON }); check('a tutorial-végpont megszűnt (a tutorialok kézzel mennek ki)', rr.status === 404);

  rr = await post('/api/admin/videos', { action: 'disconnect', platform: 'yt' }, adm); j = (await rr.json()).youtube;
  check('YouTube leválasztás: a token törölve és visszavonva', rr.status === 200 && !j.connected && !(await redis.get('youtube:auth')) && ytLog.some((l) => l.path === '/revoke'));
  rr = await ytok(); check('leválasztás után a feltöltő nem kap YouTube-tokent: 409', rr.status === 409);
  ytSrv.close();
}

section('Videó-feltöltő: a nyilvános tárhely (Vercel Blob) kulcsa csak a CRON_SECRET-tel');
{
  let rr = await fetch(`${BASE}/api/social/reel/blob`);
  check('Blob-kulcs hitelesítés nélkül: 401', rr.status === 401);
  rr = await fetch(`${BASE}/api/social/reel/blob`, { headers: { authorization: 'Bearer rossz' } });
  check('Blob-kulcs rossz titokkal: 401', rr.status === 401);
  rr = await fetch(`${BASE}/api/social/reel/blob`, { headers: { authorization: 'Bearer helyi-cron-titok' } });
  const j = await rr.json();
  check('Blob-kulcs a CRON_SECRET-tel: a levágott kulcs, gyorsítótár nélkül', rr.status === 200 && j.token === 'vercel_blob_rw_helyi-teszt' && /no-store/.test(rr.headers.get('cache-control') || ''), JSON.stringify(j));
}

section('Napi titkosírás videó (naponta; a tesztben 2 naponta): adatok a renderelőnek, megfejtés nélkül, kiment poszt jelzése');
{
  const CRON = { authorization: 'Bearer helyi-cron-titok' };
  const { addDays } = await import(pathToFileURL(`${REPO}/lib/reelData.js`).href);
  const dget = (q = '', headers = CRON) => fetch(`${BASE}/api/social/daily-reel${q}`, { headers });
  const dayIdx = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86400000);
  const START = process.env.DAILY_REEL_START || '2026-12-08';
  const dueExp = (d) => { const x = dayIdx(d) - dayIdx(START); return x >= 0 && x % 2 === 0; };
  check('napi videó ritmusa a tesztben: tegnap esedékes, ma nem (lásd run.mjs)', dueExp(addDays(budapestToday, -1)) && !dueExp(budapestToday));
  const savedH = await redis.get('rotation:history');
  const h = JSON.parse(savedH || '[]').filter((e) => e.shownDate !== budapestToday);
  await redis.set('rotation:history', JSON.stringify([...h, { id: 'napireel', shownDate: budapestToday, clue: 'Napi titok, szép (5)', answer: 'TITOK', difficulty: 4, hints: { definicio: { enabled: true, text: 'd', words: [0] } } }]));
  const savedL = await redis.get('puzzles:list');
  await redis.set('puzzles:list', JSON.stringify(JSON.parse(savedL || '[]').filter((e) => e.id !== 'napireel')));
  await redis.del(...['fb', 'ig', 'tt', 'yt'].map((p) => `social:dreel${p}:${budapestToday}`));

  let rr = await dget('', {}); check('napi videó adatai hitelesítés nélkül: 401', rr.status === 401);
  rr = await dget('', { authorization: 'Bearer rossz' }); check('napi videó adatai rossz titokkal: 401', rr.status === 401);
  rr = await dget(); let j = await rr.json();
  check('napi videó: a mai rejtvény, esedékesség a 2 napos ritmus szerint (2026.12.08-tól)', rr.status === 200 && j.kind === 'daily' && j.date === budapestToday && j.due === dueExp(budapestToday), JSON.stringify({ date: j.date, due: j.due }));
  check('napi videó: a nehézségskálához a rejtvény nehézsége (1-5) is megjön', j.puzzle && j.puzzle.difficulty === 4, JSON.stringify(j.puzzle));
  check('napi videó: a rejtvényben nincs megfejtés és tipp-jelölés, van sorszám és dátum (számozott hónappal)', j.puzzle && j.puzzle.enumeration === '(5)' && !('answer' in j.puzzle) && !JSON.stringify(j).includes('TITOK') && j.puzzle.tokens.every((t) => !t.m) && j.puzzle.dayNumber > 0 && /^\d{4}\. \d{2}\. \d{2}\.$/.test(j.puzzle.longDate), JSON.stringify(j.puzzle));
  const tags = j.captions.tt.match(/#[^\s#]+/g) || []; // a sorszám (#123) is hashtagnek számít
  check('napi videó feliratai: link csak hozzászólásban (FB, IG), TikTokon legfeljebb 5 hashtag', /\/titkosiras$/.test(j.captions.fbComment) && /\/titkosiras$/.test(j.captions.igComment) && !/https?:\/\//.test(j.captions.fb) && !/https?:\/\//.test(j.captions.ig) && tags.length <= 5, j.captions.tt);
  check('napi videó: alkalmi kinézet (pl. karácsony) a dátum szerint', j.xmas === seasonFor(budapestToday), String(j.xmas));
  rr = await dget(`?date=${addDays(budapestToday, 1)}`); check('napi videó: jövőbeli nap nem kérhető: 400', rr.status === 400);
  rr = await dget('?date=nem-datum'); check('napi videó: hibás dátum: 400', rr.status === 400);
  rr = await dget(`?date=${addDays(budapestToday, -1)}`); j = await rr.json();
  check('napi videó: korábbi nap kérhető, az esedékesség arra a napra szól', rr.status === 200 && j.date === addDays(budapestToday, -1) && j.due === dueExp(j.date));

  const dmark = (body, headers = CRON) => fetch(`${BASE}/api/social/daily-reel`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  rr = await dmark({ date: budapestToday, platform: 'fb', id: 'v1' }, {}); check('napi videó jelzése hitelesítés nélkül: 401', rr.status === 401);
  rr = await dmark({ date: budapestToday, platform: 'x', id: 'v1' }); check('napi videó jelzése ismeretlen platformmal: 400', rr.status === 400);
  rr = await dmark({ date: 'rossz', platform: 'fb', id: 'v1' }); check('napi videó jelzése hibás dátummal: 400', rr.status === 400);
  rr = await dmark({ date: budapestToday, platform: 'fb', id: '1234_5678', music: 'Chillpeach - Taiyaki' }); check('napi videó jelzése: 200', rr.status === 200);
  j = await (await dget()).json();
  check('a kiment napi Facebook videó jelölve, a többi még hátravan', j.done.fb === '1234_5678' && !j.done.ig && !j.done.tt && !j.done.yt);
  rr = await dmark({ action: 'claim', date: budapestToday, platform: 'fb' }); check('napi videó: a kiment platform nem foglalható le: 409', rr.status === 409);
  const dcl = await Promise.all([1, 2].map(() => dmark({ action: 'claim', date: budapestToday, platform: 'yt' })));
  check('napi videó: párhuzamosan csak egy futás foglalhatja le a YouTube-ot', dcl.map((r) => r.status).sort().join(',') === '200,409');
  rr = await dmark({ action: 'claim', date: 'rossz', platform: 'yt' }); check('napi videó zár hibás dátummal: 400', rr.status === 400);
  rr = await dmark({ action: 'release', date: budapestToday, platform: 'yt' }); check('napi videó zár feloldása: 200', rr.status === 200);

  const av = await (await fetch(BASE + '/api/admin/videos', { headers: adm })).json();
  if (budapestToday < START) check('Videók admin: a napi videó a kezdőnap előtt még nincs', av.daily === null, JSON.stringify(av.daily));
  if (av.daily) check('Videók admin: a napi videó várható indulása reggel 8 óra (magyar idő; 6 vagy 7 óra UTC)', /T0[67]:00:00\.000Z$/.test(av.daily.dueAt) && av.daily.dueAt.slice(0, 10) === av.daily.date, JSON.stringify({ date: av.daily.date, dueAt: av.daily.dueAt }));
  else check('Videók admin: a legutóbbi napi videó dátuma, TikTok-szövege és állapota', av.daily && dueExp(av.daily.date) && av.daily.date <= budapestToday && typeof av.daily.caption === 'string' && av.daily.status?.fb && Array.isArray(av.daily.late), JSON.stringify(av.daily));
  check('Videók admin: a heti videó várható indulása (hétfő 16:37 UTC) és a késés listája', /T16:37:00\.000Z$/.test(av.week.dueAt) && new Date(av.week.dueAt).getUTCDay() === 1 && Array.isArray(av.week.late), JSON.stringify({ dueAt: av.week.dueAt, late: av.week.late }));
  {
    const wk = av.week.from;
    const wkeys = ['fb', 'ig', 'tt', 'yt'].map((p) => `social:reel${p}:${wk}`);
    const saved = await Promise.all(wkeys.map((k) => redis.get(k)));
    await redis.del(...wkeys, `social:reelyt:${wk}:zar`);
    await redis.set(`social:reelyt:${wk}:zar`, JSON.stringify({ at: new Date().toISOString() }));
    let a2 = await (await fetch(BASE + '/api/admin/videos', { headers: adm })).json();
    check('Videók admin: a lefoglalt, kész-jelzés nélküli feltöltés bizonytalanként látszik, és nem „késik”', !!a2.week.status.yt.lockedAt && !a2.week.status.yt.id && !a2.week.late.includes('yt'));
    rr = await post('/api/admin/videos', { action: 'unlock', kind: 'week', platform: 'yt' }); check('újrapróbálás engedélyezése admin nélkül: 401', rr.status === 401);
    rr = await post('/api/admin/videos', { action: 'unlock', kind: 'valami', platform: 'yt' }, adm); check('újrapróbálás ismeretlen fajtával: 400', rr.status === 400);
    rr = await post('/api/admin/videos', { action: 'unlock', kind: 'week', platform: 'yt' }, adm);
    a2 = await (await fetch(BASE + '/api/admin/videos', { headers: adm })).json();
    check('újrapróbálás engedélyezése: a zár feloldva', rr.status === 200 && !a2.week.status.yt.lockedAt && !(await redis.get(`social:reelyt:${wk}:zar`)));
    await Promise.all(wkeys.map((k, i) => (saved[i] == null ? redis.del(k) : redis.set(k, saved[i]))));
  }

  // A videók indítója (Vercel Cron): esedékes napon, ha van hátra platform, a GitHub API-n indítja a munkafolyamatot
  {
    const http = await import('node:http');
    const ghLog = [];
    let ghStatus = 204;
    const ghSrv = http.createServer((req, res) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => { ghLog.push({ m: req.method, p: req.url, auth: req.headers.authorization, body: JSON.parse(b || '{}') }); res.writeHead(ghStatus); res.end(ghStatus === 204 ? '' : '{"message":"Bad credentials"}'); }); });
    await new Promise((ok) => ghSrv.listen(3196, '127.0.0.1', ok));
    const yday = addDays(budapestToday, -1);
    const hy = JSON.parse((await redis.get('rotation:history')) || '[]').filter((e) => e.shownDate !== yday);
    await redis.set('rotation:history', JSON.stringify([...hy, { id: 'napireel-tegnap', shownDate: yday, clue: 'Tegnapi titok (5)', answer: 'TEGNA', hints: {} }]));
    const ykeys = ['fb', 'ig', 'tt', 'yt'].flatMap((p) => [`social:dreel${p}:${yday}`, `social:dreel${p}:${yday}:zar`]);
    const savedY = await Promise.all(ykeys.map((k) => redis.get(k)));
    await redis.del(...ykeys, `reel:dispatch:daily:${yday}`, `reel:dispatch:daily:${budapestToday}`);
    const cr = (q, headers = CRON) => fetch(`${BASE}/api/cron/reels${q}`, { headers });
    rr = await cr('?kind=daily', {}); check('videó-indító hitelesítés nélkül: 401', rr.status === 401);
    rr = await cr('?kind=daily'); j = await rr.json();
    check('videó-indító: nem esedékes napon nem indít', rr.status === 200 && j.dispatched === false && j.reason === 'not-due' && ghLog.length === 0, JSON.stringify(j));
    rr = await cr(`?kind=daily&date=${yday}`); j = await rr.json();
    const g = ghLog[0];
    check('videó-indító: esedékes napon a GitHub API-n elindítja a napi munkafolyamatot (éles, auto, a nappal)', rr.status === 200 && j.dispatched === true && ghLog.length === 1 && g.m === 'POST' && g.p === '/repos/napititkos/napititkos/actions/workflows/daily-reel.yml/dispatches' && g.auth === 'Bearer gh-helyi-token' && g.body.ref === 'main' && g.body.inputs.auto === 'true' && g.body.inputs.dry_run === 'false' && g.body.inputs.date === yday, JSON.stringify({ j, g }));
    rr = await cr(`?kind=daily&date=${yday}`); j = await rr.json();
    check('videó-indító: az óra többi hívása már nem indít újra', j.dispatched === false && j.reason === 'recently-dispatched' && ghLog.length === 1, JSON.stringify(j));
    await redis.del(`reel:dispatch:daily:${yday}`);
    ghStatus = 401;
    rr = await cr(`?kind=daily&date=${yday}`); j = await rr.json();
    check('videó-indító: GitHub-hiba esetén 502, és a következő hívás újrapróbálhatja', rr.status === 502 && j.dispatched === false && j.reason === 'github-401' && !(await redis.get(`reel:dispatch:daily:${yday}`)), JSON.stringify(j));
    ghStatus = 204;
    await Promise.all(['fb', 'ig', 'tt', 'yt'].map((p) => redis.set(`social:dreel${p}:${yday}`, JSON.stringify({ postId: 'x', mediaId: 'x', publishId: 'x', videoId: 'x', id: 'x' }))));
    rr = await cr(`?kind=daily&date=${yday}`); j = await rr.json();
    check('videó-indító: ha minden kiment, nem indít', j.dispatched === false && j.reason === 'done' && ghLog.length === 2, JSON.stringify(j));
    rr = await cr('?kind=weekly'); j = await rr.json();
    check('videó-indító: a heti videónál is válaszol (indít, vagy megmondja, miért nem)', rr.status === 200 && j.kind === 'weekly' && (j.dispatched === true ? ghLog.at(-1).p.endsWith('/weekly-reel.yml/dispatches') && ghLog.at(-1).body.inputs.auto === 'true' : ['done', 'no-puzzles'].includes(j.reason)), JSON.stringify(j));
    await redis.del(...ykeys.filter((k, i) => savedY[i] == null), `reel:dispatch:daily:${yday}`, `reel:dispatch:weekly:${j.from}`);
    await Promise.all(ykeys.map((k, i) => (savedY[i] != null ? redis.set(k, savedY[i]) : null)));
    await new Promise((ok) => ghSrv.close(ok));
  }

  await redis.del(...['fb', 'ig', 'tt', 'yt'].flatMap((p) => [`social:dreel${p}:${budapestToday}`, `social:dreel${p}:${budapestToday}:zar`]));
  if (savedH == null) await redis.del('rotation:history'); else await redis.set('rotation:history', savedH);
  if (savedL == null) await redis.del('puzzles:list'); else await redis.set('puzzles:list', savedL);
}

section('Főoldal: a mai titkosírás szövege a csempén (megfejtés nélkül), a mai szókereső-rács és szólánc az ikonokban');
{
  const savedH = await redis.get('rotation:history');
  const h = JSON.parse(savedH || '[]').filter((e) => e.shownDate !== budapestToday);
  await redis.set('rotation:history', JSON.stringify([...h, { id: 'fooldal', shownDate: budapestToday, clue: 'Fordulatos mozi, erős (4)', answer: 'KOSZ', hints: {} }]));
  const savedL = await redis.get('puzzles:list');
  await redis.set('puzzles:list', JSON.stringify(JSON.parse(savedL || '[]').filter((e) => e.id !== 'fooldal')));
  await redis.hset('szolanc:sched', budapestToday, JSON.stringify({ start: 'bolt', end: 'font', level: 1, par: 2, paths: 1 }));
  const html = await (await fetch(BASE + '/')).text();
  const pv = (html.match(/class="game-tile-preview">([\s\S]*?)<\/span><\/span>/) || [])[1] || '';
  check('a titkosírás csempéjén a mai rejtvény szövege és betűszáma (a szövegben lévő betűszám nélkül)', /Fordulatos mozi, erős/.test(pv) && /\(4\)/.test(pv) && !/erős \(4\)\s*<!-- -->\s*<span[^>]*>\(4\)/.test(pv), pv.slice(0, 200));
  check('alatta „Mai kriptikus rejtvényünk”', html.includes('Mai kriptikus rejtvényünk'));
  check('a megfejtés nincs a főoldalon', !/KOSZ/.test(html));
  const sz = JSON.parse(await redis.get('szo:puzzle:' + budapestToday));
  const szoIcon = (html.match(/game-tile-szo[\s\S]*?<\/svg>/) || [''])[0];
  const letters = [...szoIcon.matchAll(/<text[^>]*>([^<]+)<\/text>/g)].map((m) => m[1]);
  check('a szókereső ikonja a mai rács 9 betűje', sz && letters.join('') === sz.grid.join('').toUpperCase(), letters.join('') + ' / ' + (sz?.grid || []).join(''));
  const lancIcon = (html.match(/game-tile-szolanc[\s\S]*?<\/svg>/) || [''])[0];
  const ll = [...lancIcon.matchAll(/<text[^>]*>([^<]+)<\/text>/g)].map((m) => m[1]).join('');
  check('a szólánc ikonja a mai kezdő- és célszó, a középső sor üres', ll === 'BOLTFONT' && (lancIcon.match(/<rect/g) || []).length === 12, ll);
  // a játékok alatti csempék ikonjai ugyanezt kapják (külön, rövid ideig gyorsítótárazható végpont)
  const ti = await fetch(BASE + '/api/today-icons');
  const tj = await ti.json();
  const cc = ti.headers.get('cache-control') || '';
  const sm = Number((cc.match(/s-maxage=(\d+)/) || [])[1]);
  check('a játékok alatti csempék: a mai rács és szólánc, legfeljebb 5 perc CDN-gyorsítótárral', ti.status === 200 && tj.date === budapestToday && JSON.stringify(tj.szoGrid) === JSON.stringify(sz.grid) && tj.lanc?.start === 'bolt' && tj.lanc?.end === 'font' && (cc === 'no-store' || (sm > 0 && sm <= 300)), JSON.stringify({ tj, cc }));
  await redis.hdel('szolanc:sched', budapestToday);
  if (savedH == null) await redis.del('rotation:history'); else await redis.set('rotation:history', savedH);
  if (savedL == null) await redis.del('puzzles:list'); else await redis.set('puzzles:list', savedL);
}

section('Alkalmi kinézetek (karácsony, szilveszter és születésnap, halloween, húsvét, Pride)');
{
  const html = await (await fetch(BASE + '/')).text();
  check('a fejléc szkriptje a festés előtt dönti el az alkalmat (egy dátumlekérdezés, minden alkalom benne)', /season-'\+s/.test(html) && /xmas\|party\|halloween\|easter\|pride/.test(html) && (html.split('</head>')[0].match(/Intl\.DateTimeFormat/g) || []).length === 1, '');
  check('a kos helyén egyetlen alkalmi elem (háttérképként, csak az aznapi töltődik le), nincs több kép', html.includes('site-logo-season') && !html.includes('logo-xmas-96'), '');
  for (const f of ['logo-xmas-192.webp', 'logo-halloween-384.webp', 'logo-easter-192.webp', 'logo-party-384.webp', 'logo-96.webp']) {
    const r = await fetch(BASE + '/' + f);
    check(`alkalmi és szokásos kos képe elérhető (WebP): ${f}`, r.status === 200 && (r.headers.get('content-type') || '').includes('webp'), `(${r.status})`);
  }
  const hist = JSON.parse((await redis.get('rotation:history')) || '[]');
  const d = hist.length ? hist[hist.length - 1].shownDate : '';
  if (d) {
    for (const s of ['halloween', 'easter', 'party', 'pride']) {
      const r = await fetch(BASE + `/api/social/card?d=${d}&f=fb&t=light&season=${s}`);
      const buf = Buffer.from(await r.arrayBuffer());
      check(`a poszt képe az alkalom szerint is elkészül: ${s}`, r.status === 200 && buf.slice(1, 4).toString() === 'PNG', `(${r.status})`);
    }
  }
}

section('Adatvédelem és feltételek: a YouTube API Szolgáltatások kötelező tájékoztatása');
{
  const pv = await (await fetch(BASE + '/privacy')).text();
  check('adatvédelem: YouTube API Szolgáltatások, YouTube ÁSZF, Google adatvédelem, visszavonás linkje', pv.includes('id="youtube"') && pv.includes('https://www.youtube.com/t/terms') && pv.includes('https://policies.google.com/privacy') && pv.includes('https://myaccount.google.com/connections') && pv.includes('YouTube API Services'));
  const tm = await (await fetch(BASE + '/terms')).text();
  check('feltételek: YouTube ÁSZF és hivatkozás az adatvédelemre', tm.includes('https://www.youtube.com/t/terms') && tm.includes('/privacy#youtube'));
}

console.log(`\nÖsszesen: ${pass} sikeres, ${fail} hibás`);
await redis.quit();
process.exit(fail ? 1 : 0);
