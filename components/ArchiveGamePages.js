'use client';
import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import ArchiveSingle, { huDay } from './ArchiveSingle';
import SzoGame from './SzoGame';
import SzolancGame from './SzolancGame';
import SudokuGame from './SudokuGame';
import MiniPlayer from './MiniPlayer';
import { deviceId } from '../lib/device';
import { getIdentity } from '../lib/identity';
import { recordMiniWeek, recordSudoku, recordSzolanc } from '../lib/gameProgress';
import { weekLabel } from '../lib/isoWeek';

// A többi játék korábbi rejtvényeinek külön oldalai (a Korábbi rejtvények listáján kívül), a
// Titkosírás oldalához hasonlóan: felül a vissza gomb, a napi fejléc (cím és sorszám, nehézség,
// dátum), a játék, alul a másolás és megfejtés után a „Többi korábbi rejtvény”.
// focus: a szerverről jövő adatok (a cím és a link előnézetéhez is ezek kellenek).

const SITE = 'https://napititkos.hu';
const loading = <p className="archive-single-loading">Betöltés…</p>;

// A játék adatai bejelentkezve (a korábbi rejtvények bejelentkezéshez kötöttek).
function useGame(url) {
  const { status } = useSession();
  const [data, setData] = useState(null);
  const [state, setState] = useState('loading');
  useEffect(() => {
    if (status !== 'authenticated' || !url) return;
    fetch(url, { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) return setState('missing');
        setData(d);
        setState('ready');
      })
      .catch(() => setState('error'));
  }, [status, url]);
  return { status, data, setData, state };
}
const missing = <p className="mini-muted">Ez a rejtvény most nem tölthető be.</p>;

export function SzoArchivePage({ focus }) {
  const dev = typeof window !== 'undefined' ? deviceId() : '';
  const { status, data, state } = useGame(`/api/szo?date=${focus.date}${dev ? `&device=${dev}` : ''}`);
  const [done, setDone] = useState(false);
  const path = `/archive/szokereso/${focus.date}`;
  const total = data?.required?.length || 0;
  const solved = done || (total > 0 && (data?.mine?.found || []).filter((w) => data.required.includes(w)).length >= total);
  const dateLabel = huDay(focus.date);
  return (
    <ArchiveSingle
      backHref="/archive?tab=szo"
      backLabel="Vissza a Korábbi Szókeresőkhöz"
      title="Szókereső"
      number={focus.number}
      level={focus.level}
      dateLabel={dateLabel}
      solved={solved}
      gameActions
      copyText={`🔎 Szókereső #${focus.number} (${dateLabel})\n${focus.grid.join(' ')}\n${SITE}${path}`}
      moreHref="/archive?tab=szo"
      guest={status === 'unauthenticated'}
      callbackUrl={path}
    >
      {state === 'ready' && data?.grid ? <SzoGame key={focus.date} data={data} compact moreHref="/archive?tab=szo" shareUrl={`napititkos.hu${path}`} onComplete={() => setDone(true)} /> : state === 'loading' ? loading : missing}
    </ArchiveSingle>
  );
}

export function SzolancArchivePage({ focus }) {
  const dev = typeof window !== 'undefined' ? deviceId() : '';
  const { status, data, setData, state } = useGame(`/api/szolanc?date=${focus.date}${dev ? `&device=${dev}` : ''}`);
  const path = `/archive/szolanc/${focus.date}`;
  const solved = !!data?.mine;
  const dateLabel = huDay(focus.date);
  return (
    <ArchiveSingle
      backHref="/archive?tab=szolanc"
      backLabel="Vissza a Korábbi Szóláncokhoz"
      title="Szólánc"
      number={focus.number}
      level={focus.level}
      dateLabel={dateLabel}
      solved={solved}
      gameActions
      copyText={`🔗 Szólánc #${focus.number} (${dateLabel})\n${focus.start} → ${focus.end}\n${SITE}${path}`}
      moreHref="/archive?tab=szolanc"
      guest={status === 'unauthenticated'}
      callbackUrl={path}
    >
      {state === 'ready' && data?.start ? (
        <SzolancGame
          key={focus.date}
          data={data}
          compact
          moreHref="/archive?tab=szolanc"
          shareUrl={`napititkos.hu${path}`}
          onSolved={({ chain, elapsed, steps }) => {
            recordSzolanc(focus.date);
            fetch('/api/szolanc/solve', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ date: focus.date, chain, elapsed, device: deviceId(), name: getIdentity().name }),
            }).catch(() => {});
            // A gombsor (és a „Többi korábbi rejtvény”) a megfejtés után a játékban jelenik meg.
            setTimeout(() => setData((d) => (d && !d.mine ? { ...d, mine: { steps, elapsed, chain } } : d)), 0);
          }}
        />
      ) : state === 'loading' ? (
        loading
      ) : (
        missing
      )}
    </ArchiveSingle>
  );
}

export function SudokuArchivePage({ focus }) {
  const size = focus.size === 9 ? 9 : 6;
  const dev = typeof window !== 'undefined' ? deviceId() : '';
  const { status, data, state } = useGame(`/api/sudoku?date=${focus.date}&size=${size}${dev ? `&device=${dev}` : ''}`);
  const [done, setDone] = useState(false);
  const path = size === 9 ? `/archive/sudoku9/${focus.date}` : `/archive/sudoku/${focus.date}`;
  const list = size === 9 ? '/archive?tab=sudoku&m=9' : '/archive?tab=sudoku';
  const solved = done || !!data?.mine;
  const dateLabel = huDay(focus.date);
  return (
    <ArchiveSingle
      backHref={list}
      backLabel="Vissza a Korábbi Sudokukhoz"
      title={`Sudoku ${size}×${size}`}
      number={focus.number}
      level={focus.level}
      dateLabel={dateLabel}
      solved={solved}
      gameActions
      copyText={`🔢 Sudoku ${size}×${size} #${focus.number} (${dateLabel})\n${SITE}${path}`}
      moreHref={list}
      guest={status === 'unauthenticated'}
      callbackUrl={path}
    >
      {state === 'ready' && data?.givens ? (
        <SudokuGame
          key={`${focus.date}-${size}`}
          data={data}
          compact
          moreHref={list}
          shareUrl={`napititkos.hu${path}`}
          solvedTime={data.mine}
          onSolved={() => {
            recordSudoku(focus.date, size);
            setDone(true);
          }}
        />
      ) : state === 'loading' ? (
        loading
      ) : (
        missing
      )}
    </ArchiveSingle>
  );
}

function mmss(ms) {
  const s = Math.floor((Number(ms) || 0) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function MiniArchivePage({ focus }) {
  const { status, data, setData, state } = useGame('/api/mini/archive');
  const it = data?.items?.find((x) => x.week === focus.week) || null;
  const path = `/archive/mini/${focus.week}`;
  const solved = it?.solvedMs != null;
  const dateLabel = weekLabel(focus.week);
  async function onSolved(elapsed) {
    setData((d) => ({ ...d, items: d.items.map((x) => (x.week === focus.week ? { ...x, solvedMs: elapsed } : x)) }));
    recordMiniWeek(focus.week);
    try {
      await fetch('/api/mini/archive', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ week: focus.week, elapsed }) });
    } catch {}
  }
  const copyText = solved ? `🧩 Heti Mini #${focus.number} (${dateLabel})\nMegfejtettem ${mmss(it.solvedMs)} alatt!\n${SITE}${path}` : `🧩 Heti Mini #${focus.number} (${dateLabel})\n${SITE}${path}`;
  return (
    <ArchiveSingle
      backHref="/archive?tab=mini"
      backLabel="Vissza a Korábbi Heti Minikhez"
      title="Heti Mini"
      number={focus.number}
      dateLabel={dateLabel}
      author={focus.author}
      solved={solved}
      copyText={copyText}
      moreHref="/archive?tab=mini"
      guest={status === 'unauthenticated'}
      callbackUrl={path}
    >
      {state === 'ready' && it ? <MiniPlayer key={it.id} rows={it.rows} entries={it.entries} solvedTime={it.solvedMs} onSolved={onSolved} /> : state === 'loading' ? loading : missing}
    </ArchiveSingle>
  );
}
