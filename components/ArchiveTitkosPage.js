'use client';
import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import AuthPrompt from './AuthPrompt';
import PuzzlePlayer from './PuzzlePlayer';
import DailyReactions from './DailyReactions';
import CopyResultButton from './CopyResultButton';
import ResendVerification from './ResendVerification';
import Icon from './Icon';
import { loadProgress, saveProgress } from '../lib/progress';
import { recordArchiveVisit } from '../lib/gameProgress';

// Egy korábbi Titkosírás külön oldala (/archive/titkosiras/<nap>), a Korábbi rejtvények listáján
// (évek, hónapok, szűrők) kívül: felül a vissza gomb a Korábbi Titkosírásokhoz, alatta a rejtvény
// úgy, mint a napi: „Titkosírás #12”, nehézség, dátum, beküldő, a szöveg és a betűdobozok.
// Alul a Rejtvény másolása (a rejtvény saját linkjével), megfejtés után mellette a „Többi
// korábbi rejtvény” (vissza a listához). Vendégként a rejtvény szövege és a bejelentkezés.
// focus: a szerverről { date, clue, enumeration, dayNumber, difficulty, submittedBy }.
export default function ArchiveTitkosPage({ focus }) {
  const { status } = useSession();
  const [item, setItem] = useState(null);
  const [presets, setPresets] = useState(null);
  const [state, setState] = useState('loading'); // loading | ready | unverified | missing | error
  const [solved, setSolved] = useState(false);

  useEffect(() => {
    recordArchiveVisit();
  }, []);
  useEffect(() => {
    if (status !== 'authenticated') return;
    fetch('/api/archive', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.error === 'unverified') return setState('unverified');
        const it = (d.archive || []).find((x) => x.shownDate === focus.date);
        if (!it) return setState('missing');
        const prog = loadProgress();
        setSolved(!!prog.history?.[it.shownDate]?.correct || (prog.archiveSolved || []).includes(it.id));
        setPresets(d.presets || null);
        setItem(it);
        setState('ready');
      })
      .catch(() => setState('error'));
  }, [status, focus.date]);

  function handleSolved() {
    if (!item) return;
    setSolved(true);
    const prog = loadProgress();
    if (!prog.archiveSolved) prog.archiveSolved = [];
    // Az aznap már megfejtett Titkosírás újrajátszása nem számít új megfejtésnek.
    const solvedOnDay = !!prog.history?.[item.shownDate]?.correct;
    if (!prog.archiveSolved.includes(item.id) && !solvedOnDay) {
      prog.archiveSolved.push(item.id);
      saveProgress(prog);
      window.dispatchEvent(new Event('achievements-recheck'));
      fetch('/api/archive/solve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date: item.shownDate }) }).catch(() => {});
      setItem((x) => (x && x.totalSolvers != null ? { ...x, totalSolvers: x.totalSolvers + 1 } : x));
    }
  }

  const link = `https://napititkos.hu/archive/titkosiras/${focus.date}`;
  const dateLabel = formatDay(focus.date);
  const level = Number(item?.difficulty ?? focus.difficulty) || 0;
  const author = String(item?.submittedBy ?? focus.submittedBy ?? '').trim();
  const copyText = `🔐 Titkosírás #${focus.dayNumber} (${dateLabel})\n${focus.clue} ${focus.enumeration}\n${link}`;

  return (
    <div className="wrap">
      <h1 className="sr-only">
        Titkosírás #{focus.dayNumber} ({dateLabel}): {focus.clue} {focus.enumeration}
      </h1>
      <a href="/archive" className="pill quick-pill back-pill kisokos-back back-long" aria-label="Vissza a Korábbi Titkosírásokhoz">
        <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" className="quick-ico">
          <path d="M13 8H3M7.5 3.5 3 8l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="bp-label">Vissza a Korábbi Titkosírásokhoz</span>
      </a>

      <div className={`card puzzle-card archive-single${solved ? ' is-answered' : ''}`}>
        {/* Fejléc, mint a napinál: cím és sorszám, alatta a nehézség; jobbra a dátum, alatta a beküldő. */}
        <div className="topbar">
          <div className="topbar-main">
            <div className="puzzle-title">Titkosírás #{focus.dayNumber}</div>
            <div className="topbar-sub">
              <span className="topbar-pills">{level >= 1 && <span className="timer difficulty-pill">Nehézség: {level}/5</span>}</span>
              {author && <span className="submitted-by">Beküldte: {author}</span>}
            </div>
          </div>
          <div className="topbar-date">{dateLabel}</div>
        </div>

        {state === 'ready' && item ? (
          <>
            <PuzzlePlayer puzzle={item} initiallySolved={solved} onSolved={handleSolved} hideMeta />
            {/* a megfejtők száma statisztikás buborékban a gombsor alatt, mint a napi Titkosírásnál */}
            {item.totalSolvers != null && (
              <div className="result-stats archive-single-stats">
                <span className="pill">{item.totalSolvers} megfejtő</span>
              </div>
            )}
            <div className="result-actions game-result-actions">
              <CopyResultButton round label="Rejtvény másolása" done="Rejtvény vágólapra másolva!" text={copyText} />
              {solved && (
                <div className="result-action">
                  <a className="primary round-btn" href="/archive" aria-label="Többi korábbi rejtvény">
                    <Icon src="/icons/Korabbi_titkosirasok.png" size={22} className="icon-on-accent" />
                  </a>
                  <span>Többi korábbi rejtvény</span>
                </div>
              )}
            </div>
            <DailyReactions
              date={item.shownDate}
              interactive={solved}
              initial={presets && item.reactions ? { presets, ...item.reactions } : null}
              onChange={(r) => setItem((x) => (x ? { ...x, reactions: r } : x))}
            />
          </>
        ) : (
          <>
            {/* Amíg nem játszható (vendég, betöltés, nincs megerősítve): a rejtvény szövege. */}
            <div className="clue-box" style={{ marginBottom: 12 }}>
              <div className="clue-text">
                {focus.clue} <span className="clue-enum">{focus.enumeration}</span>
              </div>
            </div>
            {status === 'unauthenticated' && (
              <AuthPrompt callbackUrl={`/archive/titkosiras/${focus.date}`}>
                <p className="auth-prompt-text">A megfejtéshez jelentkezz be vagy regisztrálj!</p>
              </AuthPrompt>
            )}
            {state === 'unverified' && (
              <ResendVerification text="A korábbi Titkosírások megerősített e-mail-címmel érhetők el. Nézd meg a postaládádat, vagy kérj új visszaigazoló levelet:" />
            )}
            {(state === 'missing' || state === 'error') && <p className="mini-muted" style={{ textAlign: 'center' }}>Ezt a rejtvényt most nem sikerült betölteni.</p>}
            {status === 'authenticated' && state === 'loading' && (
              <p className="mini-muted" style={{ textAlign: 'center', margin: 0 }}>
                Betöltés…
              </p>
            )}
            <div className="result-actions game-result-actions">
              <CopyResultButton round label="Rejtvény másolása" done="Rejtvény vágólapra másolva!" text={copyText} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// "2026-10-12" -> "2026. október 12."
function formatDay(iso) {
  try {
    return new Date(`${iso}T12:00:00Z`).toLocaleDateString('hu-HU', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' });
  } catch {
    return iso;
  }
}
