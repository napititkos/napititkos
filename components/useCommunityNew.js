'use client';
import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';

// Van-e új közösségi titkosírás (amit a játékos még nem látott és nem fejtett meg; a sajátja nem
// számít). Bejelentkezve a szerver tudja, meddig látta a listát; vendégként ez az eszköz. Egy
// oldalon a több gomb (főoldal, játékok alja) egyetlen lekérést használ.
let cache = null; // { key, p }
function load(key) {
  if (cache?.key === key) return cache.p;
  const p =
    key === 'auth'
      ? fetch('/api/community/seen', { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => !!d && (d.newCount ?? (d.latestAt > d.seenAt ? 1 : 0)) > 0)
          .catch(() => false)
      : fetch('/api/community/count')
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (!d?.latestAt) return false;
            let seen = 0;
            try {
              seen = Number(localStorage.getItem('community-seen-at')) || 0;
            } catch {}
            return d.latestAt > seen;
          })
          .catch(() => false);
  cache = { key, p };
  return p;
}

export default function useCommunityNew() {
  const { status } = useSession();
  const [isNew, setNew] = useState(false);
  useEffect(() => {
    if (status === 'loading') return;
    let on = true;
    load(status === 'authenticated' ? 'auth' : 'guest').then((v) => on && setNew(v));
    return () => {
      on = false;
    };
  }, [status]);
  return isNew;
}
