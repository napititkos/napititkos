'use client';
import { useEffect, useState } from 'react';

// Admin - Videók: a heti összefoglaló videó egy helyen.
// - TikTok és YouTube összekapcsolása (a videót a GitHub Actions tölti fel; TikTokra piszkozatként).
// - A legutóbbi heti videó állapota platformonként, linkekkel.
// - A TikTokon közzétételkor bemásolandó szöveg (a zene kötelező forrásmegjelölésével).
const TT_ERRORS = {
  'nincs-beallitva': 'A TikTok-alkalmazás adatai (TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET) nincsenek beállítva a Vercelen.',
  allapot: 'Az összekapcsolás lejárt vagy érvénytelen. Indítsd újra.',
  jogosultsag: 'Az összekapcsolást ugyanazzal a bejelentkezett admin fiókkal kell befejezni, amelyikkel elindítottad.',
  elutasitva: 'A hozzáférést nem engedélyezted.',
  kod: 'Nem érkezett érvényes kód.',
  token: 'Nem érkezett token. Nézd meg, hogy az alkalmazás adatai és az átirányítási cím helyesek-e.',
  'jogosultsag-feltoltes': 'A videófeltöltési jogosultságot nem kapta meg az alkalmazás.',
  frissito: 'A Google nem adott tartós hozzáférést. Próbáld újra (a belépésnél fogadd el a hozzáférést).',
};
const NAMES = { fb: 'Facebook', ig: 'Instagram', tt: 'TikTok', yt: 'YouTube' };
const huDateTime = (s) => (s ? new Date(s).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest' }) : '');
const huDay = (d) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString('hu-HU', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }) : '');
const dot = (d) => `${d.replace(/-/g, '.')}.`;

function CopyBox({ text, label }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <textarea readOnly aria-label={label} value={text} rows={3} style={{ width: '100%', fontSize: 14 }} />
      <div style={{ marginTop: 6 }}>
        <button
          type="button"
          className="primary small"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {}
          }}
        >
          {copied ? 'Kimásolva' : 'Szöveg másolása'}
        </button>
      </div>
    </>
  );
}

// A TikTok által visszaadott állapot magyarul (a piszkozat a fiók postafiókjába kerül-e).
const TT_STATUS = {
  PROCESSING_UPLOAD: 'a TikTok még feldolgozza a feltöltést (ha órák óta ez áll, a feltöltés elakadt: engedélyezd az újrapróbálást)',
  PROCESSING_DOWNLOAD: 'a TikTok még letölti a videót',
  SEND_TO_USER_INBOX: 'megérkezett a fiók postafiókjába: a TikTok alkalmazásban a Beérkezett üzenetek / Rendszerértesítések között, vagy a profilodon a piszkozatok között keresd',
  PUBLISH_COMPLETE: 'közzé van téve',
  FAILED: 'nem sikerült',
};

// TikTok: állapot lekérdezése és újrapróbálás (ha a piszkozat nem jött meg)
function TikTokCheck({ id, kind, onRetry, busy }) {
  const [res, setRes] = useState(null);
  const [checking, setChecking] = useState(false);
  async function check() {
    setChecking(true);
    const r = await fetch('/api/admin/videos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'tt-status', id }) }).catch(() => null);
    setRes(r ? await r.json().catch(() => ({ ok: false })) : { ok: false });
    setChecking(false);
  }
  return (
    <>
      {' '}
      <button type="button" className="ghost small" disabled={checking || busy} onClick={check}>
        {checking ? 'Lekérdezés…' : 'Állapot a TikTokon'}
      </button>{' '}
      <button type="button" className="ghost small" disabled={busy} onClick={() => onRetry(kind)}>
        Újra feltölti
      </button>
      {res && (
        <div className="mini-muted" style={{ fontSize: 13 }} role="status">
          {res.ok
            ? `TikTok: ${TT_STATUS[res.status] || res.status || 'ismeretlen állapot'}${res.failReason ? ` (ok: ${res.failReason})` : ''}.`
            : `A TikTok nem adott állapotot: ${res.error || 'hiba'}${res.message ? ` (${res.message})` : ''}.`}
        </div>
      )}
    </>
  );
}

function PlatformList({ status, onUnlock, busy, kind, onTtRetry }) {
  return (
    <ul style={{ margin: '6px 0 10px', paddingLeft: 20, fontSize: 14, lineHeight: 1.7 }}>
      {Object.entries(NAMES).map(([p, name]) => {
        const s = status?.[p];
        return (
          <li key={p}>
            <b>{name}:</b>{' '}
            {s?.id ? (
              <>
                {p === 'tt' ? 'piszkozat feltöltve' : 'kiment'} ({huDateTime(s.postedAt)})
                {p === 'tt' && <TikTokCheck id={s.id} kind={kind} busy={busy} onRetry={onTtRetry} />}
                {s.url && (
                  <>
                    {' · '}
                    <a className="mail-link" href={s.url} target="_blank" rel="noopener noreferrer">
                      megnyitás
                    </a>
                  </>
                )}
              </>
            ) : s?.lockedAt ? (
              <>
                <span className="mini-muted">feltöltés elkezdve ({huDateTime(s.lockedAt)}), kész-jelzés nincs</span>{' '}
                <button type="button" className="ghost small" disabled={busy} onClick={() => onUnlock(p)}>Újrapróbálható</button>
              </>
            ) : (
              <span className="mini-muted">még nem</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// Figyelmeztetés, ha a videó a várható időpont után 45 perccel sem ment ki (a GitHub késik vagy kihagyta).
function Late({ late, dueAt, workflow }) {
  if (!late?.length) return null;
  return (
    <div className="feedback hint" role="status" style={{ marginLeft: 0, margin: '8px 0' }}>
      Késik: {late.map((p) => NAMES[p]).join(', ')} (várható indulás: {huDateTime(dueAt)}). Ha a GitHub Actions fülön nincs
      futó „{workflow}”, indítsd el kézzel (dry_run nélkül); duplán nem posztol.
    </div>
  );
}

function Connection({ title, st, connectHref, onDisconnect, busy, note, children }) {
  return (
    <div className="card">
      <b>{title}</b>
      {!st.configured ? (
        <p className="mini-muted" style={{ fontSize: 14 }}>
          Még nincs beállítva. Átirányítási cím: <code>{st.redirectUri}</code>
        </p>
      ) : st.connected ? (
        <>
          <p style={{ margin: '6px 0' }}>
            Összekapcsolva{st.displayName ? <>: <b>{st.displayName}</b></> : ''} · {huDateTime(st.connectedAt)}
          </p>
          {note && <p className="mini-muted" style={{ fontSize: 13, margin: '0 0 10px' }}>{note}</p>}
          {st.lastError && <div className="feedback hint" style={{ marginLeft: 0, marginBottom: 10 }}>Utolsó hiba: {st.lastError}. Ha ismétlődik, kapcsold össze újra.</div>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="ghost small" onClick={() => (window.location.href = connectHref)}>Újra összekapcsolás</button>
            <button type="button" className="ghost small" disabled={busy} onClick={onDisconnect}>Leválasztás</button>
          </div>
        </>
      ) : (
        <>
          {children}
          <button type="button" className="primary small" onClick={() => (window.location.href = connectHref)}>{title} összekapcsolása</button>
        </>
      )}
    </div>
  );
}

export default function AdminVideos() {
  const [state, setState] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () =>
    fetch('/api/admin/videos', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setState(d))
      .catch(() => {});
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('ok')) setMsg({ ok: true, text: 'A TikTok-fiók össze van kapcsolva.' });
    else if (q.get('hiba')) setMsg({ ok: false, text: `TikTok: ${TT_ERRORS[q.get('hiba')] || 'Az összekapcsolás nem sikerült.'}` });
    else if (q.get('yt_ok')) setMsg({ ok: true, text: 'A YouTube-csatorna össze van kapcsolva.' });
    else if (q.get('yt_hiba')) setMsg({ ok: false, text: `YouTube: ${TT_ERRORS[q.get('yt_hiba')] || 'Az összekapcsolás nem sikerült.'}` });
    if (q.toString()) window.history.replaceState(null, '', window.location.pathname);
    load();
  }, []);

  async function disconnectPlatform(platform) {
    if (!confirm(`Biztosan leválasztod: ${NAMES[platform]}? A videók ezután nem kerülnek fel oda.`)) return;
    setBusy(true);
    const r = await fetch('/api/admin/videos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'disconnect', platform }) });
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: `${NAMES[platform]} leválasztva.` } : { ok: false, text: 'Nem sikerült leválasztani.' });
    load();
  }

  // bizonytalan feltöltés újrapróbálhatóvá tétele (csak ha a poszt tényleg nem ment ki)
  async function unlock(kind, platform) {
    if (!confirm(`${NAMES[platform]}: egy futás elkezdte a feltöltést, de nem jelezte, hogy kiment. Csak akkor engedélyezd az újrapróbálást, ha megnézted, és a poszt tényleg nincs fent (különben duplán megy ki). Engedélyezed?`)) return;
    setBusy(true);
    const r = await fetch('/api/admin/videos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'unlock', kind, platform }) });
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: `${NAMES[platform]}: a következő futás újrapróbálja. Indítsd el kézzel a GitHub Actions fülön.` } : { ok: false, text: 'Nem sikerült.' });
    load();
  }

  // TikTok: a kész-jelzés törlése, hogy a következő futás újra feltöltse
  async function ttRetry(kind) {
    if (!confirm('TikTok: a következő futás újra feltölti a videót piszkozatként. Csak akkor kérd, ha a piszkozat nem jött meg (különben kétszer lesz meg). Mehet?')) return;
    setBusy(true);
    const r = await fetch('/api/admin/videos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'tt-retry', kind }) });
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: 'TikTok: a következő futás újra feltölti. Indítsd el kézzel a GitHub Actions fülön (dry_run nélkül).' } : { ok: false, text: 'Nem sikerült.' });
    load();
  }

  if (!state) return <div className="card">Betöltés…</div>;
  const { week } = state;
  return (
    <>
      {msg && <div className={`feedback ${msg.ok ? 'good' : 'hint'}`} style={{ marginLeft: 0, marginBottom: 10 }}>{msg.text}</div>}
      <Connection title="TikTok" st={state.tiktok} connectHref="/api/admin/tiktok/connect" busy={busy} onDisconnect={() => disconnectPlatform('tt')}>
        <p className="mini-muted" style={{ fontSize: 14, margin: '6px 0 10px' }}>
          A videók piszkozatként érkeznek a fiók TikTok-postafiókjába; a közzététel az alkalmazásban történik.
        </p>
      </Connection>
      <Connection
        title="YouTube"
        st={state.youtube}
        connectHref="/api/admin/youtube/connect"
        busy={busy}
        onDisconnect={() => disconnectPlatform('yt')}
        note="Amíg a Google API-projekt nem megy át a YouTube auditon, a feltöltött videók privátok; a YouTube Studióban nyilvánossá teheted őket."
      >
        <p className="mini-muted" style={{ fontSize: 14, margin: '6px 0 10px' }}>
          A videók Shortsként kerülnek fel. Amíg a Google API-projekt nem megy át a YouTube auditon, a feltöltött videók privátok maradnak.
        </p>
      </Connection>

      {/* felül a napi, alatta a heti videó */}
      {state.daily && (
        <div className="card">
          <b>Napi Titkosírás videó ({dot(state.daily.date)})</b>
          <p className="mini-muted" style={{ fontSize: 13, margin: '4px 0 0' }}>Naponta reggel 8 és 9 óra között készül.{state.daily.music ? ` Zene: ${state.daily.music}` : ''}</p>
          <Late late={state.daily.late} dueAt={state.daily.dueAt} workflow="Napi Titkosírás videó" />
          <PlatformList status={state.daily.status} busy={busy} onUnlock={(p) => unlock('daily', p)} kind="daily" onTtRetry={ttRetry} />
          {state.daily.status?.tt?.id && <p style={{ fontSize: 14, margin: '0 0 6px' }}>TikTok: nyisd meg az alkalmazásban az értesítést, másold be a szöveget, és tedd közzé.</p>}
          {state.daily.caption && <CopyBox text={state.daily.caption} label="A napi TikTok-poszt szövege" />}
        </div>
      )}

      <div className="card">
        <b>Heti összefoglaló ({dot(week.from)}-{dot(week.to)})</b>
        <p className="mini-muted" style={{ fontSize: 13, margin: '4px 0 0' }}>Minden hétfőn délután készül.{week.music ? ` Zene: ${week.music}` : ''}</p>
        <Late late={week.late} dueAt={week.dueAt} workflow="Heti videó" />
        <PlatformList status={week.status} busy={busy} onUnlock={(p) => unlock('week', p)} kind="week" onTtRetry={ttRetry} />
        {week.status?.tt?.id && <p style={{ fontSize: 14, margin: '0 0 6px' }}>TikTok: nyisd meg az alkalmazásban az értesítést, másold be a szöveget, és tedd közzé.</p>}
        <CopyBox text={week.caption} label="A heti TikTok-poszt szövege" />
      </div>

    </>
  );
}
