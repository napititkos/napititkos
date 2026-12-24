'use client';
import { agoHu } from '../lib/relTime';
import { useEffect, useState } from 'react';

// A profil oldalon: a személyes értesítések (pl. visszajelzés a közösségi Titkosírásodhoz,
// értékelés, elfogadott beküldés). Megnyitva látottnak számítanak: a fejléc profil gombján a
// pötty eltűnik. A visszajelzésekre (és a válaszokra) a „Válasz” gombbal lehet válaszolni: a küldő
// személyes értesítésként kapja meg. Ha nincs értesítés, a doboz sem látszik. 1 hónap után
// az értesítések maguktól eltűnnek.
export const PROFILE_NOTIF_SEEN = 'profile_notifications_seen_v1';

// Az értesítés ideje: mennyi ideje ment ki (x perce, x órája, x napja); a pontos idő a buborékban
// az egér alatt (title) látszik.
function formatTs(ts) {
  return agoHu(ts);
}
function fullTs(ts) {
  try {
    return new Date(ts).toLocaleString('hu-HU', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function ReplyBox({ n, onDone }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function send(e) {
    e.preventDefault();
    if (!text.trim()) return setErr('Írj valamit a válaszba.');
    setBusy(true);
    const res = await fetch('/api/notifications/reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: n.id, text: text.trim() }),
    }).catch(() => null);
    const out = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (res?.ok) onDone(true);
    else setErr(res?.status === 429 ? 'Most túl sok választ küldtél, próbáld később.' : out.message || 'Nem sikerült elküldeni.');
  }
  return (
    <form className="profile-notif-reply" onSubmit={send}>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, 400))}
        maxLength={400}
        rows={3}
        autoFocus
        placeholder={n.fromName ? `Válasz neki: ${n.fromName}` : 'Válaszod'}
        aria-label={n.fromName ? `Válasz neki: ${n.fromName}` : 'Válaszod'}
      />
      <div className="feedback-modal-count">{Array.from(text).length}/400</div>
      {err && (
        <p className="feedback-modal-err" role="alert">
          {err}
        </p>
      )}
      <div className="feedback-modal-btns">
        <button type="button" className="ghost small" onClick={() => onDone(false)} disabled={busy}>
          Mégse
        </button>
        <button type="submit" className="primary small" disabled={busy || !text.trim()}>
          {busy ? 'Küldés…' : 'Küldés'}
        </button>
      </div>
    </form>
  );
}

export default function ProfileNotifications() {
  const [items, setItems] = useState(null);
  const [seenBefore, setSeenBefore] = useState(Infinity);
  const [replying, setReplying] = useState(null);
  const [sent, setSent] = useState({});
  useEffect(() => {
    fetch('/api/notifications/mine', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { notifications: [] }))
      .then((d) => {
        const list = d.notifications || [];
        setItems(list);
        let prev = 0;
        try {
          prev = Number(localStorage.getItem(PROFILE_NOTIF_SEEN)) || 0;
          const newest = list.reduce((mx, n) => Math.max(mx, n.ts || 0), 0);
          if (newest > prev) localStorage.setItem(PROFILE_NOTIF_SEEN, String(newest));
        } catch {}
        setSeenBefore(prev);
        window.dispatchEvent(new Event('profile-notif-seen'));
      })
      .catch(() => setItems([]));
  }, []);
  if (!items || !items.length) return null;
  return (
    <div className="card profile-notifs">
      <div className="help-block" style={{ marginBottom: 0 }}>
        <h3>Értesítéseim</h3>
        <ul className="profile-notif-list">
          {items.map((n) => (
            <li key={n.id} className={`profile-notif${(n.ts || 0) > seenBefore ? ' is-new' : ''}`}>
              <div className="profile-notif-time" title={fullTs(n.ts)}>
                {(n.ts || 0) > seenBefore && <span className="notif-new-dot" role="img" aria-label="új" />}
                {formatTs(n.ts)}
              </div>
              <div className="profile-notif-text">{n.text}</div>
              <div className="profile-notif-actions">
                {n.href && (
                  <a className="profile-notif-link" href={n.href}>
                    Megnézem →
                  </a>
                )}
                {n.canReply && replying !== n.id && (
                  <button type="button" className="ghost small" onClick={() => setReplying(n.id)}>
                    {sent[n.id] ? 'Újabb válasz' : 'Válasz'}
                  </button>
                )}
                {sent[n.id] && replying !== n.id && <span className="profile-notif-sent">Válasz elküldve ✓</span>}
              </div>
              {replying === n.id && (
                <ReplyBox
                  n={n}
                  onDone={(ok) => {
                    setReplying(null);
                    if (ok) setSent((s) => ({ ...s, [n.id]: true }));
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
