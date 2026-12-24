// A heti összesítő videó renderelése: a sablont (template.mjs) fej nélküli Chrome-ban kockánként
// léptetjük (window.seek), a képeket ffmpeg fűzi MP4-be (H.264, 1080×1920, 30 fps, néma hangsáv).
// Használat: node scripts/reel/render.mjs <adat.json> <kimenet.mp4> [light|dark] [xmas: 0|1]
// Zene (ha a hívó nem ad meg mást; a heti videó a lofi listából választ, lásd post.mjs): tartalékként
// Mozart: Rondo alla Turca, saját szintetizált előadásban (scripts/reel/zene.m4a, a
// közkincs Mutopia-kottából: make-music.py). Másik (licencelt!) zene:
// REEL_MUSIC=<fájl>, REEL_MUSIC_START=<kezdőpont másodpercben vagy pp:mm, vagy auto: ahol a basszus
// belép>. A letöltött lofi számok mindig auto kezdőponttal szólnak. A zene a videó elejétől
// szól, a végén elhalkul (REEL_FADE_OUT másodperc, alapból 3); REEL_MUSIC=none esetén néma.
// Az adat a /api/social/reel válasza (vagy annak puzzles/from/to része).
// Függőségek: puppeteer-core (REEL_DEPS mappából vagy a projektből), Chrome (CHROME_PATH), ffmpeg.
import { SEASON_LOGO } from '../../lib/seasonPalettes.js';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildHtml, FPS, W, H } from './template.mjs';
import { buildTutorialHtml } from './tutorialTemplate.mjs';
import { buildDailyHtml } from './dailyTemplate.mjs';
import { analyzeBeats, findMusicStart } from './music.mjs';
import { writeSfxWav } from './sfx.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');

function loadPuppeteer() {
  const bases = [process.env.REEL_DEPS, root].filter(Boolean);
  for (const b of bases) {
    try {
      return createRequire(path.join(b, 'package.json'))('puppeteer-core');
    } catch {}
  }
  throw new Error('A puppeteer-core nem található (REEL_DEPS vagy a projekt node_modules mappája).');
}

export function musicSettings(env = process.env) {
  const file = env.REEL_MUSIC === 'none' ? null : env.REEL_MUSIC || path.join(here, 'zene.m4a');
  const raw = String(env.REEL_MUSIC_START || '0').trim();
  const fade0 = env.REEL_FADE_OUT == null || env.REEL_FADE_OUT === '' ? 3 : Math.max(0, Number(env.REEL_FADE_OUT) || 0);
  if (raw === 'auto') {
    if (file && !fs.existsSync(file)) throw new Error(`A zenefájl nem található: ${file}`);
    return { file, start: 'auto', fade: fade0 };
  }
  const m = /^(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(raw);
  if (!m) throw new Error(`Hibás REEL_MUSIC_START: ${raw}`);
  const start = (m[1] ? Number(m[1]) * 60 : 0) + Number(m[2]);
  const fade = env.REEL_FADE_OUT == null || env.REEL_FADE_OUT === '' ? 3 : Math.max(0, Number(env.REEL_FADE_OUT) || 0);
  if (file && !fs.existsSync(file)) throw new Error(`A zenefájl nem található: ${file}`);
  return { file, start, fade };
}

// Az ffmpeg hang-bemenete és -szűrője: a zene a kezdőponttól, a videó hosszára vágva (ha rövidebb,
// csenddel kiegészítve), rövid felúszással és a végén elhalkulással. sfxFile: a hanghatások WAV-ja
// (sfx.mjs); ha meg van adva, a zenéhez keverjük (a zene ilyenkor kicsit halkabb).
export function audioArgs({ file, start, fade }, duration, sfxFile = null) {
  const d = duration.toFixed(2);
  const st = Math.max(0, duration - (fade || 0)).toFixed(2);
  const musIn = file ? ['-ss', String(start), '-i', file] : ['-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000'];
  const chain = (vol) => `aresample=48000,apad,atrim=0:${d},afade=t=in:st=0:d=0.05${fade ? `,afade=t=out:st=${st}:d=${fade}` : ''},volume=${vol}`;
  if (!sfxFile) return file ? { input: musIn, map: ['-map', '1:a'], filter: ['-af', chain('-2dB')] } : { input: musIn, map: ['-map', '1:a'], filter: [] };
  const mus = file ? chain('-4dB') : `atrim=0:${d}`;
  return {
    input: [...musIn, '-i', sfxFile],
    map: ['-map', '[a]'],
    filter: ['-filter_complex', `[1:a]${mus}[m];[2:a]aresample=48000,apad,atrim=0:${d}[s];[m][s]amix=inputs=2:duration=first:normalize=0[a]`],
  };
}

const dot = (d) => `${String(d).replace(/-/g, '.')}.`;

// A videó HTML-je: kind = 'week' (heti összefoglaló) vagy 'tutorial' (Kisokos-epizód).
const seasonName = (x) => (x === true ? 'xmas' : typeof x === 'string' ? x : '');
function pageHtml({ data, theme, xmas, kind = 'week', grid = null }) {
  // a teljes betűkészletek (a honlapé szűkített, lásd app/layout.js)
  const fonts = {
    fredoka: fs.readFileSync(path.join(root, 'scripts/reel/fonts/fredoka.woff2')).toString('base64'),
    nunito: fs.readFileSync(path.join(root, 'scripts/reel/fonts/nunito.woff2')).toString('base64'),
  };
  // az alkalmi kos (lib/season.js): karácsonykor sapkás, halloweenkor szellemes stb.
  const L = SEASON_LOGO[seasonName(xmas)];
  const logoFile = L ? `public/${L.file}` : 'public/logo-384.png';
  const logo = { src: `data:image/png;base64,${fs.readFileSync(path.join(root, logoFile)).toString('base64')}`, ratio: L ? L.ratio : 1 };
  // a napi videó nehézségskálájának emojija (képként, hogy ne függjön a gép emoji betűtípusától)
  const lvl = kind === 'daily' ? Number(data?.difficulty) : 0;
  const emoji = lvl >= 1 && lvl <= 5 ? `data:image/png;base64,${fs.readFileSync(path.join(root, `scripts/reel/emoji/nehezseg-${lvl}.png`)).toString('base64')}` : null;
  if (kind === 'tutorial') return buildTutorialHtml({ data, theme, xmas, fonts, logo, grid });
  if (kind === 'daily') {
    // nagy kos középen, a kilógó szarvval (karácsonykor a sapkás kos)
    return buildDailyHtml({ data, fonts, logo, grid, xmas, emoji });
  }
  return buildHtml({ data: { ...data, rangeText: `${dot(data.from)} - ${dot(data.to)}` }, theme, xmas, fonts, logo, grid });
}

// music: a musicSettings() eredménye; { file: null } esetén néma (pl. a TikTok-piszkozatnál, ahol a
// zenét a TikTok saját zenetárából választjuk).
export async function renderReel({ data, out, coverOut = null, theme = 'dark', xmas = false, music, kind = 'week', log = () => {} }) {
  if (kind === 'week' && !data?.puzzles?.length) throw new Error('Nincs rejtvény a videóhoz.');
  if (kind === 'tutorial' && !data?.beats?.length) throw new Error('Üres tutorial-epizód.');
  if (kind === 'daily' && !data?.tokens?.length) throw new Error('Nincs mai rejtvény a videóhoz.');
  // Ütemre igazítás: ha van zene, megmérjük a tempóját (REEL_SYNC=0 kikapcsolja).
  let mus = music || musicSettings();
  // 'auto': a zene ott indul, ahol már szól a basszus (a belépési ütemnél).
  if (mus.start === 'auto') {
    let start = 0;
    if (mus.file) {
      try {
        start = await findMusicStart(mus.file);
      } catch (err) {
        log(`A basszus belépése nem mérhető (${err.message}): a zene az elejéről szól.`);
      }
      log(`Zene kezdete: ${start.toFixed(2)} mp (basszus belépése)`);
    }
    mus = { ...mus, start };
  }
  let grid = null;
  if (mus.file && process.env.REEL_SYNC !== '0') {
    try {
      grid = await analyzeBeats(mus.file, { start: mus.start });
    } catch (err) {
      log(`Tempómérés nem sikerült: ${err.message}`);
    }
    log(grid ? `Zene tempója: ${grid.bpm} BPM, első ütem: ${grid.offset.toFixed(2)} mp` : 'A zene tempója bizonytalan: ütemrács nélkül.');
  }
  const html = pageHtml({ data, theme, xmas, kind, grid });

  const puppeteer = loadPuppeteer();
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--force-color-profile=srgb'],
  });
  let ff;
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: 'load' });
    const duration = await page.evaluate(() => window.READY);
    const frames = Math.ceil(duration * FPS);
    log(`Időtartam: ${duration.toFixed(1)} s, ${frames} kocka`);
    // Borítókép: a bevezető, amikor már minden felirata látszik (a heti videónál a spoiler is), még
    // az első rejtvény előtt. A Facebook ezt kapja borítóképnek, az Instagram ezt a kockát.
    const cover = await page.evaluate(() => {
      const tl = window.TIMELINE;
      if (tl && !Array.isArray(tl) && tl.cover > 0) return tl.cover; // a sablon megadja
      const next = Array.isArray(tl) ? tl[1]?.start : tl?.main;
      return next ? Math.min(6, Math.max(3, next - 1.2)) : 3;
    });
    if (coverOut) {
      await page.evaluate((t) => window.seek(t), cover);
      await page.screenshot({ path: coverOut, type: 'png' });
    }

    // hanghatások (a napi videóban: gépelés, dobozok, kattintás), ha a sablon megadja őket
    const sfx = await page.evaluate(() => window.SFX || null);
    let sfxFile = null;
    if (sfx?.length) {
      sfxFile = out.replace(/\.mp4$/, '') + '.sfx.wav';
      writeSfxWav(sfxFile, sfx, frames / FPS);
    }
    const audio = audioArgs(mus, frames / FPS, sfxFile);
    ff = spawn('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
      ...audio.input,
      '-map', '0:v', ...audio.filter, ...audio.map, '-t', (frames / FPS).toFixed(3),
      // az Instagram Reels ajánlása szerint: zárt GOP, 2 mp-es kulcskockák, AAC 48 kHz, legfeljebb 128 kbps
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.1', '-r', String(FPS),
      '-g', String(FPS * 2), '-keyint_min', String(FPS * 2), '-sc_threshold', '0', '-flags', '+cgop',
      '-c:a', 'aac', '-b:a', '128k', '-ar', '48000',
      '-movflags', '+faststart', out,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((ok, fail) => ff.on('exit', (c) => (c === 0 ? ok() : fail(new Error(`ffmpeg kilépési kód: ${c}`)))));

    for (let i = 0; i < frames; i++) {
      await page.evaluate((t) => window.seek(t), i / FPS);
      const buf = await page.screenshot({ type: 'jpeg', quality: 92, optimizeForSpeed: true });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      if (i % (FPS * 10) === 0) log(`  ${Math.round((i / frames) * 100)}%`);
    }
    ff.stdin.end();
    await done;
    if (sfxFile) fs.rmSync(sfxFile, { force: true });
    const timeline = await page.evaluate(() => window.TIMELINE);
    return { duration, frames, grid, cover, timeline };
  } finally {
    await browser.close();
    if (ff && ff.exitCode == null && !ff.stdin.writableEnded) ff.stdin.end();
  }
}

// Egy kocka állóképként (ellenőrzéshez): node render.mjs <adat.json> --still <t> <kimenet.png> [téma] [xmas]
export async function renderStill({ data, t, out, theme = 'dark', xmas = false, kind = 'week' }) {
  const html = pageHtml({ data, theme, xmas, kind });
  const browser = await loadPuppeteer().launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => window.READY);
    // t lehet egy szám, vagy időpontok listája (ilyenkor out-ban a {n} a sorszám helye)
    const times = Array.isArray(t) ? t : [t];
    for (let k = 0; k < times.length; k++) {
      await page.evaluate((x) => window.seek(x), times[k]);
      await page.screenshot({ path: out.replace('{n}', String(k)), type: 'png' });
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // node render.mjs <adat.json | --tutorial N> <kimenet.mp4> [téma] [xmas]
  // node render.mjs <adat.json | --tutorial N> --still <t> <kimenet.png> [téma] [xmas]
  const args = process.argv.slice(2);
  let data;
  let kind = 'week';
  if (args[0] === '--tutorial') {
    const { tutorialEpisodeData } = await import('./tutorialData.mjs');
    data = tutorialEpisodeData(Number(args[1]) || 0);
    kind = 'tutorial';
    args.splice(0, 2);
  } else data = JSON.parse(fs.readFileSync(args.shift(), 'utf8'));
  if (args[0] === '--still') {
    const [, t, out, theme, x] = args;
    await renderStill({ data, t: String(t).includes(',') ? String(t).split(',').map(Number) : Number(t), out, theme, xmas: x === '1' ? 'xmas' : x && x !== '0' ? x : '', kind });
  } else {
    const [out, theme, x] = args;
    const r = await renderReel({ data, out, theme, xmas: x === '1' ? 'xmas' : x && x !== '0' ? x : '', kind, log: console.log });
    console.log(`Kész: ${out} (${r.duration.toFixed(1)} s)`);
  }
}
