// Videó feltöltése Facebook Reelsbe (oldal) és Instagram Reelsbe a Meta Graph API-val, közvetlen
// (bináris) feltöltéssel, így a videónak nem kell nyilvános címen elérhetőnek lennie.
// - Facebook: /{oldal}/video_reels (start → feltöltés a rupload címre → borítókép → finish, PUBLISHED).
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
    // a Graph API "error", a feltöltő (rupload) "debug_info" mezőben adja a hiba okát
    if (!res.ok || j.error) {
      const err = new MetaError(j.error?.message || j.debug_info?.message || `HTTP ${res.status}`);
      err.status = res.status;
      err.type = j.debug_info?.type || null;
      throw err;
    }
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

  // A feltöltő (rupload) egy friss konténerbe az első kérésre gyakran ProcessingFailedError-t ad,
  // ugyanoda újraküldve viszont sikerül (a Meta útmutatója is újrafeltöltést javasol): legfeljebb
  // háromszor próbálja, 5 mp szünettel. Más hibánál nem próbálja újra.
  async function uploadRetry(url, file, tries = 3) {
    for (let i = 1; ; i++) {
      try {
        return await upload(url, file);
      } catch (err) {
        const again = err.type === 'ProcessingFailedError' || err.status >= 500;
        if (!again || i >= tries) throw err;
        await sleep(5000);
      }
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

  // Saját borítókép (PNG/JPG) egy videóhoz: /{videó}/thumbnails, elsődlegesként.
  async function thumbnail(videoId, imageFile) {
    const fd = new FormData();
    fd.append('is_preferred', 'true');
    fd.append('source', new Blob([fs.readFileSync(imageFile)], { type: imageFile.endsWith('.png') ? 'image/png' : 'image/jpeg' }), 'borito.png');
    const res = await fetchImpl(`${base}/${videoId}/thumbnails`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd, signal: AbortSignal.timeout(60000) });
    return json(res);
  }

  // thumbnail: borítókép fájl (nem kötelező); ha a beállítása nem sikerül, a videó attól még kimegy
  // (onWarn kapja a hibát), a Facebook ilyenkor maga választ kockát.
  // onCommit: közvetlenül a visszafordíthatatlan közzétételi kérés előtt hívódik (a hívó ebből tudja,
  // hogy egy hiba után a poszt kimehetett-e már).
  async function facebookReel({ pageId, file, description, thumbnail: thumb = null, onWarn = () => {}, onCommit = () => {} }) {
    const start = await graph(`${pageId}/video_reels`, { upload_phase: 'start' });
    if (!start.video_id) throw new MetaError('Facebook: nincs video_id');
    const url = start.upload_url || `https://rupload.facebook.com/video-upload/${DEFAULT_GRAPH_VERSION}/${start.video_id}`;
    const up = await uploadRetry(url, file);
    if (up.success === false) throw new MetaError('Facebook: a feltöltés nem sikerült');
    if (thumb) {
      try {
        await thumbnail(start.video_id, thumb);
      } catch (err) {
        onWarn(`Facebook borítókép: ${err.message}`);
      }
    }
    onCommit();
    const fin = await graph(`${pageId}/video_reels`, { upload_phase: 'finish', video_id: start.video_id, video_state: 'PUBLISHED', description });
    if (fin.success === false) throw new MetaError('Facebook: a közzététel nem sikerült');
    return start.video_id;
  }

  async function comment(objectId, message) {
    return graph(`${objectId}/comments`, { message });
  }

  // thumbOffsetMs: a borítókép kockája a videóban (ezredmásodperc).
  async function instagramReel({ igUserId, file, caption, thumbOffsetMs = null, pollMs = 5000, maxPolls = 72, onCommit = () => {} }) {
    const c = await graph(`${igUserId}/media`, { media_type: 'REELS', upload_type: 'resumable', caption, share_to_feed: 'true', ...(thumbOffsetMs != null ? { thumb_offset: String(Math.round(thumbOffsetMs)) } : {}) });
    if (!c.id) throw new MetaError('Instagram: nincs konténer');
    await uploadRetry(c.uri || `https://rupload.facebook.com/ig-api-upload/${DEFAULT_GRAPH_VERSION}/${c.id}`, file);
    // A videó feldolgozása perceket is igénybe vehet.
    for (let i = 0; ; i++) {
      const s = await graph(c.id, { fields: 'status_code,status' }, 'GET');
      if (s.status_code === 'FINISHED') break;
      if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new MetaError(`Instagram konténer: ${s.status_code} ${s.status || ''}`.trim());
      if (i >= maxPolls) throw new MetaError('Instagram: a videó feldolgozása túl sokáig tart');
      await sleep(pollMs);
    }
    onCommit();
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

  return { graph, upload, uploadAllowed, thumbnail, facebookReel, instagramReel, comment, permalink };
}
