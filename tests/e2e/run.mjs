// Végponttól végpontig futó teszt: hamis Redis + a valódi (build-elt) Next szerver + levél-kamu.
// Előfeltétel: `npm run build`. Futtatás: `npm run test:e2e`.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = path.resolve(here, '..', '..');
const PORT = 3100;
const mailLog = path.join(os.tmpdir(), `titkositas-mail-${process.pid}.log`);
fs.writeFileSync(mailLog, '');

if (!fs.existsSync(path.join(root, '.next'))) {
  console.error('Nincs .next mappa: előbb futtasd az `npm run build` parancsot.');
  process.exit(2);
}

// A napi videó (reel) ritmusa a tesztben: a kezdőnap a tegnapi (budapesti) nap, így tegnap
// esedékes volt, ma nem; a mai képes posztok tesztjei így minden nap ugyanúgy futnak (reeles
// napon a titkosírásról nincs képes poszt, azt a unit teszt ellenőrzi). A szerver és a smoke2 is
// ezt kapja (a gyerekfolyamatok öröklik).
{
  const t = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  process.env.DAILY_REEL_START = new Date(Date.parse(`${t}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
  process.env.DAILY_REEL_EVERY = '2'; // élesben naponta; a tesztben 2 naponta, hogy ma ne legyen esedékes
}

const children = [];
function start(args, env = {}, cwd = root) {
  const child = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (out += d));
  child.getOutput = () => out;
  children.push(child);
  return child;
}
function stopAll() {
  for (const c of children) if (!c.killed) c.kill();
}

async function waitFor(url, ms = 60000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

function runScript(file) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--no-warnings', path.join(here, file)], {
      cwd: root,
      env: { ...process.env, MAIL_LOG: mailLog },
      stdio: 'inherit',
    });
    child.on('exit', (code) => resolve(code ?? 1));
  });
}

let exitCode = 1;
try {
  start([path.join(here, 'fakeredis.mjs')]);
  await new Promise((r) => setTimeout(r, 500));
  const next = start(
    [path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-p', String(PORT)],
    {
      MAIL_LOG: mailLog,
      NODE_OPTIONS: `--import ${pathToFileURL(path.join(here, 'resendshim.mjs')).href}`,
      REDIS_URL: 'redis://127.0.0.1:6390',
      AUTH_SECRET: 'helyi-teszt-titok',
      ADMIN_PASSWORD: 'Helyi-Admin-Jelszo-1',
      RESEND_API_KEY: 'dummy',
      SITE_URL: `http://localhost:${PORT}`,
      // Közösségi posztolás: a Graph API helyett a smoke2 hamis szervere (3199) válaszol.
      CRON_SECRET: 'helyi-cron-titok',
      FB_PAGE_ID: '111',
      FB_PAGE_TOKEN: 'helyi-oldal-token',
      IG_USER_ID: '178',
      META_GRAPH_BASE: 'http://127.0.0.1:3199',
      // TikTok összekapcsolás: a smoke2 hamis TikTok szervere (3198) válaszol.
      TIKTOK_CLIENT_KEY: ' tk-kulcs\n', // szóközzel és sortöréssel: a kódnak le kell vágnia
      TIKTOK_CLIENT_SECRET: 'tk-titok',
      TIKTOK_API_BASE: 'http://127.0.0.1:3198',
      // YouTube összekapcsolás: a smoke2 hamis Google OAuth szervere (3197) válaszol.
      YT_CLIENT_ID: 'yt-kliens',
      YT_CLIENT_SECRET: 'yt-titok',
      YT_OAUTH_BASE: 'http://127.0.0.1:3197',
      // nyilvános tárhely (Vercel Blob) kulcsa a videó-feltöltőnek
      BLOB_READ_WRITE_TOKEN: ' vercel_blob_rw_helyi-teszt\n',
      // a videó-munkafolyamatok indítása: a GitHub API helyett a smoke2 hamis szervere (3196) válaszol
      GITHUB_DISPATCH_TOKEN: ' gh-helyi-token\n',
      GITHUB_API_BASE: 'http://127.0.0.1:3196',
      SOCIAL_POLL_MS: '10',
      MINI_START: '2020-01-06',
      // a főoldal előnézete gyorsítótár nélkül (a teszt menet közben cseréli a mai rejtvényt)
      HOME_CACHE_SECONDS: '0',
      NEXT_TELEMETRY_DISABLED: '1',
    }
  );
  if (!(await waitFor(`http://localhost:${PORT}/`))) {
    console.error('A szerver nem indult el:\n' + next.getOutput());
    process.exit(1);
  }
  const a = await runScript('smoke.mjs');
  const b = await runScript('smoke2.mjs');
  exitCode = a === 0 && b === 0 ? 0 : 1;
} finally {
  stopAll();
  fs.rmSync(mailLog, { force: true });
}
process.exit(exitCode);
