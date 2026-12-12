'use client';
import { useEffect, useState } from 'react';
import Logo from './Logo';
import Icon from './Icon';
import { MiniIcon, SudokuIcon, SzoIcon, SzolancIcon } from './GameIcons';
import { MiniWordmark, SudokuWordmark, SzoWordmark, TitkosWordmark, SzolancWordmark } from './Wordmark';
import useCommunityNew from './useCommunityNew';

// A játékok alja: a játékhoz tartozó archívum és közösségi csempe (ha van), alatta a másik két
// játék csempéje.
const GAMES = {
  titkos: { href: '/titkosiras', title: 'Titkosírás', sub: 'Minden nap új kriptikus rejtvény' },
  szo: { href: '/szokereso', title: 'Szókereső', sub: 'Minden nap új!' },
  szolanc: { href: '/szolanc', title: 'Szólánc', sub: 'Minden nap új!' },
  sudoku: { href: '/sudoku', title: 'Sudoku', sub: 'Minden nap új!' },
  mini: { href: '/mini', title: 'Heti Mini', sub: 'Hétfőnként új keresztrejtvény!' },
};

// Játékcsempe (a főoldalon és a játékok alján): balra a játék logója, a csempét alul-felül
// kitöltve; mellette középen a játék neve a címbetűtípussal és színekkel (kos nélkül), alatta az alcím.
// checks: több jelölődoboz (pl. sudoku 6×6 és 9×9), alattuk felirattal; mindegyik a saját rejtvényére
// visz. Ezek a csempe linkjén kívül vannak (link a linkben nem lehet), de ugyanott jelennek meg.
const CheckMark = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6.2 12.6l3.7 3.7 7.9-8.4" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
// icon: saját ikon (pl. a főoldalon a mai szókereső-rács); preview: a felirat alatti előnézet (a mai
// titkosírás); sub: az alcím helyett más szöveg.
export function GameTile({ game, isNew = false, big = false, done = false, href = null, checks = null, icon = null, preview = null, sub = null }) {
  const g = GAMES[game];
  const subText = sub || g.sub;
  const tile = (
    <a className={`card game-tile game-tile-${game}${big ? ' game-tile-big' : ''}${preview ? ' game-tile-has-preview' : ''}`} href={href || g.href} aria-label={`${g.title} - ${subText}`}>
      {/* A logók betűrácsai és a díszfeliratok ne kerüljenek a keresők találati szövegébe. */}
      <span className="game-tile-icon" data-nosnippet="">{icon || (game === 'titkos' ? <Logo size={null} className="game-tile-logo" /> : game === 'szo' ? <SzoIcon size={null} /> : game === 'sudoku' ? <SudokuIcon size={null} /> : game === 'szolanc' ? <SzolancIcon size={null} /> : <MiniIcon size={null} />)}</span>
      {/* Főoldalon: lekerekített sarkú fekete négyzet a csempe jobb szélén; teljesítéskor benne a pipa. */}
      {big && !checks && (
        <span className={`game-tile-check${done ? ' done' : ''}`} role="img" aria-label={done ? 'Teljesítve' : 'Még nincs teljesítve'}>
          {done && <CheckMark />}
        </span>
      )}
      <span className="game-tile-text">
        <span className="game-tile-word" data-nosnippet="">{game === 'titkos' ? <TitkosWordmark ring={false} /> : game === 'szo' ? <SzoWordmark ring={false} /> : game === 'sudoku' ? <SudokuWordmark ring={false} /> : game === 'szolanc' ? <SzolancWordmark ring={false} /> : <MiniWordmark ring={false} />}</span>
        {preview}
        <span className="game-tile-sub">{subText}</span>
      </span>
    </a>
  );
  if (!big || !checks) return tile;
  return (
    <div className="game-tile-wrap">
      {tile}
      <div className="game-tile-checks">
        {checks.map((c) => (
          <span key={c.label} className="game-tile-check-item">
            <span className={`game-tile-check${c.done ? ' done' : ''}`} role="img" aria-label={`${c.label}: ${c.done ? 'teljesítve' : 'még nincs teljesítve'}`}>
              {c.done && <CheckMark />}
            </span>
            {/* A szokásos buborék maga a gomb (a saját rejtvényére visz). */}
            <a className="pill game-tile-check-label" href={c.href} aria-label={`${g.title} ${c.label}`}>
              {c.label}
            </a>
          </span>
        ))}
      </div>
    </div>
  );
}

// A mai ikonok (szókereső-rács, szólánc) egyszer töltődnek be oldalanként (az összes lábléc közösen).
let todayIconsP = null;
function loadTodayIcons() {
  if (!todayIconsP)
    todayIconsP = fetch('/api/today-icons')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  return todayIconsP;
}

export default function GameFooter({ game }) {
  // A többi játék csempéjén is a mai szókereső-rács és a mai szólánc (mint a főoldalon).
  const [today, setToday] = useState(null);
  useEffect(() => {
    let on = true;
    loadTodayIcons().then((d) => on && d && setToday(d));
    return () => {
      on = false;
    };
  }, []);
  const tab = game === 'mini' ? '?tab=mini' : game === 'szo' ? '?tab=szo' : game === 'sudoku' ? '?tab=sudoku' : game === 'szolanc' ? '?tab=szolanc' : '';
  const others = Object.keys(GAMES).filter((k) => k !== game);
  // jobbra fent „Új!”, ha van még nem látott és meg nem fejtett közösségi titkosírás
  const communityNew = useCommunityNew();
  return (
    <div className="game-footer">
      <div className="next-links">
        <a className="card next-link" href={`/archive${tab}`}>
          <Icon src="/icons/Korabbi_titkosirasok.png" size={22} />
          <b>Korábbi rejtvények</b>
          <span>{game === 'szo' ? 'A korábbi napok szókeresői' : game === 'szolanc' ? 'A korábbi napok szóláncai' : game === 'sudoku' ? 'A korábbi napok sudokui' : game === 'mini' ? 'A korábbi heti minik' : 'Játszd újra a régebbi napok rejtvényeit'}</span>
        </a>
        <a className="card next-link" href="/kozossegi">
          {communityNew && <span className="next-link-badge new">Új!</span>}
          <Icon src="/icons/Kozossegi.png" size={22} />
          <b>Közösségi titkosírások</b>
          <span>Fejtsd meg a játékosok titkosírásait</span>
        </a>
      </div>
      <div className="game-tiles">
        {others.map((k) => (
          <GameTile
            key={k}
            game={k}
            icon={k === 'szo' && today?.szoGrid ? <SzoIcon size={null} letters={today.szoGrid} /> : k === 'szolanc' && today?.lanc ? <SzolancIcon size={null} start={today.lanc.start} end={today.lanc.end} /> : null}
          />
        ))}
      </div>
    </div>
  );
}
