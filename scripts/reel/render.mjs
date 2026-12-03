// A heti összesítő videó renderelése: a sablont (template.mjs) fej nélküli Chrome-ban kockánként
// léptetjük (window.seek), a képeket ffmpeg fűzi MP4-be (H.264, 1080×1920, 30 fps, néma hangsáv).
// Használat: node scripts/reel/render.mjs <adat.json> <kimenet.mp4> [light|dark] [xmas: 0|1]
// Zene: alapból Mozart: Rondo alla Turca, saját szintetizált előadásban (scripts/reel/zene.m4a, a
// közkincs Mutopia-kottából: make-music.py). Másik (licencelt!) zene:
// REEL_MUSIC=<fájl>, REEL_MUSIC_START=<kezdőpont másodpercben vagy pp:mm>. A zene a videó elejétől
// szól, a végén elhalkul (REEL_FADE_OUT másodperc, alapból 3); REEL_MUSIC=none esetén néma.
// Az adat a /api/social/reel válasza (vagy annak puzzles/from/to része).
// Függőségek: puppeteer-core (REEL_DEPS mappából vagy a projektből), Chrome (CHROME_PATH), ffmpeg.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildHtml, FPS, W, H } from './template.mjs';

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
  const m = /^(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(raw);
  if (!m) throw new Error(`Hibás REEL_MUSIC_START: ${raw}`);
  const start = (m[1] ? Number(m[1]) * 60 : 0) + Number(m[2]);
  const fade = env.REEL_FADE_OUT == null || env.REEL_FADE_OUT === '' ? 3 : Math.max(0, Number(env.REEL_FADE_OUT) || 0);
  if (file && !fs.existsSync(file)) throw new Error(`A zenefájl nem található: ${file}`);
  return { file, start, fade };
}

// Az ffmpeg hang-bemenete és -szűrője: a zene a kezdőponttól, a videó hosszára vágva (ha rövidebb,
// csenddel kiegészítve), rövid felúszással és a végén elhalkulással.
export function audioArgs({ file, start, fade }, duration) {
  if (!file) return { input: ['-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100'], filter: [] };
  const st = Math.max(0, duration - fade).toFixed(2);
  return {
    input: ['-ss', String(start), '-i', file],
    filter: ['-af', `aresample=44100,apad,atrim=0:${duration.toFixed(2)},afade=t=in:st=0:d=0.05${fade ? `,afade=t=out:st=${st}:d=${fade}` : ''},volume=-2dB`],
  };
}

const dot = (d) => `${String(d).replace(/-/g, '.')}.`;

// music: a musicSettings() eredménye; { file: null } esetén néma (pl. a TikTok-piszkozatnál, ahol a
// zenét a TikTok saját zenetárából választjuk).
export async function renderReel({ data, out, theme = 'dark', xmas = false, music, log = () => {} }) {
  if (!data?.puzzles?.length) throw new Error('Nincs rejtvény a videóhoz.');
  const fonts = {
    fredoka: fs.readFileSync(path.join(root, 'app/fonts/fredoka.woff2')).toString('base64'),
    nunito: fs.readFileSync(path.join(root, 'app/fonts/nunito.woff2')).toString('base64'),
  };
  const logoFile = xmas ? 'public/logo-xmas-384.png' : 'public/logo-384.png';
  const logo = { src: `data:image/png;base64,${fs.readFileSync(path.join(root, logoFile)).toString('base64')}`, ratio: xmas ? 424 / 384 : 1 };
  const html = buildHtml({ data: { ...data, rangeText: `${dot(data.from)} – ${dot(data.to)}` }, theme, xmas, fonts, logo });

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

    const audio = audioArgs(music || musicSettings(), frames / FPS);
    ff = spawn('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
      ...audio.input,
      '-map', '0:v', '-map', '1:a', ...audio.filter, '-t', (frames / FPS).toFixed(3),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-r', String(FPS),
      '-c:a', 'aac', '-b:a', '128k',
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
    return { duration, frames };
  } finally {
    await browser.close();
    if (ff && ff.exitCode == null && !ff.stdin.writableEnded) ff.stdin.end();
  }
}

// Egy kocka állóképként (ellenőrzéshez): node render.mjs <adat.json> --still <t> <kimenet.png> [téma] [xmas]
export async function renderStill({ data, t, out, theme = 'dark', xmas = false }) {
  const fonts = {
    fredoka: fs.readFileSync(path.join(root, 'app/fonts/fredoka.woff2')).toString('base64'),
    nunito: fs.readFileSync(path.join(root, 'app/fonts/nunito.woff2')).toString('base64'),
  };
  const logoFile = xmas ? 'public/logo-xmas-384.png' : 'public/logo-384.png';
  const logo = { src: `data:image/png;base64,${fs.readFileSync(path.join(root, logoFile)).toString('base64')}`, ratio: xmas ? 424 / 384 : 1 };
  const html = buildHtml({ data: { ...data, rangeText: `${dot(data.from)} – ${dot(data.to)}` }, theme, xmas, fonts, logo });
  const browser = await loadPuppeteer().launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => window.READY);
    await page.evaluate((x) => window.seek(x), t);
    await page.screenshot({ path: out, type: 'png' });
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [file, ...rest] = process.argv.slice(2);
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (rest[0] === '--still') {
    const [, t, out, theme, x] = rest;
    await renderStill({ data, t: Number(t), out, theme, xmas: x === '1' });
  } else {
    const [out, theme, x] = rest;
    const r = await renderReel({ data, out, theme, xmas: x === '1', log: console.log });
    console.log(`Kész: ${out} (${r.duration.toFixed(1)} s)`);
  }
}
