'use client';
import { useEffect, useState } from 'react';

// Admin – TikTok: a napititkos TikTok-fiókjának összekapcsolása (a heti összesítő videó minden
// hétfőn piszkozatként érkezik a fiók TikTok-postafiókjába), és a közzétételhez bemásolandó szöveg.
const ERRORS = {
  'nincs-beallitva': 'A TikTok-alkalmazás adatai (TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET) nincsenek beállítva a Vercelen.',
  allapot: 'Az összekapcsolás lejárt vagy érvénytelen. Indítsd újra.',
  jogosultsag: 'Az összekapcsolást ugyanazzal a bejelentkezett admin fiókkal kell befejezni, amelyikkel elindítottad.',
  elutasitva: 'A TikTokon nem engedélyezted a hozzáférést.',
  kod: 'A TikTok nem küldött érvényes kódot.',
  token: 'A TikTok nem adott tokent. Nézd meg, hogy az alkalmazás adatai és az átirányítási cím helyesek-e.',
  'jogosultsag-feltoltes': 'A videófeltöltési jogosultságot (video.upload) nem kapta meg az alkalmazás.',
};
const huDateTime = (s) => (s ? new Date(s).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest' }) : '');
const dot = (d) => `${d.replace(/-/g, '.')}.`;

export default function AdminTiktok() {
  const [state, setState] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = () =>
    fetch('/api/admin/tiktok', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setState(d))
      .catch(() => {});
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('ok')) setMsg({ ok: true, text: 'A TikTok-fiók össze van kapcsolva.' });
    else if (q.get('hiba')) setMsg({ ok: false, text: ERRORS[q.get('hiba')] || 'Az összekapcsolás nem sikerült.' });
    if (q.toString()) window.history.replaceState(null, '', window.location.pathname);
    load();
  }, []);

  // A gombstílus <button> elemekre vonatkozik; az indítás teljes oldalas navigáció (átirányítás a TikTokra).
  const connect = () => {
    window.location.href = '/api/admin/tiktok/connect';
  };
  async function disconnectTiktok() {
    if (!confirm('Biztosan leválasztod a TikTok-fiókot? A heti videó ezután nem kerül fel a TikTokra.')) return;
    setBusy(true);
    const r = await fetch('/api/admin/tiktok', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'disconnect' }) });
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: 'A TikTok-fiók leválasztva.' } : { ok: false, text: 'Nem sikerült leválasztani.' });
    load();
  }
  async function copyCaption() {
    try {
      await navigator.clipboard.writeText(state.week.caption);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  if (!state) return <div className="card">Betöltés…</div>;
  return (
    <>
      <div className="card">
        <b>TikTok-fiók</b>
        {msg && <div className={`feedback ${msg.ok ? 'good' : 'hint'}`} style={{ marginLeft: 0, margin: '8px 0' }}>{msg.text}</div>}
        {!state.configured ? (
          <p className="mini-muted" style={{ fontSize: 14 }}>
            A TikTok-alkalmazás még nincs beállítva: a Vercelen add meg a TIKTOK_CLIENT_KEY és TIKTOK_CLIENT_SECRET értékét. Átirányítási cím (Redirect URI) a TikTok fejlesztői oldalán: <code>{state.redirectUri}</code>
          </p>
        ) : state.connected ? (
          <>
            <p style={{ margin: '6px 0' }}>
              Összekapcsolva{state.displayName ? <>: <b>{state.displayName}</b></> : ''} · {huDateTime(state.connectedAt)}
            </p>
            <p className="mini-muted" style={{ fontSize: 13, margin: '4px 0 10px' }}>
              Utolsó tokenfrissítés: {huDateTime(state.refreshedAt)}
              {state.refreshExpiresAt ? <> · újra össze kell kapcsolni legkésőbb: {huDateTime(state.refreshExpiresAt)} (a heti futás meghosszabbítja)</> : null}
            </p>
            {state.lastError && <div className="feedback hint" style={{ marginLeft: 0, marginBottom: 10 }}>Utolsó hiba: {state.lastError}. Ha ismétlődik, kapcsold össze újra.</div>}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="ghost small" onClick={connect}>Újra összekapcsolás</button>
              <button type="button" className="ghost small" disabled={busy} onClick={disconnectTiktok}>Leválasztás</button>
            </div>
          </>
        ) : (
          <>
            <p className="mini-muted" style={{ fontSize: 14, margin: '6px 0 10px' }}>
              Kapcsold össze a napititkos TikTok-fiókját: a heti összesítő videó ezután minden hétfőn piszkozatként érkezik a fiók TikTok-postafiókjába, ahonnan az alkalmazásban teheted közzé.
            </p>
            <button type="button" className="primary small" onClick={connect}>TikTok összekapcsolása</button>
          </>
        )}
      </div>
      <div className="card">
        <b>A heti videó ({dot(state.week.from)}–{dot(state.week.to)})</b>
        <p className="mini-muted" style={{ fontSize: 13, margin: '4px 0 10px' }}>
          {state.week.uploadedAt
            ? `Piszkozatként feltöltve: ${huDateTime(state.week.uploadedAt)}. Nyisd meg a TikTok értesítését, másold be a szöveget, és tedd közzé (a zenét ott le is cserélheted).`
            : 'Még nincs feltöltve (hétfő délután készül).'}
        </p>
        <textarea readOnly aria-label="A TikTok-poszt szövege" value={state.week.caption} rows={4} style={{ width: "100%", fontSize: 14 }} />
        <div style={{ marginTop: 8 }}>
          <button type="button" className="primary small" onClick={copyCaption}>{copied ? 'Kimásolva' : 'Szöveg másolása'}</button>
        </div>
      </div>
    </>
  );
}
