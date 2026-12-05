import crypto from 'node:crypto';
import { kv } from './kv';

// A napititkos YouTube-csatornájának összekapcsolása (Google OAuth 2, youtube.upload) és a token
// kezelése. A videókat (heti összefoglaló, tutorial) a GitHub Actions tölti fel Shortsként; a
// tokeneket csak a szerver tárolja (youtube:auth), a feltöltő a CRON_SECRET-tel kér belőle frisset.
// Fontos: amíg a Google API-projekt nem megy át a YouTube API auditon, az API-val feltöltött videók
// privátok maradnak (ezt a YouTube kényszeríti ki).
// Környezeti változók: YT_CLIENT_ID, YT_CLIENT_SECRET; YT_OAUTH_BASE csak teszthez.
export const YT_SCOPE = 'https://www.googleapis.com/auth/youtube.upload';
export const YT_AUTH_KEY = 'youtube:auth';
const STATE_TTL = 10 * 60;
const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const clientId = () => String(process.env.YT_CLIENT_ID || '').trim();
const clientSecret = () => String(process.env.YT_CLIENT_SECRET || '').trim();
const oauthBase = () => (process.env.YT_OAUTH_BASE || 'https://oauth2.googleapis.com').replace(/\/+$/, '');

export function youtubeConfigured() {
  return !!(clientId() && clientSecret());
}

export const ytRedirectUri = (siteUrl) => `${siteUrl}/api/youtube/callback`;

export class YouTubeError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

export async function ytStartAuthorize({ siteUrl, uid }) {
  const state = crypto.randomBytes(24).toString('base64url');
  await kv.set(`youtube:state:${state}`, { uid }, STATE_TTL);
  const q = new URLSearchParams({
    client_id: clientId(),
    redirect_uri: ytRedirectUri(siteUrl),
    response_type: 'code',
    scope: YT_SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return `${AUTHORIZE_URL}?${q}`;
}

export async function ytTakeState(state) {
  if (typeof state !== 'string' || !/^[\w-]{20,64}$/.test(state)) return null;
  return kv.take(`youtube:state:${state}`);
}

async function tokenRequest(params) {
  const res = await fetch(`${oauthBase()}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId(), client_secret: clientSecret(), ...params }),
    signal: AbortSignal.timeout(20000),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.error || !j.access_token) throw new YouTubeError(j.error_description || j.error || `HTTP ${res.status}`, j.error || 'http');
  return j;
}

function stored(j, prev = {}, now = Date.now()) {
  return {
    ...prev,
    scope: j.scope || prev.scope || '',
    accessToken: j.access_token,
    // A Google frissítéskor általában nem ad új frissítő tokent: a régi marad érvényben.
    refreshToken: j.refresh_token || prev.refreshToken,
    expiresAt: now + (Number(j.expires_in) || 0) * 1000,
    refreshedAt: new Date(now).toISOString(),
  };
}

export async function ytCompleteAuthorize({ code, siteUrl, uid }) {
  const j = await tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: ytRedirectUri(siteUrl) });
  if (!String(j.scope || '').split(' ').includes(YT_SCOPE)) throw new YouTubeError('A feltöltési jogosultság (youtube.upload) nincs megadva.', 'scope');
  if (!j.refresh_token) throw new YouTubeError('A Google nem adott frissítő tokent.', 'no-refresh');
  const st = stored(j, { connectedAt: new Date().toISOString(), connectedBy: uid });
  await kv.set(YT_AUTH_KEY, st);
  return st;
}

export async function ytFreshAccessToken({ minValidMs = 10 * 60 * 1000 } = {}) {
  const r = await kv.withLock(
    'youtube-refresh',
    async () => {
      const st = await kv.get(YT_AUTH_KEY);
      if (!st?.refreshToken) throw new YouTubeError('Nincs összekapcsolt YouTube-csatorna.', 'not-connected');
      if (st.accessToken && st.expiresAt - Date.now() > minValidMs) return st;
      const j = await tokenRequest({ grant_type: 'refresh_token', refresh_token: st.refreshToken }).catch(async (err) => {
        await kv.set(YT_AUTH_KEY, { ...st, lastError: err.message, lastErrorAt: new Date().toISOString() });
        throw err;
      });
      const next = stored(j, st);
      delete next.lastError;
      delete next.lastErrorAt;
      await kv.set(YT_AUTH_KEY, next);
      return next;
    },
    { ttlMs: 30000, waitMs: 25000 }
  );
  if (!r) throw new YouTubeError('A token megújítása foglalt, próbáld újra.', 'busy');
  return r.value;
}

export async function ytDisconnect() {
  const st = await kv.get(YT_AUTH_KEY);
  await kv.del(YT_AUTH_KEY);
  const token = st?.refreshToken || st?.accessToken;
  if (token) {
    try {
      await fetch(`${oauthBase()}/revoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token }),
        signal: AbortSignal.timeout(10000),
      });
    } catch {}
  }
}

export async function youtubeStatus() {
  const st = await kv.get(YT_AUTH_KEY);
  return {
    configured: youtubeConfigured(),
    connected: !!st?.refreshToken,
    connectedAt: st?.connectedAt || null,
    refreshedAt: st?.refreshedAt || null,
    lastError: st?.lastError || null,
  };
}
