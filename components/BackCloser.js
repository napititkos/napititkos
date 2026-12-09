'use client';
import { useEffect } from 'react';

// Mobilon a Vissza gomb (és a böngésző vissza gombja) először a nyitott felugró ablakot zárja be
// (ranglista, trófeák, tippek, értesítések, üdvözlő ablak stb.), és csak utána lép vissza az oldalon.
// Ehhez minden megnyíló ablakhoz egy saját bejegyzés kerül a böngésző előzményeibe (ugyanarra a
// címre, a Next.js saját állapotát megtartva). Vissza gombra az ablak bezárul; ha az ablakot a
// felületen zárják be (X, Bezárás, háttérre kattintás), a saját bejegyzést visszavonjuk, így nem
// marad fölösleges lépés az előzményekben. Ha az ablakból egy másik oldalra navigálnak, nem
// lépünk vissza (különben a navigációt vonnánk vissza): ezt a linkre kattintásból, illetve a
// 'napi-navigate' eseményből tudjuk (pl. a ranglista Játszom gombja küldi a router.push előtt),
// mert egy lassabb oldalbetöltésnél a cím csak később változik meg.
const SEL = '.modal-overlay, .notif-pop';

function closeEl(el) {
  if (el.classList.contains('modal-overlay')) {
    // minden ablak a háttérre (az overlay-re) kattintva zárul
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  } else {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  }
}

export default function BackCloser() {
  useEffect(() => {
    let count = 0; // nyitott ablakok száma
    let depth = 0; // saját bejegyzések száma az előzmények tetején
    let skipPop = 0; // a saját visszalépéseink popstate eseményei
    let closingByPop = 0; // a Vissza gombbal bezárt ablakok (ezekért nem lépünk vissza még egyszer)
    let navAt = 0; // az utolsó oldalváltás szándékának ideje
    const markNav = () => {
      navAt = Date.now();
    };
    const onClick = (e) => {
      const a = e.target?.closest?.('a[href]');
      if (!a || a.target === '_blank' || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      try {
        const u = new URL(a.href, window.location.href);
        if (u.origin === window.location.origin && u.pathname + u.search !== window.location.pathname + window.location.search) markNav();
      } catch {
        /* érvénytelen cím */
      }
    };
    const list = () => [...document.querySelectorAll(SEL)];
    const sync = () => {
      const n = list().length;
      if (n > count) {
        for (let i = count; i < n; i++) {
          try {
            window.history.pushState({ ...(window.history.state || {}), napiOverlay: depth + 1 }, '', window.location.href);
            depth++;
          } catch {
            /* előzmények nem írhatók */
          }
        }
      } else if (n < count) {
        let k = count - n;
        const byPop = Math.min(k, closingByPop);
        closingByPop -= byPop;
        k = Math.min(k - byPop, depth);
        if (k > 0) {
          const href = window.location.href;
          depth -= k;
          // Egy pillanat múlva: ha közben az ablakból másik oldalra navigáltak, nem lépünk vissza.
          setTimeout(() => {
            if (Date.now() - navAt < 5000) return; // oldalváltás indult: nem vonjuk vissza
            if (window.location.href === href && window.history.state?.napiOverlay) {
              skipPop++;
              window.history.go(-k);
            }
          }, 150);
        }
      }
      count = n;
    };
    const onPop = () => {
      if (skipPop > 0) {
        skipPop--;
        return;
      }
      const open = list();
      if (depth > 0 && open.length) {
        depth--;
        closingByPop++;
        closeEl(open[open.length - 1]);
      } else {
        depth = 0;
      }
    };
    const mo = new MutationObserver(sync);
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('popstate', onPop);
    window.addEventListener('napi-navigate', markNav);
    document.addEventListener('click', onClick, true);
    sync();
    return () => {
      mo.disconnect();
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('napi-navigate', markNav);
      document.removeEventListener('click', onClick, true);
    };
  }, []);
  return null;
}
