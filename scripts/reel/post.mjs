// A heti összesítő videó elkészítése és kiposztolása (GitHub Actions: .github/workflows/weekly-reel.yml).
// 1. Az adatok lekérése az oldalról (/api/social/reel, CRON_SECRET-tel): a hét rejtvényei, a
//    platformonkénti világos/sötét téma, a karácsonyi időszak, a feliratok, és hogy mi ment már ki.
// 2. Renderelés témánként (render.mjs).
// 3. Feltöltés Facebook és Instagram Reelsbe (meta.mjs), TikTokra piszkozatként (tiktok.mjs; csak
//    ha a fiók az admin felületen össze van kapcsolva), majd a kiment poszt jelzése az oldalnak.
// Kapcsolók: --dry (csak renderel, nem posztol, a témát sem osztja ki), --out <mappa>.
// Környezet: SITE_URL, CRON_SECRET, FB_PAGE_ID, FB_PAGE_TOKEN, IG_USER_ID, REEL_FROM (opcionális
// hétfő, YYYY-MM-DD), META_GRAPH_BASE és TIKTOK_API_BASE (csak teszthez), REEL_POLL_MS (csak teszthez).
import fs from 'node:fs';
import path from 'node:path';
import { renderReel } from './render.mjs';
import { metaClient } from './meta.mjs';
import { tiktokClient } from './tiktok.mjs';

const MIN_PUZZLES = 3; // ennél kevesebb rejtvénnyel (pl. leállás után) nem posztolunk

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const outDir = args.includes('--out') ? args[args.indexOf('--out') + 1] : 'reel-out';
const site = (process.env.SITE_URL || 'https://www.napititkos.hu').replace(/\/+$/, '');
const secret = process.env.CRON_SECRET || '';
const from = process.env.REEL_FROM || '';
const log = (...a) => console.log(...a);

if (!secret) {
  console.error('Hiányzik a CRON_SECRET.');
  process.exit(1);
}
if (from && !/^\d{4}-\d{2}-\d{2}$/.test(from)) {
  console.error('A REEL_FROM formátuma YYYY-MM-DD (egy hétfő).');
  process.exit(1);
}

const api = `${site}/api/social/reel`;
const auth = { Authorization: `Bearer ${secret}` };
const q = new URLSearchParams({ ...(from ? { from } : {}), ...(dry ? { dry: '1' } : {}) });
const res = await fetch(`${api}?${q}`, { headers: auth, signal: AbortSignal.timeout(30000) });
const data = await res.json().catch(() => ({}));
if (!res.ok) {
  console.error(`Az adatok lekérése nem sikerült: HTTP ${res.status} ${JSON.stringify(data)}`);
  process.exit(1);
}
log(`Hét: ${data.from} – ${data.to}, ${data.puzzles.length} rejtvény, karácsonyi: ${data.xmas ? 'igen' : 'nem'}`);
if (data.puzzles.length < MIN_PUZZLES) {
  log(`Túl kevés rejtvény (${data.puzzles.length}), ezen a héten nincs videó.`);
  process.exit(0);
}

const token = process.env.FB_PAGE_TOKEN || '';
const want = {
  fb: !!(process.env.FB_PAGE_ID && token),
  ig: !!(process.env.IG_USER_ID && token),
  tt: !!data.configured?.tt,
};
const platforms = ['fb', 'ig', 'tt'].filter((p) => (dry ? p !== 'tt' || want.tt : want[p] && !data.done[p]));
for (const p of ['fb', 'ig', 'tt']) {
  if (!dry && data.done[p]) log(`${p}: ezen a héten már kiment (${data.done[p]}).`);
  if (!dry && !want[p]) log(`${p}: nincs beállítva, kimarad.`);
}
if (!platforms.length) process.exit(0);

// Renderelés: platformonként a saját témájával (azonos témánál egyszer). A TikTok-piszkozat alapból
// ugyanazzal a zenével megy, mint a többi; REEL_TIKTOK_NEMA=1 esetén néma (ha a zenét közzétételkor
// a TikTok saját zenetárából választjuk).
fs.mkdirSync(outDir, { recursive: true });
const files = {};
for (const p of platforms) {
  const theme = data.themes[p] === 'light' ? 'light' : 'dark';
  const silent = p === 'tt' && process.env.REEL_TIKTOK_NEMA === '1';
  const file = path.join(outDir, `napititkos-heti-${data.from}-${theme}${data.xmas ? '-karacsony' : ''}${silent ? '-nema' : ''}.mp4`);
  if (!fs.existsSync(file)) {
    log(`Renderelés (${theme}${silent ? ', zene nélkül' : ''})...`);
    await renderReel({ data, out: file, theme, xmas: !!data.xmas, music: silent ? { file: null } : undefined, log });
  }
  files[p] = file;
  log(`${p}: ${file}`);
}
if (dry) {
  log('Próbafuttatás: semmi nem ment ki.');
  process.exit(0);
}

const meta = metaClient({ token, graphBase: process.env.META_GRAPH_BASE });
const pollMs = Number(process.env.REEL_POLL_MS) || undefined;
const mark = async (platform, id) => {
  const r = await fetch(api, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: data.from, platform, id }) });
  if (!r.ok) console.error(`Figyelem: a(z) ${platform} poszt jelzése nem sikerült (HTTP ${r.status}).`);
};

let failed = false;
if (files.fb) {
  try {
    const id = await meta.facebookReel({ pageId: process.env.FB_PAGE_ID, file: files.fb, description: data.captions.fb });
    await mark('fb', id);
    log(`Facebook Reels: kiment (${id}).`);
    // A link hozzászólásban (a feldolgozás alatt még elutasíthatja; ez nem hiba).
    try {
      await new Promise((r) => setTimeout(r, pollMs ?? 15000));
      await meta.comment(id, data.captions.fbComment);
    } catch (err) {
      log(`Facebook hozzászólás nem ment ki: ${err.message}`);
    }
  } catch (err) {
    failed = true;
    console.error(`Facebook Reels hiba: ${err.message}`);
  }
}
if (files.ig) {
  try {
    const id = await meta.instagramReel({ igUserId: process.env.IG_USER_ID, file: files.ig, caption: data.captions.ig, pollMs });
    await mark('ig', id);
    log(`Instagram Reels: kiment (${id}).`);
  } catch (err) {
    failed = true;
    console.error(`Instagram Reels hiba: ${err.message}`);
  }
}
if (files.tt) {
  try {
    const r = await fetch(`${api}/tiktok`, { headers: auth, signal: AbortSignal.timeout(40000) });
    const tok = await r.json().catch(() => ({}));
    if (!r.ok || !tok.accessToken) throw new Error(`token: HTTP ${r.status} ${tok.message || tok.error || ''}`.trim());
    const tt = tiktokClient({ token: tok.accessToken, apiBase: process.env.TIKTOK_API_BASE });
    const id = await tt.inboxUpload({ file: files.tt, pollMs });
    await mark('tt', id);
    log(`TikTok: piszkozat feltöltve (${id}). Közzététel a TikTok alkalmazásban, a szöveg az admin felület TikTok oldalán.`);
  } catch (err) {
    failed = true;
    console.error(`TikTok hiba: ${err.message}`);
  }
}
process.exit(failed ? 1 : 0);
