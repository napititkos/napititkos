'use client';
import { applyArchiveFilter, filterEmptyText } from '../lib/archiveFilter';
import SolvedMark from './SolvedMark';
import { useEffect, useState } from 'react';
import MiniThumb from './MiniThumb';
import { weekLabel } from '../lib/isoWeek';

// Korábbi rejtvények - Minik: a korábbi heti mini keresztrejtvények (a mostani hét előttiek).
// Az előnézet megfejtés előtt üres, utána kitöltött. Rányomva megnyílik és megfejthető.
function fmt(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function MiniArchive({ status = 'all' }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/mini/archive', { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (r.status === 401) setError('A korábbi Minik megfejtéséhez jelentkezz be.');
        setItems(d.items || []);
      })
      .catch(() => setItems([]));
  }, []);

  if (error) return <p>{error} <a href="/login?callbackUrl=/archive">Bejelentkezés</a></p>;
  if (!items) return <p>Betöltés…</p>;
  if (!items.length) return <p className="mini-muted">Még nincs korábbi Mini keresztrejtvény - az első a következő héten kerül ide.</p>;
  return (
    <div className="mini-list">
      {applyArchiveFilter(items, { status }, { isSolved: (it) => it.solvedMs != null, levelOf: () => '' }).length === 0 && <p className="mini-muted">{filterEmptyText(status, 'all')}</p>}
      {applyArchiveFilter(items, { status }, { isSolved: (it) => it.solvedMs != null, levelOf: () => '' }).map((it) => {
        return (
          <div key={it.id} className="card mini-list-item">
            <a className="mini-list-head" href={`/archive/mini/${it.week}`}>
              <MiniThumb rows={it.rows} filled={it.solvedMs != null} />
              <span className="mini-list-meta">
                <b>{weekLabel(it.week)}</b>
                <span>{it.solvedMs != null ? `Megfejtve · ${fmt(it.solvedMs)}` : 'Még nem fejtetted meg'}</span>
              </span>
              {it.solvedMs != null ? <SolvedMark /> : null}
            </a>
          </div>
        );
      })}
    </div>
  );
}
