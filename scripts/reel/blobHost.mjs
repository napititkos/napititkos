// Ideiglenes nyilvános tárhely (Vercel Blob) az Instagramnak: a Meta a GitHubról érkező közvetlen
// Instagram-feltöltést elutasítja, ezért az eredeti videót (és a borítóképet) nyilvános, nem
// kitalálható címre tesszük, az Instagram onnan tölti le, utána töröljük.
// A kulcsot az oldaltól kéri el (CRON_SECRET-tel), a @vercel/blob csomag a REEL_DEPS mappában van
// (a workflow telepíti oda, a projekt függőségeit nem érinti). Ha bármelyik hiányzik, null:
// ilyenkor marad a közvetlen feltöltés / Facebookos kerülőút.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

export async function blobHost({ site, auth, deps = process.env.REEL_DEPS, log = () => {}, fetchImpl = fetch, sdk = null }) {
  let token;
  try {
    const r = await fetchImpl(`${site}/api/social/reel/blob`, { headers: auth, signal: AbortSignal.timeout(30000) });
    if (r.status === 404) {
      log('Nyilvános tárhely (Vercel Blob): nincs beállítva.');
      return null;
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.token) throw new Error(`HTTP ${r.status}`);
    token = j.token;
  } catch (err) {
    log(`Nyilvános tárhely (Vercel Blob): a kulcs nem érhető el (${err.message}).`);
    return null;
  }
  let blob = sdk;
  if (!blob) {
    try {
      blob = createRequire(path.join(deps || process.cwd(), 'package.json'))('@vercel/blob');
    } catch {
      log('Nyilvános tárhely (Vercel Blob): a @vercel/blob csomag nincs telepítve (REEL_DEPS).');
      return null;
    }
  }
  return async (file, contentType) => {
    const size = fs.statSync(file).size;
    const b = await blob.put(`reel/${path.basename(file)}`, fs.readFileSync(file), { access: 'public', addRandomSuffix: true, contentType, token, multipart: size > 8 * 1024 * 1024 });
    return { url: b.url, cleanup: () => blob.del(b.url, { token }) };
  };
}
