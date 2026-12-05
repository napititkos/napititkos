'use client';
import { useState } from 'react';
import MiniPlayer from './MiniPlayer';
import RamCoach from './RamCoach';
import { MINI_DEMO_ROWS, MINI_DEMO_ENTRIES } from '../lib/kisokosDemos';

// Kisokos - Mini: a kos három üzenetben elmagyarázza a mini keresztrejtvény kezelését, közben egy
// gyakorló rejtvényen ki is próbálható.
const ROWS = MINI_DEMO_ROWS;
const ENTRIES = MINI_DEMO_ENTRIES;
const STEPS = [
  {
    target: '.mini-kisokos .mini-board',
    text: 'Üdv a Mini Kisokosban! A Mini keresztrejtvénynél soronként és oszloponként (kivilágítva egyet-egyet) kell kitöltened a rejtvényt. Eredményt csak akkor fogsz látni, ha helyesen kitöltöd az egészet.',
  },
  { target: '.mini-kisokos .mini-board', text: 'Ha sorról oszlopra vagy oszlopról sorra váltanál, elég még egyszer rányomnod a cellára, amin épp állsz.' },
  { target: '.mini-kisokos .mini-check-row button', blink: '.mini-kisokos .mini-check-row button', text: 'Ha elbizonytalanodtál, nyomj az Ellenőrzés gombra, ami kijelzi, mely betűid helyesek. Jó fejtést!' },
];

export default function MiniKisokos() {
  const [step, setStep] = useState(0);
  const [round, setRound] = useState(0);
  const cur = STEPS[step];
  return (
    <div className="card mini-kisokos mini-side">
      <p className="mini-muted" style={{ marginTop: 0 }}>Próbáld ki egy gyakorló rejtvényen, hogyan működik a heti mini keresztrejtvény!</p>
      <MiniPlayer key={round} rows={ROWS} entries={ENTRIES} />
      <div className="mini-list-actions">
        <button type="button" className="ghost small" onClick={() => { setStep(0); setRound((r) => r + 1); }}>
          Újrakezdés
        </button>
      </div>
      {cur && (
        <RamCoach target={cur.target} blink={cur.blink} place="below" onOk={() => setStep((s) => s + 1)}>
          {cur.text}
        </RamCoach>
      )}
    </div>
  );
}
