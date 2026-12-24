'use client';
import BackButton from '../../components/BackButton';
import AuthPrompt from '../../components/AuthPrompt';
import PrettySelect from '../../components/PrettySelect';
import CopyResultButton from '../../components/CopyResultButton';
import TodayButton from '../../components/TodayButton';
import SolvedMark from '../../components/SolvedMark';
import ResendVerification from '../../components/ResendVerification';
import { useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import { enumerationFor, stripEnum } from '../../lib/format';
import { loadProgress, saveProgress } from '../../lib/progress';
import { recordArchiveVisit } from '../../lib/gameProgress';
import PuzzlePlayer from '../../components/PuzzlePlayer';
import DailyReactions from '../../components/DailyReactions';
import MiniArchive from '../../components/MiniArchive';
import SzoArchive from '../../components/SzoArchive';
import SudokuArchive from '../../components/SudokuArchive';
import SzolancArchive from '../../components/SzolancArchive';
import RejtvenyTabs, { useMiniLive, useRejtvenyTab } from '../../components/RejtvenyTabs';
import ClueLine from '../../components/ClueLine';

const HU_MONTHS = [
  'Január', 'Február', 'Március', 'Április', 'Május', 'Június',
  'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December',
];

export default function ArchivePage() {
  const { status } = useSession();
  // A mini élesítése után: „Korábbi rejtvények”, Titkosírások / Minik választóval.
  const miniLive = useMiniLive();
  const [kind, setKind, tabReady] = useRejtvenyTab();
  // Sudoku: külön 6×6-os és 9×9-es archívum (a játékválasztó alatt választható; ?m=9 a 9×9-es).
  const [sudSize, setSudSize] = useState(6);
  // A Régész trófea: a Korábbi rejtvények oldal meglátogatása.
  useEffect(() => {
    recordArchiveVisit();
  }, []);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('m') === '9') setSudSize(9);
  }, []);
  const [items, setItems] = useState(null);
  // A fiók haladásának megérkezése után (másik eszközön megfejtettek) frissítjük a megfejtett jelzéseket.
  useEffect(() => {
    const onSynced = () => setArchiveSolved(loadProgress().archiveSolved || []);
    window.addEventListener('progress-synced', onSynced);
    return () => window.removeEventListener('progress-synced', onSynced);
  }, []);
  const [presets, setPresets] = useState(null);
  const [error, setError] = useState(null);
  const [unverified, setUnverified] = useState(false);
  const [history, setHistory] = useState({});
  const [archiveSolved, setArchiveSolved] = useState([]);
  const [openYears, setOpenYears] = useState({});
  const [openMonths, setOpenMonths] = useState({});
  const [playingId, setPlayingId] = useState(null);
  const [gaveUpIds, setGaveUpIds] = useState([]);

  // Vendégeknek előzetes: csak az összes korábbi titkosírás száma (konkrét rejtvény nélkül).
  const [teaser, setTeaser] = useState(null);
  useEffect(() => {
    if (status !== 'unauthenticated') return;
    fetch('/api/archive/summary')
      .then((r) => r.json())
      .then((d) => setTeaser(d || false))
      .catch(() => setTeaser(false));
  }, [status]);

  useEffect(() => {
    if (status !== 'authenticated') return;
    const prog = loadProgress();
    setHistory(prog.history || {});
    setArchiveSolved(prog.archiveSolved || []);
    fetch('/api/archive', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (data.error === 'unverified') setUnverified(true);
        else {
          setPresets(data.presets || null);
          setItems(data.archive || []);
        }
      })
      .catch(() => setError('Nem sikerült betölteni az archívumot.'));
  }, [status]);

  function isSolved(it) {
    return !!history[it.shownDate]?.correct || archiveSolved.includes(it.id);
  }

  function handleSolved(id, date) {
    const prog = loadProgress();
    if (!prog.archiveSolved) prog.archiveSolved = [];
    // Az aznap már megfejtett titkosírás újrajátszása nem számít új megfejtésnek.
    const solvedOnDay = !!prog.history?.[date]?.correct;
    if (!prog.archiveSolved.includes(id) && !solvedOnDay) {
      prog.archiveSolved.push(id);
      saveProgress(prog);
      // A megfejtésszám-trófeákba a korábbi titkosírások megfejtései is beleszámítanak.
      window.dispatchEvent(new Event('achievements-recheck'));
      // Utólagos megfejtés beszámítása az összesített megfejtőszámba (rejtvényenként egyszer).
      fetch('/api/archive/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date }),
      }).catch(() => {});
      setItems((prev) =>
        prev.map((x) => (x.shownDate === date && x.totalSolvers != null ? { ...x, totalSolvers: x.totalSolvers + 1 } : x))
      );
    }
    setArchiveSolved(prog.archiveSolved);
  }

  // Szűrők (a fejlécben, minden játékra): Állapot (összes / megfejtett / megfejtetlen) és Nehézség.
  const [filter, setFilter] = useState('all');
  const [levelF, setLevelF] = useState('all');
  // Keskeny kijelzőn a szűrők felirat nélkül, a választókban beszédesebb „Összes …” szöveggel.
  // (Nagyon keskeny kijelzőn, ahol az „Összes rejtvény” sem férne ki, a választó a szűrő nevét mutatja.)
  const [narrow, setNarrow] = useState(false);
  const [tiny, setTiny] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 560px)');
    const mq2 = window.matchMedia('(max-width: 480px)');
    mq2.addEventListener?.('change', () => setTiny(mq2.matches));
    setTiny(mq2.matches);
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  const grouped = useMemo(() => {
    if (!items) return {};
    const byYear = {};
    // A most nyitott (éppen játszott) rejtvény akkor is marad, ha közben kiesne a szűrőből
    // (pl. a "Megfejtetlen" nézetben megfejted).
    const list = items.filter(
      (it) =>
        (playingId && String(playingId).startsWith(it.id)) ||
        ((filter === 'all' ? true : filter === 'solved' ? isSolved(it) : !isSolved(it)) && (levelF === 'all' || String(it.difficulty || '') === levelF))
    );
    for (const it of list) {
      const [y, m] = (it.shownDate || '').split('-');
      if (!y || !m) continue;
      if (!byYear[y]) byYear[y] = {};
      if (!byYear[y][m]) byYear[y][m] = [];
      byYear[y][m].push(it);
    }
    return byYear;
  }, [items, filter, levelF, history, archiveSolved, playingId]); // eslint-disable-line react-hooks/exhaustive-deps

  function solvedCount(list) {
    return list.filter((it) => isSolved(it)).length;
  }
  function allYearItems(months) {
    return Object.values(months).flat();
  }

  const years = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

  if (status !== 'authenticated') {
    return (
      <div className="wrap">
        <h1 className="sr-only">Korábbi rejtvények</h1>
        {/* Ugyanaz a hosszú gomb, mint bejelentkezve: betöltés közben ne villanjon fel egy másik gomb. */}
        <BackButton pill className="kisokos-back back-long" label="Vissza a mai rejtvényhez" />
        <div className="card">
          {/* Amíg a bejelentkezés állapota vagy a darabszám nem ismert, csak "Betöltés…" látszik,
              hogy ne villanjon fel egy másik szöveg. */}
          {status === 'loading' || teaser === null ? (
            <p style={{ margin: 0, color: 'var(--ink-soft)' }}>Betöltés…</p>
          ) : (
            <AuthPrompt callbackUrl="/archive">
              {teaser && (teaser.all ?? teaser.total) > 0 && (
                /* Tízesre lefelé kerekítve (pl. „60+”), az összes játék korábbi rejtvényei együtt. */
                <p className="teaser-total">
                  <b>
                    {(teaser.all ?? teaser.total) >= 10 ? `${Math.floor((teaser.all ?? teaser.total) / 10) * 10}+` : teaser.all ?? teaser.total} rejtvény
                  </b>{' '}
                  <span className="teaser-wait">vár megfejtésre.</span>
                </p>
              )}
              <p className="auth-prompt-text">Jelentkezz be, vagy regisztrálj, hogy játszhass korábbi rejtvényeinkkel!</p>
            </AuthPrompt>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="wrap">
      <h1 className="sr-only">Korábbi rejtvények</h1>
      {/* A játékválasztó és a vissza (Játék) gomb egy sorban, mint a Kisokosban. */}
      {/* Felül egy hosszú gomb vissza a mai rejtvényhez, alatta egy sorban a szűrők (Játék, Állapot,
          Nehézség). Mobilon felirat nélkül: a választókban „Összes rejtvény”, „Összes nehézség”. */}
      <BackButton pill className="kisokos-back back-long" label="Vissza a mai rejtvényhez" />
      <div className="kisokos-tabrow sel-row filter-row">
        {miniLive && <RejtvenyTabs tab={kind} onChange={setKind} withSzo withSudoku withSzolanc asSelect labels={{ titkos: 'Titkosírás', szo: 'Szókereső', szolanc: 'Szólánc', mini: 'Heti Mini', sudoku: 'Sudoku' }} />}
        {tabReady && status === 'authenticated' && (
          <div className="ach-filter">
            <span aria-hidden="true">Állapot:</span>
            <PrettySelect value={filter} onChange={setFilter} label="Állapot" options={[['all', tiny ? 'Állapot' : narrow ? 'Összes rejtvény' : 'Összes'], ['solved', 'Megfejtett'], ['unsolved', 'Megfejtetlen']]} />
          </div>
        )}
        {tabReady && status === 'authenticated' && !(miniLive && kind === 'mini') && (
          <div className="ach-filter">
            <span aria-hidden="true">Nehézség:</span>
            <PrettySelect value={levelF} onChange={setLevelF} label="Nehézség" options={[['all', tiny ? 'Nehézség' : narrow ? 'Összes nehézség' : 'Összes'], ['1', '1/5'], ['2', '2/5'], ['3', '3/5'], ['4', '4/5'], ['5', '5/5']]} />
          </div>
        )}
      </div>
      {tabReady && miniLive && kind === 'sudoku' && (
        <div className="rejtveny-tabs sudoku-arch-size" role="tablist" aria-label="Sudoku mérete">
          {[6, 9].map((n) => (
            <button key={n} type="button" role="tab" aria-selected={sudSize === n} className={sudSize === n ? 'primary small' : 'ghost small'} onClick={() => setSudSize(n)}>
              {n}×{n}
            </button>
          ))}
        </div>
      )}
      {!tabReady ? null : miniLive && kind === 'szolanc' ? (
        <SzolancArchive status={filter} level={levelF} />
      ) : miniLive && kind === 'sudoku' ? (
        <SudokuArchive size={sudSize} status={filter} level={levelF} />
      ) : miniLive && kind === 'szo' ? (
        <SzoArchive status={filter} level={levelF} />
      ) : miniLive && kind === 'mini' ? (
        <MiniArchive status={filter} />
      ) : (
      <div className="card archive-card">
        {error && <p style={{ color: 'var(--bad)' }}>{error}</p>}
        {unverified && (
          <ResendVerification text="A korábbi Titkosírások megerősített e-mail-címmel érhetők el. Nézd meg a postaládádat, vagy kérj új visszaigazoló levelet:" />
        )}
        {items === null && !error && <p>Betöltés…</p>}
        {items && items.length === 0 && (
          <p style={{ color: 'var(--ink-soft)' }}>
            Még nincs egyetlen lezárt Titkosírás sem - nézz vissza holnap!
          </p>
        )}


        {items && items.length > 0 && years.length === 0 && (
          <p style={{ color: 'var(--ink-soft)', textAlign: 'center', margin: '8px 0 0' }}>
            {levelF !== 'all' ? 'Nincs a szűrésnek megfelelő korábbi Titkosírás.' : filter === 'solved' ? 'Még nincs megfejtett korábbi Titkosírásod.' : 'Minden korábbi Titkosírást megfejtettél - szép munka!'}
          </p>
        )}

        {years.map((year) => {
          const months = grouped[year];
          // Az év legutóbbi hónapja (alapból ez van nyitva).
          const firstMonthKey = `${year}-${Object.keys(months).sort((a, b) => b.localeCompare(a))[0]}`;
          const yearItems = allYearItems(months);
          // Az évek alapból le vannak nyitva (a felhasználó becsukhatja őket).
          const yearOpen = openYears[year] ?? true;
          return (
            <div className="puzzle-editor" key={year}>
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
                onClick={() => setOpenYears((prev) => ({ ...prev, [year]: !(prev[year] ?? true) }))}
              >
                <b>{yearOpen ? '▾' : '▸'} {year}</b>
                <span style={{ fontSize: 13, color: 'var(--ink-soft)' }}>
                  {solvedCount(yearItems)}/{yearItems.length} megfejtve
                </span>
              </div>

              {yearOpen && (
                <div style={{ marginTop: 12 }}>
                  {Object.keys(months)
                    .sort((a, b) => b.localeCompare(a))
                    .map((month) => {
                      const monthItems = months[month];
                      const key = `${year}-${month}`;
                      // Alapból a hónapok csukva vannak, a felhasználó nyithatja ki őket.
                      const monthOpen = monthOpenOf(openMonths, key, firstMonthKey);
                      return (
                        // Egy hónap = egy doboz (mappa), benne a napok önálló, kattintható kártyákként.
                        <div key={key} className="archive-month">
                          <button
                            type="button"
                            className="archive-month-head"
                            aria-expanded={monthOpen}
                            onClick={() => setOpenMonths((prev) => ({ ...prev, [key]: !monthOpenOf(prev, key, firstMonthKey) }))}
                          >
                            <b>
                              {monthOpen ? '▾' : '▸'} {HU_MONTHS[parseInt(month, 10) - 1]}
                            </b>
                            <span>
                              {solvedCount(monthItems)}/{monthItems.length} megfejtve
                            </span>
                          </button>

                          {monthOpen && (
                            <div className="archive-month-items">
                              {monthItems
                                .sort((a, b) => b.shownDate.localeCompare(a.shownDate))
                                .map((it, i) => {
                                  const solved = isSolved(it);
                                  const itemKey = `${it.id}@${it.shownDate}`;
                                  const isPlaying = playingId === itemKey;
                                  return (
                                    <div className={`card community-item archive-item${isPlaying ? ' open' : ''}`} key={itemKey} id={`a-${it.shownDate}`}>
                                      {isPlaying ? (
                                        <button type="button" className="community-close with-mark" aria-expanded={true} onClick={() => setPlayingId(null)}>
                                          {/* Balra a Bezárás, jobbra a megfejtve-doboz (pipával vagy üresen). */}
                                          <span>▴ Bezárás</span>
                                          <SolvedMark done={solved} />
                                        </button>
                                      ) : (
                                        /* A rejtvényre kattintva a saját oldala nyílik meg (a listán kívül). */
                                        <a className="community-head archive-head-compact" href={`/archive/titkosiras/${it.shownDate}`}>
                                          {/* Kicsinyítve csak a kérdés látszik; jobbra a megfejtve-doboz (pipával, vagy üresen). */}
                                          <ClueLine text={`${stripEnum(it.clue)} ${enumerationFor(it.answer)}`} className="community-clue" lines={8} />
                                          <SolvedMark done={solved} />
                                        </a>
                                      )}
                                      {isPlaying && (
                                        <div className="community-detail">
                                          {/* Lenyitva: dátum és a megfejtők száma egy sorban (a dátum csak itt szerepel). */}
                                          <div className="community-meta archive-meta archive-meta-open">
                                            <span className="community-rating-row">
                                              <span>
                                                {formatDay(it.shownDate)}
                                                {it.totalSolvers != null && ` - ${it.totalSolvers} megfejtő`}
                                              </span>
                                            </span>
                                          </div>
                                          <PuzzlePlayer
                                            puzzle={it}
                                            initiallySolved={solved}
                                            onSolved={() => handleSolved(it.id, it.shownDate)}
                                            onGaveUp={() => setGaveUpIds((prev) => [...prev, it.id])}
                                          />
                                          {/* Megfejtés után: megosztás és a mai titkosírás. */}
                                          {solved ? (
                                            <div className="result-actions game-result-actions">
                                              <CopyResultButton round text={`🔐 Titkosírás\n${formatDay(it.shownDate)}\nMegfejtettem egy korábbi Titkosírást!\nhttps://napititkos.hu/archive/titkosiras/${it.shownDate}`} />
                                              <TodayButton href="/titkosiras" label="Mai Titkosírás" />
                                            </div>
                                          ) : (
                                            <div className="result-actions game-result-actions">
                                              {/* a rejtvény saját linkje: beillesztve előnézeti kép készül a rejtvény szövegével */}
                                              <CopyResultButton round label="Rejtvény másolása" done="Rejtvény vágólapra másolva!" text={`🔐 Titkosírás (${formatDay(it.shownDate)})\n${stripEnum(it.clue)} ${enumerationFor(it.answer)}\nhttps://napititkos.hu/archive/titkosiras/${it.shownDate}`} />
                                            </div>
                                          )}
                                          {/* Kinagyítva látszanak a reakciók; reagálni megfejtés után lehet. */}
                                          <DailyReactions date={it.shownDate} interactive={solved} initial={presets && it.reactions ? { presets, ...it.reactions } : null}
                                            onChange={(r) => setItems((prev) => prev.map((x) => (x.shownDate === it.shownDate ? { ...x, reactions: r } : x)))}
                                          />
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
}

// Egy hónap nyitva van-e: amit a felhasználó állított; alapból mind csukva (csak az év nyitott).
function monthOpenOf(openMonths, key) {
  return openMonths[key] ?? false;
}

// "2026-10-12" -> "2026. október 12."
function formatDay(iso) {
  try {
    return new Date(`${iso}T12:00:00Z`).toLocaleDateString('hu-HU', { year: 'numeric', month: '2-digit', day: '2-digit' });
  } catch {
    return iso;
  }
}

