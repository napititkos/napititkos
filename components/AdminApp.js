'use client';
import { useSession } from 'next-auth/react';
import { useEffect, useState } from 'react';
import { enumerationFor, splitAnswerWords } from '../lib/format';
import { HL_TYPES, clueTokens } from '../lib/clue';
import AdminMini from './AdminMini';
import AdminSzo from './AdminSzo';
import AdminSzolanc from './AdminSzolanc';
import AdminVideos from './AdminVideos';
import PrettySelect from './PrettySelect';

const HINT_TYPES = [
  { key: 'definicio', label: 'Definíció' },
  { key: 'indikator', label: 'Mutató' },
  { key: 'fodder', label: 'Készlet' },
  { key: 'alternativ', label: 'Alternatív rejtvény' },
];

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
// Nagy kezdőbetű, megengedően: csak akkor, amikor az üres mezőbe az első betű bekerül. Utána a
// kezdőbetű szabadon átírható (kisbetűre is), és a kurzor sem ugrik el (a gépelés közbeni
// átalakítás a mező végére dobta a kurzort, ha az elejét javította valaki).
function capitalizeFirst(next, prev = '') {
  if (!next || String(prev || '').trim()) return next;
  const i = next.search(/\S/);
  return i < 0 ? next : next.slice(0, i) + next.charAt(i).toUpperCase() + next.slice(i + 1);
}

function emptyEntry(by = null) {
  return {
    id: generateId(),
    clue: '',
    answer: '',
    answerWords: [''],
    parHints: 3,
    // a beküldő neve alapból a bejelentkezett admin neve (átírható vagy törölhető); e-mail nem kerül
    // mellé, mert az a közösségi beküldésekhez tartozik
    submittedBy: by?.name || '',
    submittedByEmail: '',
    scheduledDate: '',
    hints: {
      definicio: { enabled: false, text: '' },
      indikator: { enabled: false, text: '' },
      fodder: { enabled: false, text: '' },
      alternativ: { enabled: false, text: '' },
      betu: { enabled: true },
    },
  };
}

function migrateOldFormat(rawList) {
  const result = [];
  for (const item of rawList) {
    if (Array.isArray(item.clues)) {
      // Régi, "5 rejtvény egy csomagban" formátum - szétbontjuk önálló bejegyzésekre.
      for (const c of item.clues) {
        if (!c.clue && !c.answer) continue;
        result.push({
          id: generateId(),
          clue: c.clue || '',
          answer: c.answer || '',
          answerWords: splitAnswerWords(c.answer || ''),
          parHints: item.parHints ?? 3,
          hints: c.hints || {
            definicio: { enabled: false, text: '' },
            indikator: { enabled: false, text: '' },
            fodder: { enabled: false, text: '' },
            alternativ: { enabled: false, text: '' },
            betu: { enabled: true },
          },
        });
      }
    } else {
      const withId = item.id ? item : { ...item, id: generateId() };
      result.push(
        withId.answerWords ? withId : { ...withId, answerWords: splitAnswerWords(withId.answer || '') }
      );
    }
  }
  return result;
}

function indexedEntries(entries) {
  return entries.map((entry, index) => ({ entry, index }));
}
function isArchived(entry, shownDateById, currentActiveId) {
  return !!shownDateById[entry.id] && entry.id !== currentActiveId;
}
function sortIndexed(list, mode, direction, justAddedId) {
  let sorted = list;
  if (mode === 'time') {
    // Az id base36 időbélyeggel kezdődik, ezért lexikografikusan is időrendet ad.
    sorted = [...list].sort((a, b) => (a.entry.id > b.entry.id ? 1 : -1));
  } else if (mode === 'clue') {
    sorted = [...list].sort((a, b) =>
      (a.entry.clue || '').localeCompare(b.entry.clue || '', 'hu')
    );
  }
  if ((mode === 'time' || mode === 'clue') && direction === 'desc') {
    sorted = [...sorted].reverse();
  }
  if (mode === 'manual' && justAddedId) {
    const idx = sorted.findIndex((item) => item.entry.id === justAddedId);
    if (idx > 0) {
      const copy = [...sorted];
      const [item] = copy.splice(idx, 1);
      sorted = [item, ...copy];
    }
  }
  return sorted;
}
function budapestToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function shortHuDate(dateStr) {
  if (!dateStr) return '';
  const [, m, d] = dateStr.split('-').map(Number);
  return `${String(m).padStart(2, '0')}.${String(d).padStart(2, '0')}.`;
}
// Várható sorrend, ahogy a napi váltás választani fog: ma a futó titkosírás, utána
// minden napra az arra a napra ütemezett, ha van, különben a sor következő eleme.
// Visszaadja az elemeket a várható dátummal együtt.
function projectedOrder(entries, shownDateById, currentActiveId) {
  const fresh = indexedEntries(entries).filter(({ entry }) => !isArchived(entry, shownDateById, currentActiveId));
  const today = budapestToday();
  const out = [];
  const current = fresh.find(({ entry }) => entry.id === currentActiveId);
  if (current) out.push({ ...current, date: today, isCurrent: true });
  const rest = fresh.filter(({ entry }) => entry.id !== currentActiveId);
  const scheduled = rest.filter(({ entry }) => entry.scheduledDate);
  const queue = rest.filter(({ entry }) => !entry.scheduledDate);
  const tomorrow = addDays(today, 1);
  // Lejárt (már elmúlt dátumra ütemezett, de meg nem jelent) elemek elöl, jelölve.
  for (const it of scheduled.filter(({ entry }) => entry.scheduledDate < tomorrow).sort((a, b) => a.entry.scheduledDate.localeCompare(b.entry.scheduledDate))) {
    out.push({ ...it, date: it.entry.scheduledDate, overdue: true });
  }
  const byDate = new Map();
  for (const it of scheduled.filter(({ entry }) => entry.scheduledDate >= tomorrow)) {
    if (!byDate.has(it.entry.scheduledDate)) byDate.set(it.entry.scheduledDate, []);
    byDate.get(it.entry.scheduledDate).push(it);
  }
  let d = tomorrow;
  let qi = 0;
  let guard = 0;
  while ((qi < queue.length || byDate.size) && guard++ < 5000) {
    if (byDate.has(d)) {
      for (const it of byDate.get(d)) out.push({ ...it, date: d });
      byDate.delete(d);
    } else if (qi < queue.length) {
      out.push({ ...queue[qi++], date: d });
    } else {
      // Már csak későbbi ütemezettek maradtak: ugrás a következő ütemezett napra.
      d = [...byDate.keys()].sort()[0];
      continue;
    }
    d = addDays(d, 1);
  }
  return out;
}
function freshEntries(entries, mode, direction, justAddedId, shownDateById, currentActiveId) {
  if (mode === 'manual') {
    const proj = projectedOrder(entries, shownDateById, currentActiveId);
    if (justAddedId) {
      const i = proj.findIndex((x) => x.entry.id === justAddedId);
      if (i > 0) proj.unshift(...proj.splice(i, 1));
    }
    return proj;
  }
  const list = indexedEntries(entries).filter(
    ({ entry }) => !isArchived(entry, shownDateById, currentActiveId)
  );
  return sortIndexed(list, mode, direction, justAddedId);
}
function archivedList(entries, shownDateById, currentActiveId) {
  const list = indexedEntries(entries).filter(({ entry }) =>
    isArchived(entry, shownDateById, currentActiveId)
  );
  // Legfrissebb (legutóbb futott) elöl.
  list.sort((a, b) => {
    const da = shownDateById[a.entry.id] || '';
    const db = shownDateById[b.entry.id] || '';
    return db.localeCompare(da);
  });
  return list;
}

// Az admin felület részei külön oldalakon (app/admin/...): a főoldalról csempékkel érhetők el.
// A bejelentkezés, az adatok betöltése és mentése mindegyiken ugyanaz (ez a komponens).
export const ADMIN_SECTIONS = {
  home: { path: '/admin', title: 'Admin felület' },
  puzzles: { path: '/admin/titkositasok', title: 'Időzített Titkosírások', icon: '🗓️', desc: 'A sorban várók, az ütemezés és új Titkosírás felvitele' },
  users: { path: '/admin/felhasznalok', title: 'Felhasználók', icon: '👥', desc: 'Fiókok, jogok, tiltások' },
  notifications: { path: '/admin/ertesitesek', title: 'Értesítések', icon: '🔔', desc: 'A harang ikon alatti értesítések' },
  archive: { path: '/admin/archivum', title: 'Archivált Titkosírások', icon: '📦', desc: 'A már megjelent Titkosírások és az archívum tisztítása' },
  szo: { path: '/admin/szokereso', title: 'Napi Szókereső', icon: '🔤', desc: 'A mai rács, a szólista, hozzáadás és tiltás' },
  szolanc: { path: '/admin/szolanc', title: 'Napi Szólánc', icon: '🔗', desc: 'Kézi válogatás: javaslatok a következő napra, beemelés, a következő 3 hét' },
  mini: { path: '/admin/mini', title: 'Mini keresztrejtvény', icon: '🧩', desc: 'Generálás, kérdések, szóbank és a heti várólista' },
  videok: { path: '/admin/videok', title: 'Videók', icon: '🎬', desc: 'TikTok, YouTube, heti és tutorial videók' },
};

export default function AdminApp({ section = 'home' }) {
  const [authed, setAuthed] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState(null);
  const [entries, setEntries] = useState([]);
  const [users, setUsers] = useState([]);
  // Felhasználók rendezése: regisztráció dátuma (legújabb / legrégebbi), név vagy e-mail szerint.
  const [userSort, setUserSort] = useState('reg-desc');
  const sortedUsers = [...users].sort((a, b) => {
    const t = (u) => (u.registeredAt ? Date.parse(u.registeredAt) : 0);
    const str = (x) => String(x || '').toLocaleLowerCase('hu');
    if (userSort === 'reg-desc') return t(b) - t(a);
    if (userSort === 'reg-asc') return t(a) - t(b);
    if (userSort === 'name') return str(a.name).localeCompare(str(b.name), 'hu');
    return str(a.email).localeCompare(str(b.email), 'hu');
  });
  const [usersExpanded, setUsersExpanded] = useState(section === 'users');
  const [notifications, setNotifications] = useState([]);
  const [notifText, setNotifText] = useState('');
  const [notifSending, setNotifSending] = useState(false);
  const [saveStatus, setSaveStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [sortMode, setSortMode] = useState('manual');
  const [sortDirection, setSortDirection] = useState('asc');
  const [justAddedId, setJustAddedId] = useState(null);
  const [revealedAnswers, setRevealedAnswers] = useState({});
  const [shownDateById, setShownDateById] = useState({});
  const [currentActiveId, setCurrentActiveId] = useState(null);
  const [showArchived, setShowArchived] = useState(section === 'archive');
  // A mini keresztrejtvény várólistájának hossza (a főoldali csempéhez).
  const [miniQueue, setMiniQueue] = useState(0);
  // A szókereső nyitott játékosjelzései (a csempe sarkában felkiáltójel, ha van).
  const [szoReports, setSzoReports] = useState(0);
  useEffect(() => {
    if (section !== 'home' || !authed) return;
    fetch('/api/admin/mini', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setMiniQueue(d.queue.length))
      .catch(() => {});
    fetch('/api/admin/szo?summary=1', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setSzoReports(Number(d.reports) || 0))
      .catch(() => {});
  }, [section, authed]);
  // Mentetlen módosítás a titkosírásokon: oldalváltás vagy bezárás előtt figyelmeztetünk.
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) return;
    const warn = (ev) => {
      ev.preventDefault();
      ev.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function tryLoad() {
    try {
      const res = await fetch('/api/admin/puzzles');
      if (res.status === 401) {
        setAuthed(false);
        return { ok: false, msg: null };
      }
      if (!res.ok) {
        const bodyText = await res.text().catch(() => '');
        return {
          ok: false,
          msg: `A szerver hibát adott vissza (${res.status}). Részletek: ${bodyText.slice(0, 200) || 'nincs részlet.'}`,
        };
      }
      const data = await res.json();
      const migrated = migrateOldFormat(data.puzzles || []);
      setEntries(migrated);
      setAuthed(true);
      loadHistory();
      loadUsers();
      loadNotifications();
      return { ok: true };
    } catch (err) {
      return { ok: false, msg: `Hálózati vagy feldolgozási hiba: ${err.message}` };
    }
  }

  async function loadUsers() {
    const res = await fetch('/api/admin/users');
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users || []);
    }
  }

  async function loadNotifications() {
    const res = await fetch('/api/admin/notifications');
    if (res.ok) setNotifications((await res.json()).notifications || []);
  }

  async function sendNotification() {
    if (!notifText.trim()) return;
    if (!confirm('Kiküldöd ezt az értesítést minden látogatónak?')) return;
    setNotifSending(true);
    const res = await fetch('/api/admin/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: notifText }),
    });
    setNotifSending(false);
    if (res.ok) {
      setNotifications((await res.json()).notifications || []);
      setNotifText('');
    } else {
      alert('Nem sikerült elküldeni az értesítést.');
    }
  }

  async function deleteNotification(id) {
    if (!confirm('Biztosan törlöd ezt az értesítést?')) return;
    const res = await fetch(`/api/admin/notifications?id=${id}`, { method: 'DELETE' });
    if (res.ok) setNotifications((await res.json()).notifications || []);
    else alert('Nem sikerült törölni.');
  }

  async function changeUserRole(id, role, name) {
    if (role === 'admin') {
      const sure = confirm(`Biztosan admin-jogot adsz ennek a felhasználónak: ${name}?`);
      if (!sure) return;
    }
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, role }),
    });
    if (res.ok) {
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role } : u)));
    } else if (res.status === 409) {
      const data = await res.json().catch(() => ({}));
      alert(
        data.error === 'banned'
          ? data.message
          : 'A saját admin jogodat nem veheted el. Ha le szeretnél mondani róla, kérj meg egy másik admint.'
      );
    } else {
      alert('Nem sikerült módosítani a jogosultságot.');
    }
  }

  // Fióktiltás / feloldás, mindkét irányban megerősítéssel.
  async function changeUserBan(id, banned, name) {
    const sure = confirm(
      banned
        ? `Biztosan letiltod ezt a fiókot: ${name}?\n\nA felhasználó azonnal kijelentkezik, és nem tud újra belépni (sem Google-lal, sem belépő linkkel, sem jelszóval), amíg fel nem oldod a tiltást.`
        : `Feloldod a tiltást ennél a fióknál: ${name}?`
    );
    if (!sure) return;
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, banned }),
    });
    if (res.ok) {
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, banned } : u)));
    } else {
      const data = await res.json().catch(() => ({}));
      alert(data.message || 'Nem sikerült módosítani a tiltást.');
    }
  }

  async function loadHistory() {
    const res = await fetch('/api/admin/history');
    if (res.ok) {
      const data = await res.json();
      const map = {};
      (data.history || []).forEach((h) => {
        map[h.id] = h.shownDate;
      });
      setShownDateById(map);
      setCurrentActiveId(data.currentId || null);
    }
  }

  // Belépés lépései: 1) bejelentkezett fiók, 2) admin jog a fiókon, 3) admin jelszó
  // (ez indítja a 8 órás admin munkamenetet, a fiókhoz kötve).
  const { data: session } = useSession();
  const [access, setAccess] = useState('loading'); // loading | login | forbidden | password | ok
  async function checkAccess() {
    try {
      const d = await (await fetch('/api/admin/login', { cache: 'no-store' })).json();
      if (!d.loggedIn) return setAccess('login');
      if (!d.admin) return setAccess('forbidden');
      if (!d.session) return setAccess('password');
      const result = await tryLoad();
      if (result?.ok === false) {
        if (result.msg) setLoginError(result.msg);
        return setAccess('password');
      }
      setAccess('ok');
    } catch {
      setAccess('login');
    }
  }
  useEffect(() => {
    checkAccess();
  }, []);

  async function login(e) {
    e.preventDefault();
    setLoginError(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        setPassword('');
        const result = await tryLoad();
        if (!result.ok) {
          setLoginError(
            result.msg ||
              'A jelszó helyes volt, de a bejelentkezés mégsem maradt meg. Próbáld újra, vagy ellenőrizd, hogy a böngésződ nem blokkolja-e a sütiket.'
          );
        } else {
          setAccess('ok');
        }
      } else if (res.status === 403) {
        // Közben kijelentkezett, vagy elvették az admin jogát.
        await checkAccess();
      } else if (res.status === 429) {
        setLoginError('Túl sok sikertelen próbálkozás. Próbáld újra 15 perc múlva.');
      } else {
        setLoginError('Hibás admin jelszó.');
      }
    } catch (err) {
      setLoginError(`Váratlan hiba történt: ${err.message}`);
    }
  }

  function updateEntry(ei, updater) {
    setDirty(true);
    setEntries((prev) => {
      const next = [...prev];
      next[ei] = updater(next[ei]);
      return next;
    });
  }

  function addEntry() {
    setDirty(true);
    const fresh = emptyEntry(session?.user ? { name: session.user.name || String(session.user.email || '').split('@')[0] } : null);
    setEntries((prev) => [...prev, fresh]);
    setExpandedId(fresh.id);
    setJustAddedId(fresh.id);
  }
  function removeEntry(ei) {
    if (!confirm('Biztosan törlöd ezt a Titkosírást? A törlés azonnal mentésre kerül.')) return;
    // A törlés azonnal mentődik (korábban csak az "Összes mentése" gombbal, így mentés nélkül
    // újratöltve a törölt titkosírás visszajött, és a darabszám is visszaállt).
    const next = entries.filter((_, i) => i !== ei);
    setEntries(next);
    saveList(next);
  }
  // A sorban (nem archivált) lévő titkosírások indexei a lista sorrendjében; a napi
  // váltás ebben a sorrendben választ.
  function queueIndexes(list) {
    return list
      .map((e, i) => (isArchived(e, shownDateById, currentActiveId) || e.id === currentActiveId || e.scheduledDate ? -1 : i))
      .filter((i) => i >= 0);
  }

  // Beírt sorszámra mozgatás: a titkosírás a sor k-adik helyére kerül.
  function moveToQueuePosition(ei, k) {
    setEntries((prev) => {
      const q = queueIndexes(prev);
      const cur = q.indexOf(ei);
      if (cur === -1) return prev;
      const target = Math.min(Math.max(1, Math.round(k)), q.length) - 1;
      if (target === cur) return prev;
      const next = [...prev];
      const [item] = next.splice(ei, 1);
      const q2 = queueIndexes(next);
      const insertAt = target >= q2.length ? q2[q2.length - 1] + 1 : q2[target];
      next.splice(insertAt, 0, item);
      return next;
    });
    setJustAddedId(null);
  }

  function moveEntry(ei, dir) {
    setEntries((prev) => {
      const next = [...prev];
      const target = ei + dir;
      if (target < 0 || target >= next.length) return next;
      [next[ei], next[target]] = [next[target], next[ei]];
      return next;
    });
  }

  async function saveAll() {
    return saveList(entries);
  }
  // A megadott lista mentése (a saveAll és az azonnal mentődő törlés közös része).
  async function saveList(list) {
    setLoading(true);
    setSaveStatus(null);
    const normalized = list.map((en) => ({
      ...en,
      answer: (en.answerWords || splitAnswerWords(en.answer)).join(' ').trim(),
      parHints: en.parHints === '' || en.parHints == null ? 0 : en.parHints,
    }));
    const res = await fetch('/api/admin/puzzles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ puzzles: normalized }),
    });
    setLoading(false);
    setSaveStatus(res.ok ? 'Mentve!' : 'Nem sikerült menteni.');
    if (res.ok) setDirty(false);
    return res.ok;
  }

  async function logout() {
    await fetch('/api/admin/login', { method: 'DELETE' });
    setAuthed(false);
    setAccess('password');
  }

  function renderEntryRow(e, ei, meta = {}) {
          const isOpen = expandedId === e.id;
          const answerShown = !!revealedAnswers[e.id];
          return (
            <div className="puzzle-editor" key={e.id}>
              <div className="row-head" onClick={() => setExpandedId(isOpen ? null : e.id)}>
                <div className="row-main">
                  <span>{isOpen ? '▾' : '▸'}</span>
                  {meta.isCurrent ? (
                    <span className="pos-badge" title="Ma ez fut">ma</span>
                  ) : e.scheduledDate && !isArchived(e, shownDateById, currentActiveId) ? (
                    <span className={`pos-badge${meta.overdue ? ' overdue' : ''}`} title={`Beütemezve: ${e.scheduledDate}${meta.overdue ? ' (a dátum elmúlt, nem jelent meg)' : ''}`}>
                      📅
                    </span>
                  ) : !isArchived(e, shownDateById, currentActiveId) && sortMode === 'manual' ? (
                    <input
                      key={`pos-${e.id}-${queueIndexes(entries).indexOf(ei)}`}
                      type="number"
                      min={1}
                      max={queueIndexes(entries).length}
                      defaultValue={queueIndexes(entries).indexOf(ei) + 1}
                      className="queue-pos"
                      title="Hányadik legyen a sorban? Írd be, majd Enter"
                      aria-label="Sorszám a sorban"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        ev.currentTarget.select();
                      }}
                      onFocus={(ev) => ev.currentTarget.select()}
                      onKeyDown={(ev) => {
                        ev.stopPropagation();
                        if (ev.key === 'Enter') {
                          ev.preventDefault();
                          moveToQueuePosition(ei, Number(ev.currentTarget.value));
                        }
                      }}
                      onBlur={(ev) => {
                        const v = Number(ev.currentTarget.value);
                        if (v && v !== queueIndexes(entries).indexOf(ei) + 1) moveToQueuePosition(ei, v);
                      }}
                    />
                  ) : (
                    <b>#{ei + 1}.</b>
                  )}
                  <span className="row-clue">{e.clue || '(üres)'}</span>
                </div>
                <div className="row-side" onClick={(ev) => ev.stopPropagation()}>
                  {meta.date && (
                    <span className={`row-date${e.scheduledDate ? ' sched' : ''}${meta.overdue ? ' overdue' : ''}`} title={e.scheduledDate ? 'Beütemezve' : 'Várható megjelenés'}>
                      {meta.isCurrent ? 'ma' : `${e.scheduledDate ? '' : '~'}${shortHuDate(meta.date)}`}
                    </span>
                  )}
                  {e.answer ? (
                    answerShown ? (
                      <span
                        className="row-answer"
                        onClick={() => setRevealedAnswers((prev) => ({ ...prev, [e.id]: false }))}
                        title="Elrejtés"
                      >
                        {e.answer}
                      </span>
                    ) : (
                      <button className="ghost small row-answer-btn" onClick={() => setRevealedAnswers((prev) => ({ ...prev, [e.id]: true }))}>
                        Megoldás
                      </button>
                    )
                  ) : (
                    <span className="row-answer muted">(nincs válasz)</span>
                  )}
                  {queueIndexes(entries).indexOf(ei) >= 0 && sortMode === 'manual' && (
                    <>
                      <button className="ghost small" aria-label="Feljebb" onClick={() => moveToQueuePosition(ei, queueIndexes(entries).indexOf(ei))}>↑</button>
                      <button className="ghost small" aria-label="Lejjebb" onClick={() => moveToQueuePosition(ei, queueIndexes(entries).indexOf(ei) + 2)}>↓</button>
                    </>
                  )}
                  {sortMode !== 'manual' && (
                    <>
                      <button className="ghost small" onClick={() => moveEntry(ei, -1)}>↑</button>
                      <button className="ghost small" onClick={() => moveEntry(ei, 1)}>↓</button>
                    </>
                  )}
                  <button className="ghost small" onClick={() => removeEntry(ei)}>Törlés</button>
                </div>
              </div>

              {isOpen && (
                <div style={{ marginTop: 14 }}>
                  <label className="field-label">A Titkosírás szövege</label>
                  <textarea
                    value={e.clue}
                    onChange={(ev) => updateEntry(ei, (en) => ({ ...en, clue: capitalizeFirst(ev.target.value, en.clue) }))}
                    placeholder="A rejtvény szövege (a karakterszámot ne írd bele, azt automatikusan hozzáadjuk)…"
                  />

                  <label className="field-label">Válasz (szavanként)</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    {(e.answerWords || ['']).map((word, wi) => (
                      <input
                        key={wi}
                        type="text"
                        style={{ width: 130 }}
                        value={word}
                        onChange={(ev) => {
                          const words = [...(e.answerWords || [''])];
                          words[wi] = ev.target.value.toUpperCase();
                          updateEntry(ei, (en) => ({ ...en, answerWords: words }));
                        }}
                        placeholder={`${wi + 1}. szó`}
                      />
                    ))}
                    <button
                      type="button"
                      className="ghost small"
                      onClick={() => {
                        const words = [...(e.answerWords || ['']), ''];
                        updateEntry(ei, (en) => ({ ...en, answerWords: words }));
                      }}
                    >
                      + Szó hozzáadása
                    </button>
                    {(e.answerWords || ['']).length > 1 && (
                      <button
                        type="button"
                        className="ghost small"
                        onClick={() => {
                          const words = (e.answerWords || ['']).slice(0, -1);
                          updateEntry(ei, (en) => ({ ...en, answerWords: words }));
                        }}
                      >
                        − Utolsó szó törlése
                      </button>
                    )}
                  </div>
                  <p style={{ fontSize: 13, color: 'var(--ink-soft)', margin: '8px 0 0' }}>
                    Előnézet:{' '}
                    <i>
                      {e.clue || '(még nincs szöveg)'} {enumerationFor((e.answerWords || ['']).join(' '))}
                    </i>
                  </p>

                  {/* A régi "parHints" mező egyelőre kikerült (a meglévő érték változatlanul tárolódik).
                      A nehézség 1-5: a főoldalon, a megosztott eredményben és a közösségi
                      posztokban jelenik meg; üresen hagyva sehol. */}
                  <label className="field-label" htmlFor={`difficulty-${ei}`}>
                    Nehézség (opcionális, 1 = könnyű, 5 = nagyon nehéz)
                  </label>
                  <select
                    id={`difficulty-${ei}`}
                    value={e.difficulty || ''}
                    onChange={(ev) => updateEntry(ei, (en) => ({ ...en, difficulty: ev.target.value ? Number(ev.target.value) : 0 }))}
                  >
                    <option value="">Nincs megadva</option>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>


                  <label className="field-label">Beküldő neve (opcionális - megjelenik a játékosoknak)</label>
                  <input
                    type="text"
                    style={{ textTransform: 'none' }}
                    value={e.submittedBy || ''}
                    onChange={(ev) => updateEntry(ei, (en) => ({ ...en, submittedBy: ev.target.value }))}
                    placeholder="pl. saját, vagy egy beküldő beceneve"
                  />

                  <label className="field-label">
                    Ütemezve (opcionális - ha kitöltöd, pontosan azon a napon fog megjelenni; üresen hagyva automatikusan, a sorban következve kerül sorra)
                  </label>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input
                      type="date"
                      style={{ width: 170, textTransform: 'none' }}
                      value={e.scheduledDate || ''}
                      onChange={(ev) => updateEntry(ei, (en) => ({ ...en, scheduledDate: ev.target.value }))}
                    />
                    {e.scheduledDate && (
                      <button
                        className="ghost small"
                        onClick={() => updateEntry(ei, (en) => ({ ...en, scheduledDate: '' }))}
                      >
                        Ütemezés törlése
                      </button>
                    )}
                  </div>

                  {HINT_TYPES.map((h) => (
                    <div key={h.key} style={{ marginTop: 10 }}>
                      <div className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={e.hints[h.key]?.enabled || false}
                          onChange={(ev) =>
                            updateEntry(ei, (en) => ({
                              ...en,
                              hints: {
                                ...en.hints,
                                [h.key]: { ...en.hints[h.key], enabled: ev.target.checked },
                              },
                            }))
                          }
                          id={`hint-${e.id}-${h.key}`}
                        />
                        <label htmlFor={`hint-${e.id}-${h.key}`}>{h.label} tipp elérhető</label>
                      </div>
                      {e.hints[h.key]?.enabled && (
                        <textarea
                          value={e.hints[h.key]?.text || ''}
                          onChange={(ev) =>
                            updateEntry(ei, (en) => ({
                              ...en,
                              hints: {
                                ...en.hints,
                                [h.key]: { ...en.hints[h.key], text: capitalizeFirst(ev.target.value, en.hints[h.key]?.text) },
                              },
                            }))
                          }
                          placeholder={`Írd be a(z) ${h.label.toLowerCase()} tippet…`}
                        />
                      )}
                      {e.hints[h.key]?.enabled && HL_TYPES.includes(h.key) && (
                        <div className={`hl-type-${h.key}`} style={{ marginTop: 6 }}>
                          <div style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>
                            <span className="hl-dot" />
                            Kattints a rejtvény azon szavaira, amelyeket ez a tipp kiemel a játékosnak:
                          </div>
                          <div className="word-chips">
                            {clueTokens(e.clue)
                              .filter((tok) => tok.w >= 0)
                              .map((tok) => {
                                const on = (e.hints[h.key]?.words || []).includes(tok.w);
                                return (
                                  <button
                                    type="button"
                                    key={tok.w}
                                    className={`word-chip${on ? ' on' : ''}`}
                                    aria-pressed={on}
                                    onClick={() =>
                                      updateEntry(ei, (en) => {
                                        const cur = en.hints[h.key]?.words || [];
                                        const words = on ? cur.filter((x) => x !== tok.w) : [...cur, tok.w].sort((a, b) => a - b);
                                        return { ...en, hints: { ...en.hints, [h.key]: { ...en.hints[h.key], words } } };
                                      })
                                    }
                                  >
                                    {tok.t}
                                  </button>
                                );
                              })}
                            {!e.clue && <span style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>Előbb írd be a rejtvény szövegét.</span>}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}

                  <div className="checkbox-row" style={{ opacity: 0.75, marginTop: 10 }}>
                    <input type="checkbox" checked disabled />
                    <label>Helyes betű tipp elérhető (automatikus, mindig jelen van)</label>
                  </div>

                  {/* "Nézz utána!": nem számít tippnek, a tipp-ablakban kérés nélkül látszik. */}
                  <div className="lookup-editor" style={{ marginTop: 14 }}>
                    <label className="field-label" htmlFor={`lookup-text-${ei}`} style={{ marginTop: 0 }}>
                      Nézz utána! (opcionális, nem számít tippnek - a tipp-ablakban mindig látszik)
                    </label>
                    <textarea
                      id={`lookup-text-${ei}`}
                      value={e.lookup?.text || ''}
                      placeholder="Pl. egy rövid ismeretterjesztő mondat, ami segít elindulni…"
                      onChange={(ev) =>
                        updateEntry(ei, (en) => ({ ...en, lookup: { ...(en.lookup || {}), text: capitalizeFirst(ev.target.value, en.lookup?.text) } }))
                      }
                    />
                    <input
                      type="text"
                      aria-label="Nézz utána! hivatkozás"
                      value={e.lookup?.url || ''}
                      placeholder="https://… (ismeretterjesztő link, opcionális)"
                      onChange={(ev) => updateEntry(ei, (en) => ({ ...en, lookup: { ...(en.lookup || {}), url: ev.target.value.trim() } }))}
                      style={{ marginTop: 6 }}
                    />
                    {e.lookup?.url && !/^https?:\/\//i.test(e.lookup.url) && (
                      <div className="feedback hint" style={{ marginLeft: 0, marginTop: 6 }}>
                        A link csak http:// vagy https:// kezdetű lehet, különben mentéskor kimarad.
                      </div>
                    )}
                  </div>

                  <div style={{ marginTop: 16 }}>
                    <button className="primary small" onClick={saveAll} disabled={loading}>
                      {loading ? 'Mentés…' : 'Mentés'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
  }

  if (access !== 'ok' || !authed) {
    return (
      <div className="wrap" data-admin="">
        <h1 className="page-title">{(ADMIN_SECTIONS[section] || ADMIN_SECTIONS.home).title}</h1>
        <div className="card">
          {access === 'loading' && <p style={{ margin: 0 }}>Jogosultság ellenőrzése…</p>}
          {access === 'login' && (
            <>
              <p style={{ marginTop: 0 }}>Az admin felülethez jelentkezz be egy admin jogú fiókkal.</p>
              <a href={`/login?callbackUrl=${encodeURIComponent((ADMIN_SECTIONS[section] || ADMIN_SECTIONS.home).path)}`}>
                <button className="primary">Bejelentkezés</button>
              </a>
            </>
          )}
          {access === 'forbidden' && (
            <p style={{ margin: 0 }}>
              Ehhez a fiókhoz nincs admin jog. Ha szerinted kellene lennie, kérd meg egy admint, hogy adja meg a
              jogot a Felhasználók listában.
            </p>
          )}
          {access === 'password' && (
            <form onSubmit={login}>
              <p style={{ marginTop: 0, fontSize: 14, color: 'var(--ink-soft)' }}>
                Admin jogú fiókkal vagy bejelentkezve. A folytatáshoz add meg az admin jelszót is.
              </p>
              <label className="field-label">Admin jelszó</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ textTransform: 'none' }}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="ghost"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Jelszó elrejtése' : 'Jelszó megjelenítése'}
                  title={showPassword ? 'Jelszó elrejtése' : 'Jelszó megjelenítése'}
                >
                  {showPassword ? '🙈' : '👁️'}
                </button>
              </div>
              <div style={{ marginTop: 14 }}>
                <button className="primary" type="submit">Belépés</button>
              </div>
            </form>
          )}
          {access === 'ok' && !authed && <p style={{ margin: 0 }}>Betöltés…</p>}
          {loginError && <div className="feedback hint" style={{ marginLeft: 0, marginTop: 12 }}>{loginError}</div>}
        </div>
      </div>
    );
  }

  return (
    <div className="wrap" data-admin="">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <h1 className="page-title">{(ADMIN_SECTIONS[section] || ADMIN_SECTIONS.home).title}</h1>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {section !== 'home' && (
            <a
              className="ghost small admin-back"
              href="/admin"
              onClick={(ev) => {
                if (dirty && !confirm('Mentetlen módosításaid vannak. Biztosan elhagyod az oldalt?')) ev.preventDefault();
              }}
            >
              ← Admin
            </a>
          )}
          <button className="ghost small" onClick={logout}>Kijelentkezés</button>
        </div>
      </div>

      {section === 'home' && (
        <div className="admin-tiles">
          {['puzzles', 'users', 'notifications', 'archive', 'mini', 'szo', 'szolanc', 'videok'].map((k) => {
            const sec = ADMIN_SECTIONS[k];
            const count =
              k === 'puzzles'
                ? freshEntries(entries, sortMode, sortDirection, justAddedId, shownDateById, currentActiveId).filter(({ entry }) => entry.id !== currentActiveId).length
                : k === 'users'
                  ? users.length
                  : k === 'notifications'
                    ? notifications.length
                    : k === 'archive'
                      ? archivedList(entries, shownDateById, currentActiveId).length
                      : k === 'mini'
                        ? miniQueue
                        : null;
            return (
              <a key={k} className="card admin-tile" href={sec.path}>
                {k === 'szo' && szoReports > 0 && (
                  <span className="admin-tile-alert" role="img" aria-label={`${szoReports} új játékosjelzés`} title={`${szoReports} új játékosjelzés`}>
                    !
                  </span>
                )}
                <span className="admin-tile-icon" aria-hidden="true">{sec.icon}</span>
                <b>{sec.title}</b>
                {count != null && <span className="admin-tile-count">{count} db</span>}
                <span className="admin-tile-desc">{sec.desc}</span>
              </a>
            );
          })}
        </div>
      )}

      {section === 'mini' && <AdminMini />}
      {section === 'szo' && <AdminSzo />}
      {section === 'szolanc' && <AdminSzolanc />}
      {section === 'videok' && <AdminVideos />}

      {section === 'puzzles' && (
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <b>
            {/* A sorban várók száma: a ma futó titkosírás nincs benne (azt külön jelezzük). */}
            {freshEntries(entries, sortMode, sortDirection, justAddedId, shownDateById, currentActiveId).filter(({ entry }) => entry.id !== currentActiveId).length} db
            Titkosírás a sorban
            {entries.some((en) => en.id === currentActiveId) && (
              <span style={{ fontWeight: 400, fontSize: 13, color: 'var(--ink-soft)' }}> (+ 1 ma fut)</span>
            )}
          </b>
          {archivedList(entries, shownDateById, currentActiveId).length > 0 && (
            <span style={{ fontSize: 13, color: 'var(--ink-soft)', marginLeft: 6 }}>
              (+ {archivedList(entries, shownDateById, currentActiveId).length} archivált)
            </span>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="ghost small" onClick={addEntry}>+ Új Titkosírás</button>
            <button className="primary small" onClick={saveAll} disabled={loading}>
              {loading ? 'Mentés…' : 'Összes mentése'}
            </button>
          </div>
        </div>
        <p style={{ fontSize: 13.5, color: 'var(--ink-soft)', marginTop: 0 }}>
          Minden nap éjfélkor (magyar idő szerint) egy új, még nem mutatott Titkosírás jelenik meg a
          listából. Ha mindegyik sorra került már, a sorozat elölről kezdődik.
        </p>
        {saveStatus && (
          <div className="feedback good" style={{ marginLeft: 0, marginTop: 14, display: 'inline-block' }}>
            {saveStatus}
          </div>
        )}

        {entries.length > 0 && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, color: 'var(--ink-soft)' }}>Rendezés:</span>
            <button
              className={sortMode === 'manual' ? 'primary small' : 'ghost small'}
              onClick={() => {
                setSortMode('manual');
              }}
            >
              Egyéni sorrend
            </button>
            <button
              className={sortMode === 'time' ? 'primary small' : 'ghost small'}
              onClick={() => {
                setJustAddedId(null);
                if (sortMode === 'time') setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
                else {
                  setSortMode('time');
                  setSortDirection('asc');
                }
              }}
            >
              Idő szerint {sortMode === 'time' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
            </button>
            <button
              className={sortMode === 'clue' ? 'primary small' : 'ghost small'}
              onClick={() => {
                setJustAddedId(null);
                if (sortMode === 'clue') setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
                else {
                  setSortMode('clue');
                  setSortDirection('asc');
                }
              }}
            >
              Rejtvény (ABC) {sortMode === 'clue' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
            </button>
          </div>
        )}

        {freshEntries(entries, sortMode, sortDirection, justAddedId, shownDateById, currentActiveId).map(
          ({ entry: e, index: ei, date, isCurrent, overdue }) => renderEntryRow(e, ei, { date, isCurrent, overdue })
        )}

        <button className="primary" onClick={saveAll} disabled={loading}>
          {loading ? 'Mentés…' : 'Összes mentése'}
        </button>
      </div>
      )}

      {section === 'archive' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            <b>{archivedList(entries, shownDateById, currentActiveId).length} db archivált Titkosírás</b>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                className="ghost small"
                onClick={async () => {
                  if (!confirm('Eltávolítja az üres és a duplikált bejegyzéseket az archívumból. Folytatod?')) return;
                  const res = await fetch('/api/admin/clean-history', { method: 'POST' });
                  const data = await res.json();
                  if (res.ok) {
                    alert(`Kész! ${data.removedEmpty} üres és ${data.removedDuplicate} duplikált bejegyzés eltávolítva.`);
                  } else {
                    alert('Nem sikerült a tisztítás.');
                  }
                }}
              >
                🧹 Archívum tisztítása
              </button>
              <button className="primary small" onClick={saveAll} disabled={loading}>
                {loading ? 'Mentés…' : 'Összes mentése'}
              </button>
            </div>
          </div>
          <p style={{ fontSize: 13.5, color: 'var(--ink-soft)', marginTop: 0 }}>
            A már megjelent Titkosírások. Szerkeszthetők ugyanúgy, mint a sorban várók; a módosítás az
            „Összes mentése” gombbal mentődik. Az archívum tisztítása az üres és a duplikált bejegyzéseket
            távolítja el.
          </p>
          {saveStatus && (
            <div className="feedback good" style={{ marginLeft: 0, marginTop: 14, display: 'inline-block' }}>
              {saveStatus}
            </div>
          )}
        {archivedList(entries, shownDateById, currentActiveId).length === 0 && (
          <p style={{ color: 'var(--ink-soft)', fontSize: 14 }}>Még nincs archivált Titkosírás.</p>
        )}
        {archivedList(entries, shownDateById, currentActiveId).length > 0 && (
          <div className="puzzle-editor" style={{ borderStyle: 'solid' }}>
            <div
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
              onClick={() => setShowArchived((v) => !v)}
            >
              <b>
                {showArchived ? '▾' : '▸'} 📦 Archivált ({archivedList(entries, shownDateById, currentActiveId).length})
              </b>
            </div>
            {showArchived && (
              <div style={{ marginTop: 14 }}>
                {archivedList(entries, shownDateById, currentActiveId).map(({ entry: e, index: ei }) =>
                  renderEntryRow(e, ei)
                )}
              </div>
            )}
          </div>
        )}

        </div>
      )}

      {section === 'notifications' && (
      <div className="card">
        <b>Értesítések ({notifications.length})</b>
        <p style={{ fontSize: 13, color: 'var(--ink-soft)', margin: '4px 0 8px' }}>
          Amíg van legalább egy értesítés, a főoldalon a Ranglista mellett megjelenik egy harang ikon.
          Új értesítésnél a látogatóknak egy pont jelzi, hogy még nem olvasták.
        </p>
        <textarea
          value={notifText}
          maxLength={1000}
          onChange={(e) => setNotifText(e.target.value)}
          placeholder="Értesítés szövege…"
          style={{ width: '100%' }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
          <span style={{ fontSize: 12, color: 'var(--ink-soft)' }}>{notifText.length}/1000</span>
          <button className="primary small" disabled={notifSending || !notifText.trim()} onClick={sendNotification}>
            {notifSending ? 'Küldés…' : 'Értesítés kiküldése'}
          </button>
        </div>
        {notifications.map((n) => (
          <div className="sub-item" key={n.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>{new Date(n.ts).toLocaleString('hu-HU')}</div>
              <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{n.text}</div>
            </div>
            <button className="ghost small" onClick={() => deleteNotification(n.id)}>
              Törlés
            </button>
          </div>
        ))}
      </div>

      )}

      {section === 'users' && (
      <div className="card">
        <div
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
          onClick={() => setUsersExpanded((v) => !v)}
        >
          <b>{usersExpanded ? '▾' : '▸'} Felhasználók ({users.length})</b>
        </div>
        {usersExpanded && (
          <>
            {users.length === 0 && (
              <p style={{ color: 'var(--ink-soft)', fontSize: 14 }}>Még nincs regisztrált felhasználó.</p>
            )}
            {users.length > 1 && (
              <div className="ach-filter admin-user-sort" style={{ margin: '8px 0 6px' }}>
                <span aria-hidden="true">Rendezés:</span>
                <PrettySelect
                  value={userSort}
                  onChange={setUserSort}
                  label="Felhasználók rendezése"
                  options={[['reg-desc', 'Regisztráció (legújabb elöl)'], ['reg-asc', 'Regisztráció (legrégebbi elöl)'], ['name', 'Felhasználónév (A-Z)'], ['email', 'E-mail (A-Z)']]}
                />
              </div>
            )}
            {sortedUsers.map((u) => (
              <div className="sub-item" key={u.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div>
                  <div>
                    <b>{u.name || u.email}</b>{' '}
                    {u.role === 'admin' && (
                      <span className="progress-badge" style={{ marginLeft: 6 }}>admin</span>
                    )}
                    {u.banned && (
                      <span className="banned-badge" style={{ marginLeft: 6 }}>letiltva</span>
                    )}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>
                    {u.email} · {u.emailVerified ? 'megerősítve' : 'nincs megerősítve'}
                    {u.registeredAt && (
                      <>
                        {' · regisztrált: '}
                        {u.registeredApprox ? 'kb. ' : ''}
                        {new Date(u.registeredAt).toLocaleDateString('hu-HU', { year: 'numeric', month: '2-digit', day: '2-digit' })}
                      </>
                    )}
                  </div>
                </div>
                <div className="user-actions">
                  {!u.banned && (
                    <button
                      className="ghost small ua-role"
                      onClick={() => changeUserRole(u.id, u.role === 'admin' ? 'user' : 'admin', u.name || u.email)}
                    >
                      {u.role === 'admin' ? 'Admin-jog visszavonása' : 'Admin-jog adása'}
                    </button>
                  )}
                  {u.role !== 'admin' && (
                    <button
                      className={`ghost small ua-ban${u.banned ? '' : ' danger'}`}
                      onClick={() => changeUserBan(u.id, !u.banned, u.name || u.email)}
                    >
                      {u.banned ? 'Tiltás feloldása' : 'Fiók tiltása'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </>
        )}
      </div>
      )}
    </div>
  );
}
