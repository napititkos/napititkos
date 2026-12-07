// Videó feltöltése YouTube Shortsként (YouTube Data API v3, videos.insert, folytatható feltöltés).
// A függőleges, 3 percnél rövidebb videókat a YouTube Shortsként kezeli; a címbe és a leírásba
// #Shorts is kerül. Amíg a Google API-projekt nem megy át az auditon, a videó privát marad.
import fs from 'node:fs';

export class YouTubeError extends Error {}

export function youtubeClient({ token, apiBase, fetchImpl = fetch } = {}) {
  const base = (apiBase || 'https://www.googleapis.com').replace(/\/+$/, '');
  const baseHost = new URL(base).host;

  function uploadAllowed(url) {
    try {
      const u = new URL(url);
      return (u.protocol === 'https:' && (u.host === 'www.googleapis.com' || u.host.endsWith('.googleapis.com'))) || u.host === baseHost;
    } catch {
      return false;
    }
  }

  // privacy: 'public' (élesben) vagy 'private' (próbafuttatásnál).
  // onCommit: a videó feltöltése előtt hívódik (utána a videó már létrejöhet a csatornán).
  async function upload({ file, title, description, tags = [], privacy = 'public', onCommit = () => {} }) {
    const data = fs.readFileSync(file);
    const meta = {
      snippet: { title: String(title).slice(0, 100), description: String(description).slice(0, 4900), tags, categoryId: '24', defaultLanguage: 'hu' },
      status: { privacyStatus: privacy === 'private' ? 'private' : 'public', selfDeclaredMadeForKids: false, embeddable: true },
    };
    const init = await fetchImpl(`${base}/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(data.length),
        'X-Upload-Content-Type': 'video/mp4',
      },
      body: JSON.stringify(meta),
      signal: AbortSignal.timeout(30000),
    });
    if (!init.ok) {
      const j = await init.json().catch(() => ({}));
      throw new YouTubeError(`YouTube init: ${j.error?.message || `HTTP ${init.status}`}`);
    }
    const loc = init.headers.get('location');
    if (!loc || !uploadAllowed(loc)) throw new YouTubeError(`Nem engedélyezett feltöltési cím: ${loc}`);
    onCommit();
    const res = await fetchImpl(loc, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'video/mp4', 'Content-Length': String(data.length) },
      body: data,
      signal: AbortSignal.timeout(600000),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.id) throw new YouTubeError(`YouTube feltöltés: ${j.error?.message || `HTTP ${res.status}`}`);
    return { id: j.id, privacy: j.status?.privacyStatus || null, url: `https://www.youtube.com/shorts/${j.id}` };
  }

  return { upload, uploadAllowed };
}
