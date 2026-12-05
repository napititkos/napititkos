'use client';
import { useState } from 'react';
import SzoGame from './SzoGame';
import RamCoach from './RamCoach';
import { recordSzoTutorial } from '../lib/gameProgress';
import { SZO_DEMO } from '../lib/kisokosDemos';

// Kisokos - Szókereső: a kos lépésenként bemutatja a játékot egy gyakorló rácson (mentés nélkül).
// A második lépésben a Szavak gombot kell megnyomni (villog), utána a Szavak ablak, a hibajelzés,
// a kifakuló betűk és a haladásmutató csillagai jönnek. Ha a gyakorlás közben a játékos eléri az
// első, majd a második csillagot, a kos elmagyarázza a betűkön megjelenő számokat. A bemutató
// végén jár a „Szókereső-tanonc” trófea.
const DEMO = SZO_DEMO;
const STEPS = [
  { target: '.szo-kisokos .szo-board', text: 'Üdv a Szókereső Kisokosban! Minden nap új 3×3-as rácsot kapsz, a te feladatod pedig, hogy megtaláld az összes szót. Egy betűt egyszer használhatsz; a betűket telefonon ujjal tudod összehúzni, számítógépen pedig az egér segítségével.' },
  { target: '.szo-kisokos .szo-words-btn', text: 'A Szavak listájánál láthatod az összesítést, nyomjunk rá!', wait: true },
  { target: '.szo-words-panel', free: true, text: 'Itt láthatod a szavakat, amiket már megtaláltál, illetve azokat, amik még nincsenek meg. Tudsz segítséget is kérni ezeknek a dobozoknak a bepipálásával.' },
  { target: '.szo-words-panel .szo-report-btn', free: true, place: 'above', text: 'Ha problémát észlelsz, itt tudod jelezni.', closeAfter: true },
  { target: '.szo-kisokos .szo-board', text: 'Azok a betűk, amelyekhez már nem tartozik meg nem talált szó, kifakulnak - így látod, merre érdemes még keresgélni.' },
  { target: '.szo-kisokos .szo-bar', text: 'A haladásmutatón csillagok vannak: ha eléred őket, jutalmat kapsz!', last: true },
];
// A gyakorlás közben, a csillagok elérésekor megjelenő üzenetek.
const STAR_STEPS = {
  1: { target: '.szo-kisokos .szo-hit:has(.szo-n-start)', text: 'Ha elég pontot szerzel, megjelennek számok a betűk bal felső sarkában: ez azt mutatja, még hány szó kezdődik ezzel a betűvel.' },
  2: { target: '.szo-kisokos .szo-hit:has(.szo-n-has)', text: 'Ha még több pontot szerzel, megjelenik még egy szám a jobb felső sarokban: ez azt mutatja, még hány szó tartalmazza az adott betűt.' },
};

export default function SzoKisokos() {
  const [step, setStep] = useState(0);
  const [round, setRound] = useState(0);
  const [closeKey, setCloseKey] = useState(0);
  const [starMsg, setStarMsg] = useState(null); // 1 vagy 2: a csillag üzenete látszik
  const [pendingStar, setPendingStar] = useState(0);
  const cur = STEPS[step];
  const next = () => {
    if (cur?.closeAfter) setCloseKey((k) => k + 1); // a Szavak ablak bezárul
    if (cur?.last) recordSzoTutorial();
    setStep((s) => s + 1);
  };
  // A csillag üzenete csak a bemutató lépései után jelenik meg (ha közben érte el, utána).
  const showStar = step >= STEPS.length && (starMsg || null);
  const onStars = (n) => {
    if (step >= STEPS.length) setStarMsg(n);
    else setPendingStar(n);
  };
  const shownStar = showStar || (step >= STEPS.length && pendingStar ? pendingStar : null);
  const star = shownStar ? STAR_STEPS[shownStar] : null;
  return (
    <div className="card szo-kisokos">
      <p className="mini-muted" style={{ marginTop: 0 }}>Próbáld ki egy gyakorló rácson, hogyan működik a napi szókereső!</p>
      <SzoGame key={round} data={DEMO} preview showReport closeKey={closeKey} onStars={onStars} onPanel={(open) => open && step === 1 && setStep(2)} />
      <div className="mini-list-actions">
        <button
          type="button"
          className="ghost small"
          onClick={() => {
            setStep(0);
            setStarMsg(null);
            setPendingStar(0);
            setRound((r) => r + 1);
          }}
        >
          Újrakezdés
        </button>
      </div>
      {cur && (
        <RamCoach target={cur.target} place={cur.place || 'below'} scroll={!!cur.free} blocking={!cur.free} blink={cur.wait ? cur.target : undefined} onOk={cur.wait ? undefined : next}>
          {cur.text}
        </RamCoach>
      )}
      {!cur && star && (
        <RamCoach
          key={shownStar}
          target={star.target}
          place="below"
          blocking={false}
          onOk={() => {
            setStarMsg(null);
            setPendingStar(0);
          }}
        >
          {star.text}
        </RamCoach>
      )}
    </div>
  );
}
