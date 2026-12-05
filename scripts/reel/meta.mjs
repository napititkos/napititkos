// Videó feltöltése Facebook Reelsbe (oldal) és Instagram Reelsbe a Meta Graph API-val, közvetlen
// (bináris) feltöltéssel, így a videónak nem kell nyilvános címen elérhetőnek lennie.
// - Facebook: /{oldal}/video_reels (start → feltöltés a rupload címre → finish, PUBLISHED).
// - Instagram: /{ig-user}/media (media_type=REELS, upload_type=resumable) → feltöltés → a
//   feldolgozás megvárása (status_code: FINISHED) → /media_publish.
// A token fejlécben megy (soha nem URL-ben), és csak a Meta (vagy a teszteknél a megadott hamis
// Graph szerver) címére.
import fs from 'node:fs';

export const DEFAULT_GRAPH_VERSION = 'v24.0';
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

export class MetaError extends Error {}

export function metaClient({ token, graphBase, fetchImpl = fetch, sleep = sleepMs } = {}) {
  const base = (graphBase || `https://graph.facebook.com/${DEFAULT_GRAPH_VERSION}`).replace(/\/+$/, '');
  const baseHost = new URL(base).host;

  async function json(res) {
    const j = await res.json().catch(() => ({}));
    if (!res.ok || j.error) throw new MetaError(j.error?.message || `HTTP ${res.status}`);
    return j;
  }

  async function graph(path, params = {}, method = 'POST') {
    const qs = method === 'GET' ? `?${new URLSearchParams(params)}` : '';
    const res = await fetchImpl(`${base}/${path}${qs}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
      body: method === 'POST' ? new URLSearchParams(params) : undefined,
      signal: AbortSignal.timeout(60000),
    });
    return json(res);
  }

  // A feltöltési cím csak a Meta saját (facebook.com) címe lehet, vagy (tesztben) a Graph szerveré.
  function uploadAllowed(url) {
    try {
      const u = new URL(url);
      return (u.protocol === 'https:' && (u.host === 'rupload.facebook.com' || u.host.endsWith('.facebook.com'))) || u.host === baseHost;
    } catch {
      return false;
    }
  }

  async function upload(url, file) {
    if (!uploadAllowed(url)) throw new MetaError(`Nem engedélyezett feltöltési cím: ${url}`);
    const data = fs.readFileSync(file);
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { Authorization: `OAuth ${token}`, offset: '0', file_size: String(data.length), 'Content-Type': 'application/octet-stream' },
      body: data,
      signal: AbortSignal.timeout(300000),
    });
    return json(res);
  }

  async function facebookReel({ pageId, file, description }) {
    const start = await graph(`${pageId}/video_reels`, { upload_phase: 'start' });
    if (!start.video_id) throw new MetaError('Facebook: nincs video_id');
    const url = start.upload_url || `https://rupload.facebook.com/video-upload/${DEFAULT_GRAPH_VERSION}/${start.video_id}`;
    const up = await upload(url, file);
    if (up.success === false) throw new MetaError('Facebook: a feltöltés nem sikerült');
    const fin = await graph(`${pageId}/video_reels`, { upload_phase: 'finish', video_id: start.video_id, video_state: 'PUBLISHED', description });
    if (fin.success === false) throw new MetaError('Facebook: a közzététel nem sikerült');
    return start.video_id;
  }

  async function comment(objectId, message) {
    return graph(`${objectId}/comments`, { message });
  }

  async function instagramReel({ igUserId, file, caption, pollMs = 5000, maxPolls = 72 }) {
    const c = await graph(`${igUserId}/media`, { media_type: 'REELS', upload_type: 'resumable', caption, share_to_feed: 'true' });
    if (!c.id) throw new MetaError('Instagram: nincs konténer');
    await upload(c.uri || `https://rupload.facebook.com/ig-api-upload/${DEFAULT_GRAPH_VERSION}/${c.id}`, file);
    // A videó feldolgozása perceket is igénybe vehet.
    for (let i = 0; ; i++) {
      const s = await graph(c.id, { fields: 'status_code,status' }, 'GET');
      if (s.status_code === 'FINISHED') break;
      if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new MetaError(`Instagram konténer: ${s.status_code} ${s.status || ''}`.trim());
      if (i >= maxPolls) throw new MetaError('Instagram: a videó feldolgozása túl sokáig tart');
      await sleep(pollMs);
    }
    const p = await graph(`${igUserId}/media_publish`, { creation_id: c.id });
    if (!p.id) throw new MetaError('Instagram: a közzététel nem adott azonosítót');
    return p.id;
  }

  // Az Instagram-poszt nyilvános linkje (az admin felületen a kitűzéshez).
  async function permalink(mediaId) {
    try {
      const j = await graph(mediaId, { fields: 'permalink' }, 'GET');
      return typeof j.permalink === 'string' ? j.permalink : null;
    } catch {
      return null;
    }
  }

  return { graph, upload, uploadAllowed, facebookReel, instagramReel, comment, permalink };
}
