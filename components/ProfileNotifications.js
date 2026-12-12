'use client';
import { useEffect, useState } from 'react';

// A profil oldalon: a személyes értesítések (pl. visszajelzés a közösségi titkosírásodhoz,
// értékelés, elfogadott beküldés). Megnyitva látottnak számítanak: a fejléc profil gombján a
// pötty eltűnik. Ha nincs értesítés, a doboz sem látszik.
export const PROFILE_NOTIF_SEEN = 'profile_notifications_seen_v1';

function formatTs(ts) {
  try {
    return new Date(ts).toLocaleString('hu-HU', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function ProfileNotifications() {
  const [items, setItems] = useState(null);
  const [seenBefore, setSeenBefore] = useState(Infinity);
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
              <div className="profile-notif-time">
                {(n.ts || 0) > seenBefore && <span className="notif-new-dot" role="img" aria-label="új" />}
                {formatTs(n.ts)}
              </div>
              <div className="profile-notif-text">{n.text}</div>
              {n.href && (
                <a className="profile-notif-link" href={n.href}>
                  Megnézem →
                </a>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
