import crypto from 'node:crypto';
import { kv } from './kv';

// A napititkos TikTok-fiókjának összekapcsolása (Login Kit, OAuth 2) és a token kezelése. A heti
// videót a GitHub Actions piszkozatként tölti fel a fiók TikTok-postafiókjába (video.upload,
// "inbox"), a közzététel az alkalmazásban, kézzel történik. A tokeneket csak a szerver tárolja
// (tiktok:auth), a renderelő a CRON_SECRET-tel kér belőle frisset.
// Környezeti változók: TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET; TIKTOK_API_BASE csak teszthez.
export const TIKTOK_SCOPES = 'user.info.basic,video.upload';
export const AUTH_KEY = 'tiktok:auth';
const STATE_TTL = 10 * 60;
const AUTHORIZE_URL = 'https://www.tiktok.com/v2/auth/authorize/';
// A kulcsokat levágjuk: egy bemásoláskor ottmaradt szóköz vagy sortörés miatt a TikTok
// „client_key” hibával utasítaná el a belépést.
const clientKey = () => String(process.env.TIKTOK_CLIENT_KEY || '').trim();
const clientSecret = () => String(process.env.TIKTOK_CLIENT_SECRET || '').trim();
const apiBase = () => (process.env.TIKTOK_API_BASE || 'https://open.tiktokapis.com').replace(/\/+$/, '');

export function tiktokConfigured() {
  return !!(clientKey() && clientSecret());
}

export const redirectUri = (siteUrl) => `${siteUrl}/api/tiktok/callback`;

export class TikTokError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

// A belépési cím; az állapot (state) egyszer használható, az indító admin fiókhoz kötve.
export async function startAuthorize({ siteUrl, uid }) {
  const state = crypto.randomBytes(24).toString('base64url');
  await kv.set(`tiktok:state:${state}`, { uid }, STATE_TTL);
  const q = new URLSearchParams({ client_key: clientKey(), scope: TIKTOK_SCOPES, response_type: 'code', redirect_uri: redirectUri(siteUrl), state });
  return `${AUTHORIZE_URL}?${q}`;
}

export async function takeState(state) {
  if (typeof state !== 'string' || !/^[\w-]{20,64}$/.test(state)) return null;
  return kv.take(`tiktok:state:${state}`);
}

async function tokenRequest(params) {
  const res = await fetch(`${apiBase()}/v2/oauth/token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Cache-Control': 'no-cache' },
    body: new URLSearchParams({ client_key: clientKey(), client_secret: clientSecret(), ...params }),
    signal: AbortSignal.timeout(20000),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.error || !j.access_token) throw new TikTokError(j.error_description || j.error || `HTTP ${res.status}`, j.error || 'http');
  return j;
}

function stored(j, prev = {}, now = Date.now()) {
  return {
    ...prev,
    openId: j.open_id || prev.openId || '',
    scope: j.scope || prev.scope || '',
    accessToken: j.access_token,
    refreshToken: j.refresh_token || prev.refreshToken,
    expiresAt: now + (Number(j.expires_in) || 0) * 1000,
    refreshExpiresAt: j.refresh_expires_in ? now + Number(j.refresh_expires_in) * 1000 : prev.refreshExpiresAt || 0,
    refreshedAt: new Date(now).toISOString(),
  };
}

async function userName(accessToken) {
  try {
    const res = await fetch(`${apiBase()}/v2/user/info/?fields=open_id,display_name`, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(10000) });
    const j = await res.json().catch(() => ({}));
    return String(j?.data?.user?.display_name || '').slice(0, 80);
  } catch {
    return '';
  }
}

export async function completeAuthorize({ code, siteUrl, uid }) {
  const j = await tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: redirectUri(siteUrl) });
  if (!String(j.scope || '').split(',').includes('video.upload')) throw new TikTokError('A video.upload jogosultság nincs megadva.', 'scope');
  const st = stored(j, { connectedAt: new Date().toISOString(), connectedBy: uid });
  st.displayName = await userName(st.accessToken);
  await kv.set(AUTH_KEY, st);
  return st;
}

// Friss hozzáférési token (szükség esetén megújítva; a frissítő token is cserélődhet, ezért
// mindig elmentjük). Egyszerre csak egy megújítás fut.
export async function freshAccessToken({ minValidMs = 30 * 60 * 1000 } = {}) {
  const r = await kv.withLock(
    'tiktok-refresh',
    async () => {
      const st = await kv.get(AUTH_KEY);
      if (!st?.refreshToken) throw new TikTokError('Nincs összekapcsolt TikTok-fiók.', 'not-connected');
      if (st.accessToken && st.expiresAt - Date.now() > minValidMs) return st;
      const j = await tokenRequest({ grant_type: 'refresh_token', refresh_token: st.refreshToken }).catch(async (err) => {
        await kv.set(AUTH_KEY, { ...st, lastError: err.message, lastErrorAt: new Date().toISOString() });
        throw err;
      });
      const next = stored(j, st);
      delete next.lastError;
      delete next.lastErrorAt;
      await kv.set(AUTH_KEY, next);
      return next;
    },
    { ttlMs: 30000, waitMs: 25000 }
  );
  if (!r) throw new TikTokError('A token megújítása foglalt, próbáld újra.', 'busy');
  return r.value;
}

export async function disconnect() {
  const st = await kv.get(AUTH_KEY);
  await kv.del(AUTH_KEY);
  if (st?.accessToken && tiktokConfigured()) {
    try {
      await fetch(`${apiBase()}/v2/oauth/revoke/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_key: clientKey(), client_secret: clientSecret(), token: st.accessToken }),
        signal: AbortSignal.timeout(10000),
      });
    } catch {}
  }
}

// Az admin felületnek: tokenek nélkül.
export async function tiktokStatus() {
  const st = await kv.get(AUTH_KEY);
  return {
    configured: tiktokConfigured(),
    connected: !!st?.refreshToken,
    displayName: st?.displayName || '',
    connectedAt: st?.connectedAt || null,
    refreshedAt: st?.refreshedAt || null,
    refreshExpiresAt: st?.refreshExpiresAt ? new Date(st.refreshExpiresAt).toISOString() : null,
    lastError: st?.lastError || null,
  };
}
