'use client';
import { useEffect } from 'react';

// Amíg egy felugró ablak (pl. „Üdv a … játékban!”) vagy a Kisokos kosa (még nem engedi a fejtést)
// előtérben van, a játék beviteli mezői nem kaphatnak fókuszt: így a telefon billentyűzete sem
// nyílik fel a háttérben. A felugró ablakon belüli mezők és a kos által kiemelt elem kivételek.
export default function FocusGuard() {
  useEffect(() => {
    const onFocus = (e) => {
      const t = e.target;
      if (!(t instanceof HTMLElement) || !t.matches('input, textarea, [contenteditable="true"]')) return;
      if (t.closest('[data-admin]')) return;
      const modal = [...document.querySelectorAll('.modal-overlay')].find((m) => !m.contains(t));
      const coach = document.querySelector('.coach-blocker:not(.free)');
      const allowedByCoach = !coach || t.closest('.coach-wrap');
      if (modal || !allowedByCoach) {
        t.blur();
        // (egyes böngészők a fókusz-esemény közben nem engedik a blur-t: utána még egyszer)
        setTimeout(() => document.activeElement === t && t.blur(), 0);
      }
    };
    document.addEventListener('focusin', onFocus, true);
    // Ha a mező már korábban fókuszt kapott (pl. a játék betöltéskor automatikusan a mezőre ugrott),
    // és csak utána jelenik meg a felugró ablak vagy a kos, akkor is elvesszük tőle a fókuszt.
    const check = () => {
      const a = document.activeElement;
      if (a && a !== document.body) onFocus({ target: a });
    };
    const mo = new MutationObserver(() => {
      if (document.querySelector('.modal-overlay, .coach-blocker:not(.free)')) check();
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      document.removeEventListener('focusin', onFocus, true);
      mo.disconnect();
    };
  }, []);
  return null;
}
