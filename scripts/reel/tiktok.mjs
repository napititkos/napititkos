// A heti videó feltöltése a TikTok-fiók postafiókjába piszkozatként (Content Posting API,
// video.upload, "inbox"). A közzététel a TikTok alkalmazásban történik: a fiók értesítést kap,
// megnyitja, bemásolja a szöveget (az admin felület TikTok oldalán), és közzéteszi.
// Lépések: init (FILE_UPLOAD) → a videó feltöltése darabokban (PUT, Content-Range) → állapot
// lekérdezése, amíg SEND_TO_USER_INBOX (vagy PUBLISH_COMPLETE) nem lesz.
import fs from 'node:fs';

const MB = 1024 * 1024;
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

export class TikTokError extends Error {}

// A TikTok darabolási szabályai: 64 MB-ig egyetlen darab; fölötte 10 MB-os darabok, a maradék
// az utolsóhoz kerül (az utolsó darab legfeljebb 128 MB lehet).
export function chunkPlan(size) {
  if (size <= 64 * MB) return { chunkSize: size, count: 1 };
  const chunkSize = 10 * MB;
  return { chunkSize, count: Math.floor(size / chunkSize) };
}

export function tiktokClient({ token, apiBase, fetchImpl = fetch, sleep = sleepMs } = {}) {
  const base = (apiBase || 'https://open.tiktokapis.com').replace(/\/+$/, '');
  const baseHost = new URL(base).host;

  async function api(path, body) {
    const res = await fetchImpl(`${base}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || (j.error && j.error.code && j.error.code !== 'ok')) throw new TikTokError(`${j.error?.code || `HTTP ${res.status}`}: ${j.error?.message || ''}`.trim());
    return j.data || {};
  }

  function uploadAllowed(url) {
    try {
      const u = new URL(url);
      return (u.protocol === 'https:' && u.host.endsWith('.tiktokapis.com')) || u.host === baseHost;
    } catch {
      return false;
    }
  }

  // onCommit: az utolsó darab feltöltése előtt hívódik (utána a piszkozat már létrejöhet).
  // Ha a TikTok 10 perc után is még dolgozza fel a videót, az nem hiba: a feltöltés megtörtént, a
  // piszkozat később jelenik meg az alkalmazásban. Ilyenkor { id, pending: true } jön vissza.
  async function inboxUpload({ file, pollMs = 5000, maxPolls = 120, onCommit = () => {} }) {
    const data = fs.readFileSync(file);
    const size = data.length;
    const { chunkSize, count } = chunkPlan(size);
    const init = await api('/v2/post/publish/inbox/video/init/', { source_info: { source: 'FILE_UPLOAD', video_size: size, chunk_size: chunkSize, total_chunk_count: count } });
    if (!init.publish_id || !init.upload_url) throw new TikTokError('TikTok: hiányzó publish_id vagy upload_url');
    if (!uploadAllowed(init.upload_url)) throw new TikTokError(`Nem engedélyezett feltöltési cím: ${init.upload_url}`);
    for (let i = 0; i < count; i++) {
      const start = i * chunkSize;
      const end = i === count - 1 ? size : start + chunkSize;
      if (i === count - 1) onCommit();
      const res = await fetchImpl(init.upload_url, {
        method: 'PUT',
        headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(end - start), 'Content-Range': `bytes ${start}-${end - 1}/${size}` },
        body: data.subarray(start, end),
        signal: AbortSignal.timeout(300000),
      });
      if (!res.ok) throw new TikTokError(`TikTok feltöltés: HTTP ${res.status} (${i + 1}/${count}. darab)`);
    }
    for (let i = 0; ; i++) {
      const s = await api('/v2/post/publish/status/fetch/', { publish_id: init.publish_id });
      if (s.status === 'SEND_TO_USER_INBOX' || s.status === 'PUBLISH_COMPLETE') return { id: init.publish_id, pending: false };
      if (s.status === 'FAILED') throw new TikTokError(`TikTok: a feltöltés nem sikerült (${s.fail_reason || 'ismeretlen ok'})`);
      if (i >= maxPolls) return { id: init.publish_id, pending: true };
      await sleep(pollMs);
    }
  }

  return { inboxUpload, uploadAllowed };
}
