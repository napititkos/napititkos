// A heti összefoglaló videó (GitHub Actions: .github/workflows/weekly-reel.yml), illetve --napi
// kapcsolóval a napi titkosírás rövid videója (3 naponta, .github/workflows/daily-reel.yml)
// elkészítése és kiposztolása. A link minden platformon hozzászólásba megy (ahol a gép írhat).
// 1. Az adatok lekérése az oldalról (/api/social/reel, CRON_SECRET-tel): a hét rejtvényei, a
//    platformonkénti világos/sötét téma, a karácsonyi időszak, a feliratok, és hogy mi ment már ki.
// 2. Háttérzene: a scripts/reel/zenek.json listájából a hét alapján sorsolt lofi szám, a szerző
//    letöltési linkjéről (nem kerül a repóba); a posztokba bekerül a kötelező forrásmegjelölés. Ha a
//    letöltés nem sikerül, a beépített zene (Mozart, közkincs) szól.
// 3. Renderelés témánként, az animációk a zene ütemére (render.mjs, music.mjs).
// 4. Feltöltés: Facebook és Instagram Reels (meta.mjs), TikTok piszkozatként (tiktok.mjs), YouTube
//    Shorts (youtube.mjs) - az utóbbi kettő csak, ha az admin felületen össze van kapcsolva -, majd a
//    kiment poszt (azonosító, link, zene) jelzése az oldalnak.
// Kapcsolók: --dry (csak renderel, nem posztol, a témát sem osztja ki; a YouTube-ra privát
// tesztvideót tölt fel, ha össze van kapcsolva, REEL_DRY_YT=0 esetén azt sem), --out <mappa>.
// Környezet: SITE_URL, CRON_SECRET, FB_PAGE_ID, FB_PAGE_TOKEN, IG_USER_ID, REEL_FROM (hétfő);
// REEL_ZENE_KULCS (a titkosított számok kulcsa), REEL_MUSIC (saját zenefájl a lista helyett), REEL_TIKTOK_NEMA=1 (a TikTok-piszkozat zene nélkül);
// csak teszthez: META_GRAPH_BASE, TIKTOK_API_BASE, YT_API_BASE, REEL_POLL_MS, REEL_ZENEK (lista).
import fs from 'node:fs';
import path from 'node:path';
import { renderReel } from './render.mjs';
import { metaClient } from './meta.mjs';
import { blobHost } from './blobHost.mjs';
import { tiktokClient } from './tiktok.mjs';
import { youtubeClient } from './youtube.mjs';
import { musicSettings } from './render.mjs';
import { loadTracks, obtainTrack, pickTrack, trackKey } from './music.mjs';

const MIN_PUZZLES = 3; // ennél kevesebb rejtvénnyel (pl. leállás után) nincs heti videó

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const daily = args.includes('--napi');
// --mindenkepp: a napi videó akkor is elkészül, ha ma nem esedékes (kézi indításhoz)
const force = args.includes('--mindenkepp');
const outDir = args.includes('--out') ? args[args.indexOf('--out') + 1] : 'reel-out';
const site = (process.env.SITE_URL || 'https://www.napititkos.hu').replace(/\/+$/, '');
const secret = process.env.CRON_SECRET || '';
const log = (...a) => console.log(...a);
const fail = (m) => {
  console.error(m);
  process.exit(1);
};

if (!secret) fail('Hiányzik a CRON_SECRET.');
const from = process.env.REEL_FROM || '';
if (from && !/^\d{4}-\d{2}-\d{2}$/.test(from)) fail('A REEL_FROM formátuma YYYY-MM-DD (hétfő, illetve a napi videónál egy nap).');

const auth = { Authorization: `Bearer ${secret}` };
const api = `${site}/api/social/${daily ? 'daily-reel' : 'reel'}`;
const q = daily ? new URLSearchParams(from ? { date: from } : {}) : new URLSearchParams({ ...(from ? { from } : {}), ...(dry ? { dry: '1' } : {}) });
const res = await fetch(`${api}?${q}`, { headers: auth, signal: AbortSignal.timeout(30000) });
const data = await res.json().catch(() => ({}));
if (!res.ok) fail(`Az adatok lekérése nem sikerült: HTTP ${res.status} ${JSON.stringify(data)}`);
if (daily) {
  log(`Nap: ${data.date}, esedékes: ${data.due ? 'igen' : 'nem'}, alkalmi kinézet: ${data.xmas || 'nincs'}`);
  if (!data.due && !force && !dry) {
    log('Ma nincs napi videó (3 naponta megy).');
    process.exit(0);
  }
  if (!data.puzzle) {
    log('Erre a napra nincs megjelent rejtvény, nincs videó.');
    process.exit(0);
  }
} else {
  log(`Hét: ${data.from} - ${data.to}, ${data.puzzles.length} rejtvény, alkalmi kinézet: ${data.xmas || 'nincs'}`);
  if (data.puzzles.length < MIN_PUZZLES) {
    log(`Túl kevés rejtvény (${data.puzzles.length}), ezen a héten nincs videó.`);
    process.exit(0);
  }
}
// Ütemezett napi futás: csak déli időablakban (magyar idő szerint), mert a GitHub UTC-ben ütemez, és
// Az ütemezett napi futás a téli/nyári időszámítás miatt több UTC-időpontban indul; a magyar idő
// szerinti REEL_KEZDO_ORA (pl. 12) előtt kimarad, utána aznap bármikor kimegy (ha a GitHub késik is).
if (process.env.REEL_KEZDO_ORA) {
  const a = Number(process.env.REEL_KEZDO_ORA);
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Europe/Budapest' }).format(new Date()));
  if (h < a) {
    log(`Most ${h} óra van (magyar idő), a videó ${a} óra után megy ki: most kimarad.`);
    process.exit(0);
  }
}
const baseName = daily ? `napititkos-napi-${data.date}` : `napititkos-heti-${data.from}`;
const seed = daily ? data.date : data.from;

const token = process.env.FB_PAGE_TOKEN || '';
const want = {
  fb: !!(process.env.FB_PAGE_ID && token),
  ig: !!(process.env.IG_USER_ID && token),
  tt: !!data.configured?.tt,
  yt: !!data.configured?.yt,
};
const ALL = ['fb', 'ig', 'tt', 'yt'];
const platforms = ALL.filter((p) => (dry ? (p !== 'tt' && p !== 'yt') || want[p] : want[p] && !data.done?.[p]));
for (const p of ALL) {
  if (!dry && data.done?.[p]) log(`${p}: már kiment (${data.done[p]}).`);
  if (!dry && !want[p]) log(`${p}: nincs beállítva, kimarad.`);
}
if (!platforms.length) process.exit(0);

// Háttérzene: a listából a hét alapján sorsolt szám (letöltve), vagy a beépített.
let music = musicSettings();
let credit = null;
if (!process.env.REEL_MUSIC) {
  let key = null;
  try {
    key = trackKey();
  } catch (err) {
    log(err.message);
  }
  if (!key) log('Nincs REEL_ZENE_KULCS: csak a letölthető számok közül választunk.');
  const track = pickTrack(loadTracks(process.env.REEL_ZENEK || undefined, { key }), seed);
  if (track) {
    try {
      const file = await obtainTrack(track, path.join(outDir, 'zene'), { key });
      music = { file, start: 'auto', fade: 3 };
      credit = track.credit;
      log(`Zene: ${track.credit}`);
    } catch (err) {
      log(`A zene letöltése nem sikerült (${err.message}), a beépített zene szól.`);
    }
  }
}
// A kötelező forrásmegjelölés a posztszövegekbe (a TikTok-szövegbe az admin felület teszi).
if (credit) {
  const line = `\n\n🎵 ${credit}`;
  data.captions.fb += line;
  data.captions.ig += line;
  data.captions.ytDescription += line;
}

// Renderelés: platformonként a saját témájával (azonos témánál egyszer). A TikTok-piszkozat alapból
// ugyanazzal a zenével megy, mint a többi; REEL_TIKTOK_NEMA=1 esetén néma.
fs.mkdirSync(outDir, { recursive: true });
const files = {};
const covers = {};
for (const p of platforms) {
  // a napi videó kinézete a témától független (cirkuszi, világos)
  const theme = daily ? 'light' : data.themes?.[p] === 'light' ? 'light' : 'dark';
  const silent = p === 'tt' && process.env.REEL_TIKTOK_NEMA === '1';
  const file = path.join(outDir, `${baseName}-${theme}${data.xmas ? `-${data.xmas === true ? 'karacsony' : data.xmas}` : ''}${silent ? '-nema' : ''}.mp4`);
  const coverFile = file.replace(/\.mp4$/, '-borito.png');
  if (!fs.existsSync(file)) {
    log(`Renderelés (${theme}${silent ? ', zene nélkül' : ''})...`);
    const r = await renderReel({ data: daily ? data.puzzle : data, kind: daily ? 'daily' : 'week', out: file, coverOut: coverFile, theme, xmas: data.xmas === true ? 'xmas' : data.xmas || '', music: silent ? { file: null } : music, log });
    fs.writeFileSync(`${file}.borito`, String(r.cover));
  }
  files[p] = file;
  covers[p] = { png: fs.existsSync(coverFile) ? coverFile : null, t: Number(fs.existsSync(`${file}.borito`) ? fs.readFileSync(`${file}.borito`, 'utf8') : 3) || 3 };
  log(`${p}: ${file}`);
}
// Előellenőrzés (a próbafuttatásnál is): a Facebook-oldal és az Instagram-fiók elérhető-e ezzel a
// tokennel. A hibaüzenetből kiderül, ha a GitHub-titkok (FB_PAGE_ID, IG_USER_ID, FB_PAGE_TOKEN)
// rosszak; ilyenkor az a platform kimarad (a többi megy).
const meta = metaClient({ token, graphBase: process.env.META_GRAPH_BASE });
let failed = false;
for (const [p, id, fields, what] of [['fb', process.env.FB_PAGE_ID, 'name', 'Facebook-oldal (FB_PAGE_ID)'], ['ig', process.env.IG_USER_ID, 'username', 'Instagram-fiók (IG_USER_ID)']]) {
  if (!files[p]) continue;
  try {
    const j = await meta.graph(id, { fields }, 'GET');
    log(`${what}: ${j[fields] || 'elérhető'}`);
  } catch (err) {
    failed = true;
    delete files[p];
    console.error(`${what} nem érhető el ezzel a tokennel (${err.message}). Nézd meg, hogy a GitHub-titkok (FB_PAGE_ID, IG_USER_ID, FB_PAGE_TOKEN) ugyanazok-e, mint a Vercelen; ${p} most kimarad.`);
  }
}
// Az Instagram az eredeti videót nyilvános tárhelyről (Vercel Blob) tölti le, ha az be van állítva.
// A próbafuttatás ki is próbálja: feltölti és rögtön törli a borítóképet.
let igHost = null;
if (files.ig) {
  igHost = await blobHost({ site, auth, log });
  if (igHost && dry && covers.ig.png) {
    try {
      const h = await igHost(covers.ig.png, 'image/png');
      await h.cleanup();
      log('Nyilvános tárhely (Vercel Blob): rendben (próbafájl fel és törölve).');
    } catch (err) {
      failed = true;
      console.error(`Nyilvános tárhely (Vercel Blob) hiba: ${err.message}`);
    }
  }
}

if (dry) {
  // Próbafuttatás: a YouTube-ra (ha össze van kapcsolva) privát tesztvideó megy fel, hogy a
  // feltöltés kipróbálható legyen; ez nem számít a heti posztnak, és nem kerül az admin oldalra.
  let code = 0;
  if (files.yt && process.env.REEL_DRY_YT !== '0') {
    try {
      const r = await fetch(`${site}/api/social/reel/youtube`, { headers: auth, signal: AbortSignal.timeout(40000) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.accessToken) throw new Error(`token: HTTP ${r.status} ${j.message || j.error || ''}`.trim());
      const yt = youtubeClient({ token: j.accessToken, apiBase: process.env.YT_API_BASE });
      const up = await yt.upload({ file: files.yt, title: `[TESZT] ${data.captions.ytTitle}`.slice(0, 100), description: data.captions.ytDescription, tags: ['napititkos'], privacy: 'private' });
      log(`YouTube próbafeltöltés: privát tesztvideó (${up.url}). A YouTube Studióban törölheted.`);
    } catch (err) {
      code = 1;
      console.error(`YouTube próbafeltöltés hiba: ${err.message}`);
    }
  }
  log('Próbafuttatás: a közösségi oldalakra nem ment ki semmi.');
  process.exit(failed ? 1 : code);
}

const pollMs = Number(process.env.REEL_POLL_MS) || undefined;
const which = daily ? { date: data.date } : { from: data.from };
const apiPost = (body) => fetch(api, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...which, ...body }), signal: AbortSignal.timeout(30000) });
// A kiment poszt jelzése (néhány próbálkozással; ha mégsem sikerül, a zár marad, így nem megy ki kétszer).
const mark = async (platform, id, url) => {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await apiPost({ platform, id, url, ...(credit ? { music: credit } : {}) });
      if (r.ok) return;
      console.error(`Figyelem: a(z) ${platform} poszt jelzése nem sikerült (HTTP ${r.status}).`);
    } catch (err) {
      console.error(`Figyelem: a(z) ${platform} poszt jelzése nem sikerült (${err.message}).`);
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
};
const tokenFrom = async (what) => {
  const r = await fetch(`${site}/api/social/reel/${what}`, { headers: auth, signal: AbortSignal.timeout(40000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.accessToken) throw new Error(`token: HTTP ${r.status} ${j.message || j.error || ''}`.trim());
  return j.accessToken;
};

const NAMES = { fb: 'Facebook Reels', ig: 'Instagram Reels', tt: 'TikTok', yt: 'YouTube Shorts' };
// Egy platform posztolása a dupla posztolás elleni zárral: a feltöltés előtt lefoglalja a platformot
// (ha egy korábbi futás már lefoglalta vagy kiment, kihagyja). Hiba esetén csak akkor oldja fel a
// zárat, ha a hiba biztosan a közzététel előtt történt; különben a zár marad, és az admin oldalon
// lehet újrapróbálhatóvá tenni, miután ellenőrizted, hogy a poszt tényleg nem ment ki.
async function postTo(p, fn) {
  try {
    const r = await apiPost({ action: 'claim', platform: p });
    if (r.status === 409) {
      log(`${NAMES[p]}: egy korábbi futás már feltöltötte vagy elkezdte feltölteni, most kimarad.`);
      return;
    }
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
  } catch (err) {
    failed = true;
    console.error(`${NAMES[p]}: a lefoglalás nem sikerült (${err.message}), a biztonság kedvéért most nem posztol.`);
    return;
  }
  let committed = false;
  try {
    await fn(() => { committed = true; });
  } catch (err) {
    failed = true;
    console.error(`${NAMES[p]} hiba: ${err.message}`);
    if (!committed) {
      await apiPost({ action: 'release', platform: p }).catch(() => {});
    } else {
      console.error(`${NAMES[p]}: a hiba a közzététel közben történt, lehet, hogy kiment. Nem próbálja újra; ellenőrizd, és ha nem ment ki, az admin Videók oldalán engedélyezd az újrapróbálást.`);
    }
  }
}

if (files.fb) {
  await postTo('fb', async (onCommit) => {
    const id = await meta.facebookReel({ pageId: process.env.FB_PAGE_ID, file: files.fb, description: data.captions.fb, thumbnail: covers.fb.png, onWarn: log, onCommit });
    await mark('fb', id, `https://www.facebook.com/reel/${id}`);
    log(`Facebook Reels: kiment (${id}).`);
    // A link hozzászólásban (a feldolgozás alatt még elutasíthatja; ez nem hiba).
    try {
      await new Promise((r) => setTimeout(r, pollMs ?? 15000));
      await meta.comment(id, data.captions.fbComment);
    } catch (err) {
      log(`Facebook hozzászólás nem ment ki: ${err.message}`);
    }
  });
}
if (files.ig) {
  await postTo('ig', async (onCommit) => {
    const id = await meta.instagramReel({ igUserId: process.env.IG_USER_ID, file: files.ig, caption: data.captions.ig, thumbOffsetMs: covers.ig.t * 1000, coverFile: covers.ig.png, pollMs, onCommit, fallbackPageId: process.env.FB_PAGE_ID || null, onWarn: log, host: igHost });
    await mark('ig', id, (await meta.permalink(id).catch(() => null)) || undefined);
    log(`Instagram Reels: kiment (${id}).`);
    // A link hozzászólásban (ehhez a tokennek hozzászólási jog is kell; ha nincs, a videó attól még kiment).
    if (data.captions.igComment) {
      try {
        await meta.comment(id, data.captions.igComment);
      } catch (err) {
        log(`Instagram hozzászólás nem ment ki: ${err.message} (a Meta-tokenhez az instagram_manage_comments jogosultság kell).`);
      }
    }
  });
}
if (files.tt) {
  await postTo('tt', async (onCommit) => {
    const tt = tiktokClient({ token: await tokenFrom('tiktok'), apiBase: process.env.TIKTOK_API_BASE });
    const { id, pending } = await tt.inboxUpload({ file: files.tt, pollMs, onCommit });
    await mark('tt', id);
    if (pending) {
      // a feltöltés megvan, csak a TikTok még dolgozza fel: ez nem hiba (nem küld hibás futásról e-mailt)
      log(`TikTok: a videó feltöltve (${id}), de a TikTok még feldolgozza; a piszkozat hamarosan megjelenik az alkalmazásban. Ha mégsem, az admin Videók oldalán engedélyezd az újrapróbálást.`);
      console.log(`::warning::TikTok: a feldolgozás 10 perc után is tart (${id}); ellenőrizd az alkalmazásban.`);
    } else {
      log(`TikTok: piszkozat feltöltve (${id}). Közzététel a TikTok alkalmazásban, a szöveg az admin felület Videók oldalán.`);
    }
  });
}
if (files.yt) {
  await postTo('yt', async (onCommit) => {
    const yt = youtubeClient({ token: await tokenFrom('youtube'), apiBase: process.env.YT_API_BASE });
    const r = await yt.upload({ file: files.yt, title: data.captions.ytTitle, description: data.captions.ytDescription, tags: ['napititkos', 'rejtvény', 'fejtörő'], onCommit });
    await mark('yt', r.id, r.url);
    log(`YouTube Shorts: feltöltve (${r.id}, ${r.privacy || 'ismeretlen láthatóság'}).`);
  });
}
process.exit(failed ? 1 : 0);
