'use client';
import { useEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import PuzzlePlayer from './PuzzlePlayer';
import AuthPrompt from './AuthPrompt';
import Icon from './Icon';
import { Stars } from './Stars';
import { enumerationFor } from '../lib/format';
import ReactionBar, { applyReaction } from './ReactionBar';

// Egy közösségi titkosírás megnyitva: megoldó felület (tippekkel), értékelés, reakciók, és
// adminnak a beemelés / törlés.
// standalone: a rejtvény saját oldalán (/kozossegi/<azonosító>): a dátum és a beküldő a kártya
// fejlécében van (a listához a felső vissza gomb visz).
export default function CommunityDetail({ id, onChanged, onDeleted, promotedNote = '', standalone = false, onLoaded, number = 0 }) {
  const [rateHint, setRateHint] = useState(false);
  const { data: session } = useSession();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [msg, setMsg] = useState(null);
  // felugró, magától eltűnő üzenet (másolás, visszajelzés), mint a játékokban
  const [toast, setToast] = useState('');
  const toastT = useRef(null);
  function showToast(t) {
    setToast(t);
    clearTimeout(toastT.current);
    toastT.current = setTimeout(() => setToast(''), 2600);
  }
  useEffect(() => () => clearTimeout(toastT.current), []);
  // visszajelzés a beküldőnek (személyes értesítésként kapja meg)
  const [fbOpen, setFbOpen] = useState(false);
  const [fbText, setFbText] = useState('');
  const [fbErr, setFbErr] = useState('');
  const [fbBusy, setFbBusy] = useState(false);
  const isAdmin = session?.user?.role === 'admin';

  function load() {
    fetch(`/api/community/${encodeURIComponent(id)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        setData(d);
        onLoaded && onLoaded(d);
      })
      .catch(() => setError('Nem sikerült betölteni a rejtvényt.'));
  }
  useEffect(load, [id]);

  async function handleSolved() {
    if (!session?.user) return;
    const res = await fetch(`/api/community/${encodeURIComponent(id)}/solve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answer: data.puzzle.answer }),
    }).catch(() => null);
    if (res?.ok) {
      setData((d) => ({ ...d, mine: { ...d.mine, solved: true } }));
      onChanged && onChanged({ solved: true });
      // Közösségi trófeák (1, 5, 10 megfejtés): a szerver szerinti darabszámmal ellenőrizzük.
      window.dispatchEvent(new Event('achievements-recheck'));
    }
  }

  async function rate(patch) {
    const res = await fetch(`/api/community/${encodeURIComponent(id)}/rate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }).catch(() => null);
    const out = res ? await res.json().catch(() => ({})) : {};
    if (res?.ok) {
      setData((d) => ({
        ...d,
        avg: out.avg,
        ratingCount: out.ratingCount,
        reactions: out.reactions,
        mine: { ...d.mine, ...('stars' in patch ? { stars: patch.stars } : {}), ...('reaction' in patch ? { reaction: patch.reaction } : {}) },
      }));
      onChanged && onChanged({ avg: out.avg, ratingCount: out.ratingCount });
    } else {
      setMsg(out.message || 'Nem sikerült menteni.');
    }
  }

  // Reakció: azonnali (optimista) frissítés, a mentés a háttérben; hiba esetén visszaállunk.
  const reactSeq = useRef(0);
  function react(k) {
    const before = data;
    setData((d) => ({ ...d, reactions: applyReaction(d.reactions || {}, d.mine.reaction, k), mine: { ...d.mine, reaction: k } }));
    setMsg('');
    const my = ++reactSeq.current;
    fetch(`/api/community/${encodeURIComponent(id)}/rate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reaction: k }),
    })
      .then(async (res) => {
        const out = await res.json().catch(() => ({}));
        if (my !== reactSeq.current) return;
        if (res.ok) setData((d) => ({ ...d, reactions: out.reactions }));
        else {
          setData(before);
          setMsg(out.message || 'Nem sikerült menteni.');
        }
      })
      .catch(() => {
        if (my !== reactSeq.current) return;
        setData(before);
        setMsg('Nem sikerült menteni.');
      });
  }

  async function promote() {
    if (!confirm('Biztosan beemeled ezt a Titkosírást a fő listába? A sor végére kerül egy másolata, a közösségi rejtvény is megmarad.')) return;
    const res = await fetch('/api/admin/community', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }).catch(() => null);
    const out = res ? await res.json().catch(() => ({})) : {};
    if (res?.ok) {
      setMsg('Beemelve a fő lista végére. A beküldő értesítést kapott.');
      setData((d) => ({ ...d, puzzle: { ...d.puzzle, promoted: true } }));
      onChanged && onChanged({ promoted: true });
    } else if (res?.status === 401) {
      setMsg('Ehhez admin belépés kell: lépj be az admin felületen az admin jelszóval.');
    } else {
      setMsg(out.message || 'Nem sikerült a beemelés.');
    }
  }

  // Megosztás vágólapra másolással (mint a főoldalon az eredményé): egy rövid szöveg és a link.
  // A link a rejtvény saját oldala (/kozossegi/<azonosító>): megnyitva a közösségi lista ezzel a
  // rejtvénnyel lenyitva, beillesztve pedig előnézeti kép jelenik meg a rejtvény szövegével.
  async function share() {
    // a rejtvény saját linkje: beillesztve előnézeti kép készül a rejtvény szövegével
    const url = `${window.location.origin}/kozossegi/${encodeURIComponent(id)}`;
    // Négy sor: a felhívás, a rejtvény a betűszámmal, az átlagértékelés csillagokkal, a link.
    const avg = data?.avg;
    const stars = avg != null ? `${'★'.repeat(Math.round(avg))}${'☆'.repeat(5 - Math.round(avg))} (${avg.toLocaleString('hu-HU')})` : 'Még nincs értékelése - legyél az első!';
    const enumeration = data?.puzzle?.enumeration || enumerationFor(data?.puzzle?.answer || '');
    const text = `Fejtsd meg ezt a közösségi Titkosírást${number ? ` (#${number})` : ''}:\n„${data?.puzzle?.clue || ''}” ${enumeration}\n${stars}\n${url}`;
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      } catch {}
    }
    showToast(ok ? 'Rejtvény vágólapra másolva!' : 'Nem sikerült másolni.');
  }

  function openFeedback() {
    if (!session?.user) {
      showToast('A visszajelzéshez jelentkezz be!');
      return;
    }
    setFbErr('');
    setFbOpen(true);
  }
  async function sendFeedback(e) {
    e?.preventDefault();
    const text = fbText.trim();
    if (text.length < 3) {
      setFbErr('Írj legalább néhány szót.');
      return;
    }
    setFbBusy(true);
    const res = await fetch(`/api/community/${encodeURIComponent(id)}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    }).catch(() => null);
    const out = res ? await res.json().catch(() => ({})) : {};
    setFbBusy(false);
    if (res?.ok) {
      setFbOpen(false);
      setFbText('');
      showToast('Visszajelzés elküldve, köszönjük!');
    } else {
      setFbErr(res?.status === 429 ? 'Most túl sok visszajelzést küldtél, próbáld később.' : out.message || 'Nem sikerült elküldeni.');
    }
  }

  // A két kerek gomb (mint a játékok eredményénél): rejtvény másolása és visszajelzés (a saját
  // rejtvényre nem), alattuk a felirat; az üzenetük felugró.
  const actions = (own) => (
    <>
      <div className="result-actions community-actions">
        <div className="result-action">
          <button type="button" className="primary round-btn" onClick={share} aria-label="Rejtvény másolása">
            <Icon src="/icons/Megosztas.png" size={20} className="icon-on-accent" />
          </button>
          <span>Rejtvény másolása</span>
        </div>
        {!own && (
          <div className="result-action">
            <button type="button" className="primary round-btn" onClick={openFeedback} aria-label="Visszajelzés a beküldőnek">
              <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="5.5" width="18" height="13" rx="2.2" />
                <path d="M3.8 7l8.2 6.2L20.2 7" />
              </svg>
            </button>
            <span>Visszajelzés</span>
          </div>
        )}
      </div>
      <div className={`toast ${toast ? 'show' : ''}`} role="status">
        {toast}
      </div>
      {fbOpen && (
        <div className="modal-overlay" onClick={() => !fbBusy && setFbOpen(false)}>
          <form className="modal-card feedback-modal" onClick={(e) => e.stopPropagation()} onSubmit={sendFeedback}>
            <h2>Visszajelzés</h2>
            <p className="feedback-modal-note">A beküldő értesítést kap róla a felhasználóneveddel, és a profiljában válaszolhat is rá.</p>
            <textarea
              value={fbText}
              onChange={(e) => setFbText(e.target.value.slice(0, 400))}
              maxLength={400}
              rows={5}
              autoFocus
              placeholder="Mi tetszett, vagy min javítanál?"
              aria-label="Visszajelzés szövege"
            />
            <div className="feedback-modal-count">{Array.from(fbText).length}/400</div>
            {fbErr && <p className="feedback-modal-err" role="alert">{fbErr}</p>}
            <div className="feedback-modal-btns">
              <button type="button" className="ghost" onClick={() => setFbOpen(false)} disabled={fbBusy}>
                Mégse
              </button>
              <button type="submit" className="primary" disabled={fbBusy || fbText.trim().length < 3}>
                {fbBusy ? 'Küldés…' : 'Küldés'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );

  // Törlés (az admin bármelyiket, a beküldő a sajátját), mindig visszakérdezéssel.
  async function remove() {
    const who = data?.isOwner ? 'a Titkosírásodat' : 'ezt a közösségi Titkosírást';
    if (!confirm(`Biztosan törlöd ${who}? Az értékelései és a reakciói is törlődnek, és nem vonható vissza.`)) return;
    const res = await fetch(`/api/community/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => null);
    if (res?.ok) onDeleted && onDeleted();
    else setMsg(res?.status === 403 ? 'Ehhez admin belépés kell: lépj be az admin felületen az admin jelszóval.' : 'Nem sikerült a törlés.');
  }

  if (error) return <div className="community-detail">{error}</div>;
  if (!data)
    return (
      <div className="community-detail">
        <div className="community-loading" role="status">
          <span className="loading-dots" aria-hidden="true"><i /><i /><i /></span>
          A Titkosírás betöltése…
        </div>
      </div>
    );
  // Vendég: csak előnézet (a rejtvény szövege, betűszáma, értékelése), megfejteni nem lehet.
  if (data.preview) {
    const pv = data.puzzle;
    return (
      <div className="community-detail">
        {!standalone && (
          <div className="topbar-sub player-sub">
            <span>{formatHuDay(pv.createdAt)}</span>
            {pv.submittedBy && <span className="submitted-by">Beküldte: {pv.submittedBy}</span>}
          </div>
        )}
        <div className="clue-box" style={{ marginBottom: 10 }}>
          <div className="clue-text">
            {pv.clue} <span className="clue-enum">{pv.enumeration}</span>
          </div>
        </div>
        <div className="community-rate community-rate-summary">
          {/* Egy sorban (mobilon tördelődhet): "Értékelés: ★★★★½ (4,5 átlag, 2 értékelés)" */}
          <div className="rate-line">
            <span className="community-rate-title">Értékelés:</span>
            <Stars value={data.avg || 0} size={20} />
            <span className="community-rate-sum">
              {data.avg != null ? `(${data.avg.toLocaleString('hu-HU')} átlag, ${data.ratingCount} értékelés)` : '(még nincs értékelése)'}
            </span>
          </div>
          <AuthPrompt callbackUrl={`/kozossegi/${id}`}>
            <p className="auth-prompt-text">A megfejtéshez jelentkezz be vagy regisztrálj!</p>
          </AuthPrompt>
        </div>
        {actions(false)}
        {msg && (
          <div className="feedback hint" style={{ marginLeft: 0, marginTop: 10 }}>
            {msg}
          </div>
        )}
      </div>
    );
  }

  const { puzzle, mine, presets, reactions } = data;
  const canRate = data.canRate && mine.solved;

  return (
    <div className="community-detail">
      <PuzzlePlayer puzzle={puzzle} initiallySolved={mine.solved} onSolved={handleSolved} dateLabel={formatHuDay(puzzle.createdAt)} note={promotedNote} hideMeta={standalone} />

      {/* Megfejtés előtt csak az átlagértékelés látszik a megoldó felület alatt, megfejtés után
          az értékelő rész a reakciókkal. */}
      {!mine.solved && (
        <div className="community-rate community-rate-summary">
          {/* Egy sorban (mobilon tördelődhet): "Értékelés: ★★★★½ (4,5 átlag, 2 értékelés)" */}
          <div className="rate-line">
            <span className="community-rate-title">Értékelés:</span>
            {/* Megfejtés előtt a csillagra nyomva figyelmeztetés jön (értékelni csak megfejtés után lehet). */}
            <button type="button" className="stars-locked" aria-label="Értékelés (csak megfejtés után)" onClick={() => setRateHint(true)}>
              <Stars value={data.avg || 0} size={20} />
            </button>
            <span className="community-rate-sum">
              {data.avg != null ? `(${data.avg.toLocaleString('hu-HU')} átlag, ${data.ratingCount} értékelés)` : '(még nincs értékelése)'}
            </span>
          </div>
          {rateHint && (
            <p className="community-rate-note" role="status">
              Fejtsd meg előbb, hogy értékelhesd a rejtvényt!
            </p>
          )}
        </div>
      )}
      {mine.solved && (
        <div className="community-rate">
          {/* Egy sorban (mobilon tördelődhet): "Értékeld! ★★★★★ (4,5 átlag, 2 értékelés)", a csillagok középen */}
          <div className="rate-line">
          <span className="community-rate-title">Értékeld!</span>
          <div className="star-input" role="group" aria-label="Értékelés csillagokkal">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                className={`star-btn${(mine.stars || 0) >= n ? ' on' : ''}`}
                aria-label={`${n} csillag`}
                aria-pressed={mine.stars === n}
                disabled={!canRate}
                onClick={() => rate({ stars: n })}
              >
                ★
              </button>
            ))}
          </div>
          <span className="community-rate-sum">
            {data.avg != null ? `(${data.avg.toLocaleString('hu-HU')} átlag, ${data.ratingCount} értékelés)` : '(még nincs értékelés - legyél te az első!)'}
          </span>
          </div>
          {/* Reakciók: ugyanaz a sor, mint a napi titkosírásoknál (ReactionBar). */}
          <ReactionBar presets={presets || []} counts={reactions || {}} mine={mine.reaction} disabled={!canRate} onReact={(k) => react(k)} />
          {!data.canRate && <p className="community-rate-note">Az értékeléshez erősítsd meg az e-mail-címedet.</p>}
        </div>
      )}

      {actions(!!data.isOwner)}

      {(isAdmin || data.isOwner) && (
        <div className="community-admin">
          <div className="community-rate-title">{isAdmin ? 'Admin' : 'A te Titkosírásod'}</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {isAdmin && (
              <button className="primary small" type="button" onClick={promote} disabled={puzzle.promoted}>
                {puzzle.promoted ? 'Már a fő listában' : '➕ Beemelés a fő listába'}
              </button>
            )}
            <button className="ghost small" type="button" onClick={remove}>
              Törlés
            </button>
          </div>
        </div>
      )}
      {msg && (
        <div className="feedback hint" style={{ marginLeft: 0, marginTop: 10 }}>
          {msg}
        </div>
      )}
    </div>
  );
}

function formatHuDay(iso) {
  try {
    return new Date(iso).toLocaleDateString('hu-HU', { year: 'numeric', month: '2-digit', day: '2-digit' });
  } catch {
    return '';
  }
}
