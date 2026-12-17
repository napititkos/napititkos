'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { GameTile } from './GameFooter';
import { loadProgress } from '../lib/progress';
import { todayStr } from '../lib/date';
import { dailyDone } from '../lib/dailyDone';
import { SzoIcon, SzolancIcon } from './GameIcons';
import useCommunityNew from './useCommunityNew';
import { enumerationFor, stripEnum } from '../lib/format';

// Főoldal: a három játék egyforma csempéje, egymás alatt, a megszokott tartalomszélességben, alattuk
// a napi sudoku. A kos csak a NAPITITKOS.HU főcímben szerepel. Bejelentkezve a már
// teljesített rejtvények (a mai titkosírás, a mai szókereső minden szava, a heti mini) csempéjén
// jobbra egy lila pipa jelenik meg.
export default function Hub({ today: initial = {} }) {
  const { status } = useSession();
  // A mai titkosírás szövege a csempén (ha a szerver még nem tudta, a böngésző tölti be).
  const [clue, setClue] = useState(initial.clue || null);
  useEffect(() => {
    if (clue) return;
    fetch('/api/puzzle', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => p?.clue && p?.answer && setClue({ text: stripEnum(p.clue).trim(), enumeration: enumerationFor(p.answer) }))
      .catch(() => {});
  }, [clue]);
  // Mobilon (a csempék címe balra igazított) a többi csempe címe pontosan a TITKOSÍRÁS T betűje alatt
  // kezdődjön. A címet csak addig toljuk jobbra, amíg nem ér a pipa dobozához (legalább 8 pont hely
  // marad); ha nem fér el, annyira, amennyire lehet.
  const hubRef = useRef(null);
  // Mobilon a címek csak az igazítás után (a betűtípus betöltése után) jelennek meg, hogy ne
  // ugráljanak (betöltéskor előbb a helyükön, aztán jobbra tolva látszottak).
  const [aligned, setAligned] = useState(false);
  useLayoutEffect(() => {
    const hub = hubRef.current;
    if (!hub) return;
    const apply = () => {
      const tiles = [...hub.querySelectorAll('a.game-tile-big:not(.game-tile-has-preview)')];
      for (const t of tiles) {
        t.querySelector('.game-tile-text')?.style.removeProperty('padding-left');
        t.querySelector('.game-tile-sub')?.style.removeProperty('margin-left');
      }
      const tk = hub.querySelector('a.game-tile-has-preview .game-tile-word .brand');
      if (!tk || !window.matchMedia('(max-width: 560px)').matches) return;
      const target = tk.getBoundingClientRect().left;
      for (const t of tiles) {
        const text = t.querySelector('.game-tile-text');
        const word = t.querySelector('.game-tile-word .brand');
        if (!text || !word) continue;
        const base = parseFloat(getComputedStyle(text).paddingLeft) || 0;
        const w = word.getBoundingClientRect();
        // a cím jobb oldalán az első akadály: a saját pipa doboza, vagy (sudoku) a két jelölődoboz
        const boxes = [...t.querySelectorAll('.game-tile-check'), ...(t.parentElement?.classList.contains('game-tile-wrap') ? t.parentElement.querySelectorAll('.game-tile-checks .game-tile-check') : [])];
        const limit = Math.min(...boxes.map((b) => b.getBoundingClientRect().left), t.getBoundingClientRect().right) - 8;
        const shift = Math.max(-base, Math.min(target - w.left, limit - w.right));
        text.style.paddingLeft = `${Math.round((base + shift) * 10) / 10}px`;
      }
      // az alcímek („Minden nap új!” stb.) bal széle a „Mai kriptikus rejtvényünk” bal széle
      const tsub = hub.querySelector('a.game-tile-has-preview .game-tile-sub');
      if (tsub?.firstChild) {
        const rg = document.createRange();
        rg.selectNodeContents(tsub);
        const subLeft = rg.getBoundingClientRect().left;
        for (const t of tiles) {
          const sub = t.querySelector('.game-tile-sub');
          if (!sub) continue;
          const boxes = [...t.querySelectorAll('.game-tile-check'), ...(t.parentElement?.classList.contains('game-tile-wrap') ? t.parentElement.querySelectorAll('.game-tile-checks .game-tile-check') : [])];
          const limit = Math.min(...boxes.map((b) => b.getBoundingClientRect().left), t.getBoundingClientRect().right) - 8;
          const r = sub.getBoundingClientRect();
          const d = Math.min(subLeft - r.left, limit - r.right);
          sub.style.marginLeft = `${Math.round(d * 10) / 10}px`;
        }
      }
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(hub);
    let on = true;
    const reveal = () => on && setAligned(true);
    // legfeljebb 1,5 mp-et vár a betűtípusra, utána mindenképp megjelenik
    const t = setTimeout(() => { apply(); reveal(); }, 1500);
    (document.fonts?.ready || Promise.resolve()).then(() => { apply(); reveal(); }).catch(reveal);
    return () => {
      on = false;
      clearTimeout(t);
      ro.disconnect();
    };
  }, [clue]);
  const [done, setDone] = useState({});
  const communityNew = useCommunityNew();
  // A mai dátum csak a böngészőben (a budapesti idő szerint), hogy éjfél körül se legyen eltérés.
  const [today, setToday] = useState(null);
  useEffect(() => {
    setToday(todayStr());
    const t = setInterval(() => setToday(todayStr()), 60000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (status !== 'authenticated') return setDone({});
    const read = () => {
      const d = dailyDone(loadProgress(), todayStr());
      setDone({ titkos: d.titkos, szo: d.szo, szolanc: d.szolanc, mini: d.mini, sudoku6: d.sudoku6, sudoku9: d.sudoku9 });
    };
    read();
    window.addEventListener('progress-synced', read);
    return () => window.removeEventListener('progress-synced', read);
  }, [status]);
  return (
    <div className="wrap">
      {/* A mai dátum (éééé.hh.nn) a napititkos.hu felirat alatt, középen. */}
      <p className="hub-date" suppressHydrationWarning>
        {today ? today.replace(/-/g, '.') : '\u00a0'}
      </p>
      <h1 className="sr-only">Napititkos.hu - Titkosírás (kriptikus rejtvény), Szókereső, Szólánc, Sudoku és Heti Mini: minden nap új rejtvények</h1>
      <div className={`hub${aligned ? ' hub-aligned' : ''}`} ref={hubRef}>
        {/* A titkosírás csempéjén a mai rejtvény szövege keretben, alatta „Mai kriptikus rejtvényünk”. */}
        <GameTile
          game="titkos"
          big
          done={done.titkos}
          sub={clue ? 'Mai kriptikus rejtvényünk' : null}
          preview={
            clue ? (
              <span className="game-tile-preview">
                {clue.text} <span className="game-tile-preview-en">{clue.enumeration}</span>
              </span>
            ) : null
          }
        />
        {/* A szókereső ikonja a mai rács, a szóláncé a mai kezdő- és célszó (a középső sor üres). */}
        <GameTile game="szo" big isNew done={done.szo} icon={initial.szoGrid ? <SzoIcon size={null} letters={initial.szoGrid} /> : null} />
        <GameTile game="szolanc" big isNew done={done.szolanc} icon={initial.lanc ? <SzolancIcon size={null} start={initial.lanc.start} end={initial.lanc.end} /> : null} />
        {/* Sudoku: két jelölődoboz (6×6 és 9×9), alattuk a méret, mindkettő a saját rejtvényére
            visz; ha az egyik kész, maga a csempe a másikra visz. */}
        <GameTile
          game="sudoku"
          big
          isNew
          href={done.sudoku6 && !done.sudoku9 ? '/sudoku?m=9' : '/sudoku'}
          checks={[
            { label: '6×6', done: !!done.sudoku6, href: '/sudoku' },
            { label: '9×9', done: !!done.sudoku9, href: '/sudoku?m=9' },
          ]}
        />
        <GameTile game="mini" big isNew done={done.mini} />
        {/* Legalul a Korábbi rejtvények és a Közösségi titkosírások, ketten együtt egy csempe
            szélességében, a játékcsempék stílusában (csak felirat). A közösséginél jobbra fent „Új!”,
            ha van még nem látott és meg nem fejtett közösségi Titkosírás. */}
        <div className="hub-extra">
          {[
            ['/archive', 'KORÁBBI', 'REJTVÉNYEK', 'Korábbi rejtvények', false],
            ['/kozossegi', 'KÖZÖSSÉGI', 'TITKOSÍRÁSOK', 'Közösségi Titkosírások', communityNew],
          ].map(([href, w1, w2, label, isNew]) => (
            <a key={href} className="card game-tile hub-extra-tile" href={href} aria-label={isNew ? `${label} (új)` : label}>
              {isNew && <span className="next-link-badge new" aria-hidden="true">Új!</span>}
              <span className="game-tile-text">
                <span className="brand brand-flow brand-plain hub-extra-word" data-nosnippet="" aria-hidden="true">
                  <span className="bf-ink">{w1}</span> <span className="bf-accent">{w2}</span>
                </span>
              </span>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
