'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { grassDeco, hashStr, rng, snowDeco } from '../lib/seasonDeco';

// A csempék alkalmi díszítése (lib/seasonDeco.js): karácsonykor hó, húsvétkor fű. Csak ezekben az időszakokban fut, a betöltés után, amikor a böngésző
// ráér (nem lassítja az oldal megjelenését). Minden csempe a saját méretére kap egyedi rajzot, CSS
// változóként (a ::before rajzolja ki), így a React által kezelt tartalomhoz nem nyúl. Átméretezéskor
// és új csempék megjelenésekor újrarajzol; ugyanaz a csempe mindig ugyanúgy néz ki.
export default function SeasonDeco() {
  const path = usePathname();
  useEffect(() => {
    const h = document.documentElement;
    const kind = h.classList.contains('season-xmas') ? 'snow' : h.classList.contains('season-easter') ? 'grass' : '';
    if (!kind) return undefined;
    const dark = window.matchMedia('(prefers-color-scheme: dark)');
    const keys = new WeakMap();
    let timer = 0;
    const paint = () => {
      const tiles = [...document.querySelectorAll('a.card.game-tile')];
      const rects = tiles.map((t) => t.getBoundingClientRect());
      tiles.forEach((t, i) => {
        const r = rects[i];
        if (!r.width) return;
        const key = `${kind}|${Math.round(r.width)}|${dark.matches}`;
        if (keys.get(t) === key) return;
        keys.set(t, key);
        const rnd = rng(hashStr(`${kind}:${t.getAttribute('href') || ''}:${i}`));
        const out = kind === 'snow' ? snowDeco(r.width, rnd, dark.matches) : grassDeco(r.width, rnd);
        const s = t.style;
        s.setProperty('--dz-bg', `url("data:image/svg+xml,${encodeURIComponent(out.svg)}")`);
        s.setProperty('--dz-l', `${out.box.l}px`);
        s.setProperty('--dz-t', `${out.box.t}px`);
        s.setProperty('--dz-w', `${out.box.w}px`);
        s.setProperty('--dz-h', `${out.box.h}px`);
        t.classList.add('dz', `dz-${kind}`);
      });
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => (window.requestIdleCallback ? window.requestIdleCallback(paint, { timeout: 600 }) : paint()), 120);
    };
    schedule();
    document.fonts?.ready?.then(schedule);
    window.addEventListener('load', schedule);
    window.addEventListener('resize', schedule);
    dark.addEventListener?.('change', schedule);
    // később megjelenő csempék (pl. a játékok alján, adatbetöltés után)
    const mo = new MutationObserver((list) => {
      if (list.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && (n.matches?.('a.card.game-tile') || n.querySelector?.('a.card.game-tile'))))) schedule();
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('load', schedule);
      dark.removeEventListener?.('change', schedule);
      mo.disconnect();
    };
  }, [path]);
  return null;
}
