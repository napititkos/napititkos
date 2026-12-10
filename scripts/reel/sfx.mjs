// Hanghatások a videókhoz, programból előállítva (nincs külső hangfájl, nincs licenc):
// - key: modern billentyűzet leütése (rövid, magas „klikk” és egy halk, mély „tokk”), minden leütés
//   kicsit más (hangmagasság, hangerő), hogy ne legyen gépies;
// - space: a szóköz mélyebb, tompább leütése;
// - pop: halk, buborékszerű pattanás (a dobozok előugrásához), dobozonként kicsit feljebb;
// - click: egérkattintás két részben (lenyomás és felengedés).
// writeSfxWav() egy 48 kHz-es sztereó WAV-ot ír a megadott időpontokra; a render.mjs keveri a zenéhez.
import fs from 'node:fs';

const RATE = 48000;

// determinisztikus álvéletlen (ugyanaz a videó mindig ugyanúgy szól)
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

// egyszerű kétpólusú sávszűrő (RBJ biquad) egy mintasorra
function bandpass(x, f0, q) {
  const w = (2 * Math.PI * f0) / RATE, al = Math.sin(w) / (2 * q), cw = Math.cos(w);
  const b0 = al, b2 = -al, a0 = 1 + al, a1 = -2 * cw, a2 = 1 - al;
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = (b0 * x[i] + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

function keySound(r, { space = false } = {}) {
  const n = Math.round(RATE * (space ? 0.07 : 0.045));
  const noise = new Float32Array(n);
  for (let i = 0; i < n; i++) noise[i] = r() * 2 - 1;
  const click = bandpass(noise, (space ? 1800 : 3200) * (0.85 + r() * 0.3), 1.2);
  const thockF = (space ? 120 : 210) * (0.9 + r() * 0.2);
  const out = new Float32Array(n);
  const gain = (space ? 0.85 : 0.7) * (0.8 + r() * 0.4);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const c = click[i] * Math.exp(-t / (space ? 0.006 : 0.0035)) * 2.2;
    const th = Math.sin(2 * Math.PI * thockF * t) * Math.exp(-t / (space ? 0.02 : 0.012)) * 0.55;
    out[i] = (c + th) * gain;
  }
  return out;
}

// base: az alaphang (Hz; a dobozoké 420, mélyebb pattanáshoz kisebb), k: dobozonként 2 félhanggal
// feljebb. A mélyebb pattanás kicsit hosszabban cseng.
function popSound(k, base = 420) {
  const f0 = base * Math.pow(2, (k % 8) * (2 / 12)), f1 = f0 * 1.9;
  const decay = 0.035 * Math.min(1.8, Math.sqrt(420 / base));
  const n = Math.round(RATE * Math.max(0.12, decay * 3.5));
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const f = f1 + (f0 - f1) * Math.exp(-t / 0.018); // gyorsan felcsúszó hang
    ph += (2 * Math.PI * f) / RATE;
    const env = Math.min(1, t / 0.003) * Math.exp(-t / decay);
    out[i] = Math.sin(ph) * env * 0.5;
  }
  return out;
}

// Valósághű egérkattintás, két részből: lenyomás (éles mikrokapcsoló-kattanás, a műanyag ház rövid
// csengésével és egy halk, mély koppanással), majd kb. 90 ms múlva a felengedés (halkabb,
// kicsit magasabb, rövidebb). Mindkettő elején egy nagyon rövid, magas „tick”.
function clickPart(r, { amp, tickF, shellF, thumpF, shellDecay }) {
  const n = Math.round(RATE * 0.05);
  const noise = new Float32Array(n);
  for (let i = 0; i < n; i++) noise[i] = r() * 2 - 1;
  const tick = bandpass(noise, tickF, 1.4);
  const shell = bandpass(noise, shellF, 6);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const att = Math.min(1, t / 0.0002);
    const v = tick[i] * Math.exp(-t / 0.0011) * 3.2
      + shell[i] * Math.exp(-t / shellDecay) * 2.4
      + Math.sin(2 * Math.PI * thumpF * t) * Math.exp(-t / 0.008) * 0.32;
    out[i] = v * att * amp;
  }
  return out;
}
function mouseClick(r) {
  const press = clickPart(r, { amp: 1, tickF: 4200, shellF: 1650, thumpF: 140, shellDecay: 0.0045 });
  const release = clickPart(r, { amp: 0.55, tickF: 5200, shellF: 2100, thumpF: 190, shellDecay: 0.003 });
  const gap = Math.round(RATE * 0.088);
  const out = new Float32Array(gap + release.length);
  for (let i = 0; i < press.length; i++) out[i] += press[i];
  for (let i = 0; i < release.length; i++) out[gap + i] += release[i];
  return out;
}

// events: [{ t (mp), kind: 'key'|'space'|'pop'|'click', i?, f? (pattanás alaphangja, Hz) }]; level: az egész hangsáv hangereje
export function renderSfx(events, duration, { level = 0.35, seed = 7 } = {}) {
  const len = Math.ceil(duration * RATE);
  const mix = new Float32Array(len);
  const r = rng(seed);
  for (const e of events || []) {
    if (!(e.t >= 0) || e.t >= duration) continue;
    const s = e.kind === 'pop' ? popSound(e.i || 0, e.f || 420) : e.kind === 'click' ? mouseClick(r) : keySound(r, { space: e.kind === 'space' });
    const start = Math.round(e.t * RATE);
    // a mélyebb pattanás kicsit hangosabb, hogy ugyanolyan erősnek hallatsszon
    const g = e.kind === 'pop' ? 0.55 * Math.min(1.5, Math.sqrt(420 / (e.f || 420))) : 1;
    for (let i = 0; i < s.length && start + i < len; i++) mix[start + i] += s[i] * g;
  }
  for (let i = 0; i < len; i++) mix[i] = Math.tanh(mix[i] * level * 1.2);
  return mix;
}

// 16 bites, 48 kHz-es sztereó WAV (a két csatorna azonos)
export function writeSfxWav(file, events, duration, opts) {
  const mono = renderSfx(events, duration, opts);
  const data = Buffer.alloc(mono.length * 4);
  for (let i = 0; i < mono.length; i++) {
    const v = Math.max(-1, Math.min(1, mono[i]));
    const s = Math.round(v * 32767);
    data.writeInt16LE(s, i * 4);
    data.writeInt16LE(s, i * 4 + 2);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
  return file;
}
