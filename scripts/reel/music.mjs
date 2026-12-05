// Háttérzene a videókhoz: a számlista (zenek.json), a szám futásidejű letöltése és a tempó/ütem
// mérése (az animációk ütemre igazításához).
//
// Szerzői jog: a lofi számok (Chillpeach) a szerző feltételei szerint háttérzeneként, forrás-
// megjelöléssel használhatók YouTube-on, Instagramon, Facebookon és TikTokon, önálló közzétételük
// viszont nem megengedett. Ezért a (nyilvános) repóban csak titkosítva vannak (scripts/reel/zenek/
// *.enc, AES-256-GCM); a kulcs a REEL_ZENE_KULCS GitHub-titokban van, a GitHub Action futáskor
// fejti vissza. A posztok szövegébe bekerül a kötelező forrásmegjelölés (credit).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// A számlista. { key } megadásakor (a titkosítási kulcs megvan) a titkosított, repóbeli számok is
// választhatók, különben csak a letöltési linkkel rendelkezők.
export function loadTracks(file = path.join(here, 'zenek.json'), { key = null } = {}) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  const dir = path.dirname(file);
  return (j.tracks || [])
    .filter((t) => t && t.title && t.credit && (t.download || t.file))
    .map((t) => (t.file ? { ...t, file: path.resolve(dir, t.file) } : t))
    .filter((t) => t.download || (key && t.file));
}

// Titkosítás: 'NTZ1' + 12 bájt IV + 16 bájt hitelesítő címke + titkosított adat.
const MAGIC = Buffer.from('NTZ1');

export function trackKey(env = process.env) {
  const raw = String(env.REEL_ZENE_KULCS || '').trim();
  if (!raw) return null;
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32) throw new Error('A REEL_ZENE_KULCS 32 bájtos, base64 kódolású kulcs legyen.');
  return key;
}

export function encryptTrack(buf, key) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), ct]);
}

export function decryptTrack(buf, key) {
  if (buf.length < 32 || !buf.subarray(0, 4).equals(MAGIC)) throw new Error('Nem titkosított zenefájl.');
  const d = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(4, 16));
  d.setAuthTag(buf.subarray(16, 32));
  try {
    return Buffer.concat([d.update(buf.subarray(32)), d.final()]);
  } catch {
    throw new Error('A REEL_ZENE_KULCS nem az a kulcs, amivel a számok titkosítva vannak (rossz kulcs a GitHub-titokban).');
  }
}

// A szám előkészítése a rendereléshez: a repóbeli titkosított fájl visszafejtése, vagy letöltés.
export async function obtainTrack(track, dir, { key = null, fetchImpl } = {}) {
  if (track.file && key) {
    fs.mkdirSync(dir, { recursive: true });
    const out = path.join(dir, `${track.title.replace(/[^\w-]+/g, '_')}.audio`);
    fs.writeFileSync(out, decryptTrack(fs.readFileSync(track.file), key));
    return out;
  }
  if (track.download) return downloadTrack(track, dir, fetchImpl ? { fetchImpl } : undefined);
  throw new Error('A számhoz nincs kulcs és letöltési link sem.');
}

// Determinisztikus "véletlen" választás (pl. a hét hétfője alapján): ugyanarra a hétre mindig
// ugyanaz, és egymás utáni hetekre lehetőleg más szám jut.
export function pickTrack(tracks, seed) {
  if (!tracks.length) return null;
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return tracks[h % tracks.length];
}

// Csak a zene szerzőjének letöltési helyeiről töltünk le.
const ALLOWED = /^https:\/\/(drive\.google\.com|drive\.usercontent\.google\.com|[\w-]+\.googleusercontent\.com)\//;

export async function downloadTrack(track, dir, { fetchImpl = fetch, maxBytes = 60 * 1024 * 1024 } = {}) {
  if (!ALLOWED.test(track.download)) throw new Error(`Nem engedélyezett letöltési hely: ${track.download}`);
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, `${track.title.replace(/[^\w-]+/g, '_')}.audio`);
  if (fs.existsSync(out) && fs.statSync(out).size > 10000) return out;
  let url = track.download;
  for (let hop = 0; hop < 3; hop++) {
    const res = await fetchImpl(url, { redirect: 'follow', signal: AbortSignal.timeout(120000) });
    if (!res.ok) throw new Error(`Letöltés: HTTP ${res.status}`);
    const type = res.headers.get('content-type') || '';
    if (type.includes('text/html')) {
      // A Google Drive nagyobb fájloknál egy megerősítő oldalt ad: abból a valódi letöltési link.
      const html = await res.text();
      const m = html.match(/href="(\/uc\?export=download[^"]+)"/) || html.match(/action="(https:\/\/drive\.usercontent\.google\.com\/download[^"]*)"/);
      if (!m) throw new Error('A letöltési oldal nem adott fájlt (lehet, hogy a link már nem él).');
      const next = new URL(m[1].replace(/&amp;/g, '&'), url);
      // a megerősítő űrlap rejtett mezői
      const inputs = [...html.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)"/g)];
      for (const [, k, v] of inputs) next.searchParams.set(k, v);
      url = next.toString();
      if (!ALLOWED.test(url)) throw new Error('Nem engedélyezett átirányítás.');
      continue;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > maxBytes) throw new Error('A zenefájl túl nagy.');
    if (buf.length < 10000) throw new Error('A zenefájl túl kicsi (hibás letöltés).');
    fs.writeFileSync(out, buf);
    return out;
  }
  throw new Error('Túl sok átirányítás a letöltésnél.');
}

// A hang monó PCM-ként (ffmpeg).
function decode(file, { start = 0, seconds = 90, rate = 11025 } = {}) {
  return new Promise((ok, fail) => {
    const ff = spawn('ffmpeg', ['-v', 'error', '-ss', String(start), '-t', String(seconds), '-i', file, '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-'], { stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = [];
    let err = '';
    ff.stdout.on('data', (d) => chunks.push(d));
    ff.stderr.on('data', (d) => (err += d));
    ff.on('exit', (c) => {
      if (c !== 0) return fail(new Error(`ffmpeg: ${err.slice(0, 200)}`));
      const b = Buffer.concat(chunks);
      ok(new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4)));
    });
  });
}

// Ütemkövetés: energia-alapú "hangindítás" görbe (alacsony és teljes sáv), autokorreláció a
// 60-150 BPM tartományban (a lofi jellemző 70-100 BPM-jére súlyozva), majd a fázis (az első ütem
// helye). Eredmény: { bpm, period (mp), offset (mp, az első ütem a kezdőponttól), confidence }.
export function beatsFromPcm(x, rate = 11025) {
  const hop = 128;
  const win = 512;
  const n = Math.floor((x.length - win) / hop);
  if (n < 200) return null;
  // egyszerű aluláteresztő a lábdobhoz
  const low = new Float32Array(x.length);
  let y = 0;
  const a = Math.exp((-2 * Math.PI * 150) / rate);
  for (let i = 0; i < x.length; i++) low[i] = y = (1 - a) * x[i] + a * y;
  const env = new Float32Array(n);
  let pa = 0;
  let pb = 0;
  for (let f = 0; f < n; f++) {
    let ea = 0;
    let eb = 0;
    const o = f * hop;
    for (let i = 0; i < win; i++) {
      ea += x[o + i] * x[o + i];
      eb += low[o + i] * low[o + i];
    }
    const la = Math.log(1 + 1000 * ea);
    const lb = Math.log(1 + 1000 * eb);
    env[f] = Math.max(0, la - pa) + 1.5 * Math.max(0, lb - pb);
    pa = la;
    pb = lb;
  }
  // a lassú átlag kivonása
  const W = 16;
  const e2 = new Float32Array(n);
  let acc = 0;
  for (let f = 0; f < n; f++) {
    acc += env[f] - (f >= W ? env[f - W] : 0);
    e2[f] = Math.max(0, env[f] - acc / Math.min(f + 1, W));
  }
  const hopSec = hop / rate;
  const lagOf = (bpm) => 60 / bpm / hopSec;
  const ac = (L) => {
    const l0 = Math.floor(L);
    const fr = L - l0;
    let s = 0;
    for (let f = 0; f + l0 + 1 < n; f++) s += e2[f] * ((1 - fr) * e2[f + l0] + fr * e2[f + l0 + 1]);
    return s / (n - l0);
  };
  let best = null;
  const scores = [];
  for (let bpm = 60; bpm <= 150; bpm += 0.25) {
    const prior = Math.exp(-0.5 * (Math.log2(bpm / 88) / 0.6) ** 2);
    // a fél és a dupla tempó is erősíti (metrikus szerkezet)
    const s = (ac(lagOf(bpm)) + 0.5 * ac(lagOf(bpm) * 2) + 0.25 * ac(lagOf(bpm) / 2)) * (0.6 + 0.4 * prior);
    scores.push(s);
    if (!best || s > best.s) best = { bpm, s };
  }
  const mean = scores.reduce((p, c) => p + c, 0) / scores.length;
  // Fázis: finomabb felbontású (64 mintás lépésű) hangindítás-görbén az az eltolás, ahol az
  // ütemekre eső értékek átlaga a legnagyobb.
  const hop2 = 64;
  const win2 = 256;
  const n2 = Math.floor((x.length - win2) / hop2);
  const on = new Float32Array(n2);
  let prev = 0;
  for (let f = 0; f < n2; f++) {
    let e = 0;
    const o = f * hop2;
    for (let i = 0; i < win2; i++) e += x[o + i] * x[o + i];
    const le = Math.log(1 + 1000 * e);
    on[f] = Math.max(0, le - prev);
    prev = le;
  }
  const fr2 = rate / hop2;
  const L2 = (60 / best.bpm) * fr2;
  let bestPh = 0;
  let bestV = -1;
  for (let ph = 0; ph < L2; ph += 0.5) {
    let v = 0;
    let c = 0;
    for (let k = 0; ph + k * L2 < n2 - 1; k++, c++) v += on[Math.floor(ph + k * L2)];
    v /= c || 1;
    if (v > bestV) {
      bestV = v;
      bestPh = ph;
    }
  }
  const period = 60 / best.bpm;
  // az energiaablak miatt a görbe kb. fél ablakkal korábban emelkedik: ezt visszaadjuk
  return { bpm: Math.round(best.bpm * 100) / 100, period, offset: (bestPh / fr2 + win2 / 2 / rate) % period, confidence: best.s / (mean || 1) };
}

// Hol lép be a basszus: a mély sáv (kb. 100 Hz alatt) negyedmásodperces energiája, 2 mp-es
// ablakokban átlagolva; a viszonyítás a szám hangos részeinek szintje (az ablakok 90. percentilise).
// Az első ablak, amelyik 5 dB-en belül van ehhez, és azon belül az első negyedmásodperc, amelyik
// eléri ezt a szintet. Ha a basszus az elejétől szól, 0 (vagy egy-két negyedmásodperc).
export function bassStartFromPcm(x, rate = 11025, { cutoff = 100, margin = 5 } = {}) {
  const a = Math.exp((-2 * Math.PI * cutoff) / rate);
  let y1 = 0;
  let y2 = 0;
  const blk = Math.round(rate / 4);
  const en = [];
  let e = 0;
  let k = 0;
  for (let i = 0; i < x.length; i++) {
    y1 = (1 - a) * x[i] + a * y1;
    y2 = (1 - a) * y1 + a * y2;
    e += y2 * y2;
    if (++k === blk) {
      en.push(e / blk);
      e = k = 0;
    }
  }
  const W = 8;
  if (en.length < W * 4) return 0;
  const db = (v) => 10 * Math.log10(v + 1e-12);
  const win = [];
  for (let i = 0; i + W <= en.length; i++) {
    let s = 0;
    for (let j = 0; j < W; j++) s += en[i + j];
    win.push(db(s / W));
  }
  const ref = win.slice().sort((p, q) => p - q)[Math.floor(win.length * 0.9)];
  const t = win.findIndex((v) => v >= ref - margin);
  if (t <= 0) return 0;
  let j = t;
  while (j < t + W && db(en[j]) < ref - margin) j++;
  return j / 4;
}

// A zene kezdőpontja a videóban: a basszus belépésénél lévő ütem (kicsit előtte, hogy az ütés
// eleje se vesszen el). Ha a basszus az elejétől szól, 0.
export async function findMusicStart(file) {
  const rate = 11025;
  const pcm = await decode(file, { start: 0, seconds: 150, rate });
  const entry = bassStartFromPcm(pcm, rate);
  if (entry < 0.5) return 0;
  // ütemrács a belépés környékéről, és a belépéshez legközelebbi ütés
  const from = Math.max(0, entry - 4);
  const seg = pcm.subarray(Math.floor(from * rate), Math.floor((from + 40) * rate));
  const g = beatsFromPcm(seg, rate);
  let start = entry;
  if (g && g.confidence >= 1.25) {
    const target = entry + 0.1; // a negyedmásodperces blokk közepe táján van a tényleges ütés
    const k = Math.round((target - from - g.offset) / g.period);
    start = from + g.offset + k * g.period;
  }
  return Math.max(0, Math.round((start - 0.03) * 1000) / 1000);
}

export async function analyzeBeats(file, { start = 0 } = {}) {
  const pcm = await decode(file, { start, seconds: 90 });
  const r = beatsFromPcm(pcm);
  // Bizonytalan tempónál nem igazítunk (a videó a szokásos időzítéssel készül).
  if (!r || r.confidence < 1.25) return null;
  return r;
}
