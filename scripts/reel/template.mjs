// A heti összesítő videó (Reels, 1080×1920) HTML-sablonja. Minden mozgás az idő (t, másodperc)
// tiszta függvénye: a renderelő (render.mjs) a window.seek(t)-t hívja kockánként, majd képet
// készít, így a videó determinisztikus (nincs CSS-animáció, nincs véletlen).
// Felépítés: bevezető (logó, cím, dátum, spoiler-figyelmeztetés) → a hét rejtvényei egyenként
// (a tippekhez tartozó szavak kiemelése szögletes nyilakkal a "Készlet", "Mutató", "Definíció"
// címkékhez, majd a megoldás beúszik a betűdobozokba) → zárókép (Te hányat tudtál megfejteni?).

export const W = 1080;
export const H = 1920;
export const FPS = 30;

// A honlap színei (lib/socialCard.js és app/globals.css), karácsonykor (dec 1-25.) pirosas-zöldes.
export const PALETTES = {
  light: { paper: '#F0F0FC', card: '#FFFFFF', line: '#DCD3E8', tile: '#C9BDD9', ink: '#1F1A2B', soft: '#5A5270', accent: '#8A3D74', iras: '#A98CBA', dot: '#DCD3E8' },
  dark: { paper: '#16121E', card: '#231D2F', line: '#3A3148', tile: '#4A3F5C', ink: '#F0F0FC', soft: '#BDB4CF', accent: '#D9BCD3', iras: '#A98CBA', dot: '#2A2336' },
};
export const PALETTES_XMAS = {
  light: { paper: '#F3F6F2', card: '#FFFFFF', line: '#CFE2D3', tile: '#B9D6C0', ink: '#1F1A2B', soft: '#4D5E52', accent: '#9E2A37', iras: '#C24A57', dot: '#CFE2D3' },
  dark: { paper: '#131A16', card: '#1B2520', line: '#2E4A38', tile: '#3E5E4A', ink: '#F0F4F0', soft: '#B9CDBF', accent: '#F3A3AB', iras: '#E58C95', dot: '#1F2D25' },
};
import { SEASON_THEMES } from '../../lib/seasonPalettes.js';
// Az alkalom (lib/season.js) színei a videóhoz; a régi true a karácsonyi.
export function seasonPalette(theme, xmas) {
  const s = xmas === true ? 'xmas' : typeof xmas === 'string' ? xmas : '';
  const set = s === 'xmas' ? PALETTES_XMAS : SEASON_THEMES[s] || PALETTES;
  return set[theme] || set.dark;
}
export const HL = {
  light: { definicio: ['#DCEFF6', '#2F6F84'], indikator: ['#FBE6D8', '#965935'], fodder: ['#E6E4FA', '#5B56A0'] },
  dark: { definicio: ['#26434E', '#A9DDEC'], indikator: ['#4B3729', '#F2C9A8'], fodder: ['#36345B', '#CFCBF5'] },
};
export const LABELS = { fodder: 'Készlet', indikator: 'Mutató', definicio: 'Definíció' };
// A felfedés sorrendje.
export const ORDER = ['fodder', 'indikator', 'definicio'];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function buildHtml({ data, theme, xmas, fonts, logo, grid = null }) {
  const C = seasonPalette(theme, xmas);
  const hl = HL[theme] || HL.dark;
  const payload = JSON.stringify({ data, theme, xmas, C, hl, LABELS, ORDER, grid }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="hu"><head><meta charset="utf-8">
<style>
@font-face { font-family: 'Fredoka'; src: url(data:font/woff2;base64,${fonts.fredoka}) format('woff2'); font-weight: 300 700; }
@font-face { font-family: 'Nunito'; src: url(data:font/woff2;base64,${fonts.nunito}) format('woff2'); font-weight: 200 1000; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: ${C.paper}; }
body { font-family: 'Nunito', sans-serif; color: ${C.ink}; -webkit-font-smoothing: antialiased; }
#stage { position: relative; width: ${W}px; height: ${H}px; overflow: hidden;
  background-color: ${C.paper};
  background-image: radial-gradient(${C.dot} 2.4px, transparent 2.6px); background-size: 46px 46px; }
#snow { position: absolute; inset: 0; pointer-events: none; }
.scene { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; opacity: 0; will-change: transform, opacity; }
.fredoka { font-family: 'Fredoka', sans-serif; font-weight: 700; }
.center { display: flex; flex-direction: column; align-items: center; }

/* Logó: TITK(O)SÍRÁS, a kos a gyűrűben */
.wm { display: flex; align-items: center; justify-content: center; font-family: 'Fredoka'; font-weight: 700; line-height: 1; color: ${C.ink}; }
.wm .ring { position: relative; flex: none; border-style: solid; border-color: ${C.ink}; border-radius: 50%; }
.wm .ring img { position: absolute; }
.wm .iras { color: ${C.iras}; }

/* Bevezető */
/* A bevezető minden eleme a kép közepének 1080×1080-as négyzetében van (y 420-1500), mert ebből a
   képből lesz a borítókép, és a Facebook / Instagram a hírfolyamban és a profilrácsban négyzetesre
   vagy 4:5-re vágja. */
#intro .site { position: absolute; top: 470px; width: 100%; text-align: center; font-size: 64px; color: ${C.accent}; }
#intro .logo-wrap { position: absolute; top: 575px; left: 0; width: 100%; }
#intro h1 { position: absolute; top: 735px; left: 60px; width: 960px; text-align: center; font-size: 70px; line-height: 1.15; color: ${C.ink}; }
#intro .range { position: absolute; top: 915px; width: 100%; text-align: center; font-size: 46px; color: ${C.soft}; font-weight: 800; letter-spacing: 1px; }
#intro .spoiler { position: absolute; top: 1010px; left: 100px; width: 880px; padding: 38px 56px; border-radius: 40px;
  background: ${C.card}; border: 5px solid ${C.accent}; text-align: center; }
#intro .spoiler .tag { font-size: 60px; color: ${C.accent}; letter-spacing: 4px; margin-bottom: 16px; }
#intro .spoiler p { font-size: 44px; line-height: 1.32; font-weight: 800; }
#intro .spoiler b { color: ${C.accent}; }

/* Rejtvény */
.p-head { position: absolute; top: 150px; left: 0; width: 100%; }
.p-url { position: absolute; left: 0; width: 100%; text-align: center; font-size: 56px; color: ${C.accent}; }
.p-title { margin-top: 30px; font-size: 40px; color: ${C.soft}; font-weight: 800; letter-spacing: 1px; }
.dots { display: flex; gap: 16px; margin-top: 22px; }
.dots i { width: 22px; height: 22px; border-radius: 50%; background: ${C.line}; }
.dots i.on { background: ${C.accent}; transform: scale(1.25); }
.dots i.past { background: ${C.iras}; }
.card { position: absolute; left: 60px; top: 500px; width: 960px; padding: 56px 54px 60px; border-radius: 48px;
  background: ${C.card}; border: 3px solid ${C.line}; }
.p-day { text-align: center; font-size: 40px; color: ${C.soft}; font-weight: 800; margin-bottom: 34px; }
.p-day b { color: ${C.accent}; }
.arrows { position: absolute; left: 0; top: 0; overflow: visible; z-index: 0; }
.clue { position: relative; z-index: 1; text-align: center; line-height: 1.75; font-weight: 800; }
.clue .tk { background-color: ${C.card}; background-repeat: no-repeat; border-radius: 10px; padding: 0 6px; margin: 0 -3px; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
.clue .pt { background-color: ${C.card}; }
/* a szóközök átlátszók: a szavak közötti résben a nyíl szára végig látszik (nem törik ketté) */
.clue .pt.sp { background-color: transparent; }
.clue .en { color: ${C.soft}; white-space: nowrap; background-color: ${C.card}; }
.labels { position: relative; z-index: 1; display: flex; justify-content: space-around; margin-top: 150px; }
.chip { font-family: 'Fredoka'; font-weight: 700; font-size: 42px; padding: 12px 30px; border-radius: 999px; border: 4px solid; opacity: 0; }
.ghost { opacity: 0; }

.sol { position: relative; z-index: 1; margin-top: 50px; padding-top: 40px; border-top: 3px dashed ${C.line}; display: flex; flex-direction: column; align-items: center; }
.sol .lbl { font-family: 'Fredoka'; font-weight: 700; font-size: 46px; color: ${C.accent}; letter-spacing: 3px; margin-bottom: 26px; }
.rows { display: flex; flex-direction: column; align-items: center; }
.row { display: flex; }
.word { display: flex; }
.tile { position: relative; display: flex; align-items: center; justify-content: center; border-style: solid; border-color: ${C.tile}; background: ${C.paper}; overflow: visible; }
.tile span { font-family: 'Fredoka'; font-weight: 700; color: ${C.ink}; opacity: 0; }

/* Zárókép */
/* A zárókép: a napititkos.hu az előző kép aljáról úszik fel ide, nagyobbra nő, alatta a kérdés. */
#outro .url { position: absolute; top: 400px; width: 100%; text-align: center; font-size: 96px; color: ${C.accent}; transform-origin: 50% 0; }
#outro .q { position: absolute; top: 600px; left: 80px; width: 920px; text-align: center; font-size: 100px; line-height: 1.15; color: ${C.ink}; }
#outro .q b { color: ${C.accent}; }
#outro .count { position: absolute; top: 950px; width: 100%; display: flex; justify-content: center; gap: 18px; }
#outro .count i { width: 96px; height: 96px; border-radius: 24px; border: 6px solid ${C.tile}; background: ${C.card};
  display: flex; align-items: center; justify-content: center; font-style: normal; font-family: 'Fredoka'; font-weight: 700; font-size: 50px; color: ${C.soft}; }
#outro .logo-wrap { position: absolute; top: 1170px; left: 0; width: 100%; }
/* A mai rejtvény (megfejtés nélkül) */
.t-label { margin-top: 30px; font-size: 56px; color: ${C.accent}; letter-spacing: 1px; }
.t-q { position: absolute; left: 0; width: 100%; text-align: center; font-size: 68px; color: ${C.ink}; }
</style></head>
<body><div id="stage"><canvas id="snow" width="${W}" height="${H}"></canvas></div>
<script>
const P = ${payload};
const LOGO = ${JSON.stringify(logo)};
${RUNTIME}
</script></body></html>`;
}

// A böngészőben futó rész (felépítés, mérés, idővonal, seek).
const RUNTIME = String.raw`
const { data, C, hl, LABELS, ORDER, xmas } = P;
// Ütemrács (ha a zene tempója ismert): { period: egy ütem mp-ben, offset: az első ütem helye }.
// q(d): a legnagyobb rácsérték, ami nem hosszabb d-nél (egész ütemek; ütemnél rövidebbnél fél,
// negyed... ütem), így az animáció ütemre megy, és sosem lassabb a rács nélkülinél.
const G = P.grid;
const q = (d) => { if (!G) return d; const p = G.period; if (d >= p) return Math.floor(d / p + 1e-6) * p; let s = p; while (s > d + 1e-9) s /= 2; return s; };
const stage = document.getElementById('stage');
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

// Gépelés-animáció: a szöveg betűnként jelenik meg. A még nem gépelt rész láthatatlanul a helyén
// van, ugyanabban a szövegfolyamban (nincs közöttük elválasztó elem), így a sortörés már az első
// betűnél a végleges helyén van, és a sor végi szó nem ugrik át a következő sorba.
const TYPE_CPS = 60;
const typeTime = (text, cps = TYPE_CPS) => Array.from(String(text)).length / cps;
const escT = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function typed(node, text, t0, t, cps = TYPE_CPS) {
  const ch = Array.from(String(text));
  const n = Math.max(0, Math.min(ch.length, Math.floor((t - t0) * cps)));
  if (node.dataset.tk === String(n)) return;
  node.dataset.tk = String(n);
  node.innerHTML = escT(ch.slice(0, n).join('')) + (n < ch.length ? '<span class="ghost">' + escT(ch.slice(n).join('')) + '</span>' : '');
}
// A nyíl függőleges szára egy szó alól indul. Ha egyenesen lefelé az alatta lévő sorok egy szava
// mögött menne át (a kiemelés háttere eltakarná, és a nyíl kettétörtnek látszana), a szón belül
// arrébb csúszik, ahol szabad az út (szóköz vagy sorvég fölé); ha nincs ilyen, marad a közepén.
// lx: a címke közepe. Ha a szár pontosan fölötte is lehet, oda kerül (egyenes nyíl); különben nem
// kerülhet 40 képpontnál közelebb hozzá, mert az apró lépcső a nyílban elcsúszásnak látszana.
function dropX(r, prefer, words, left, lx = null) {
  const below = words.filter((w) => w.top > r.bottom - 2);
  const free = (x) => !below.some((w) => x + left > w.left - 7 && x + left < w.right + 7);
  const lo = r.left - left + 8, hi = r.right - left - 8;
  if (lx !== null && lx >= lo && lx <= hi && free(lx) && Math.abs(lx - prefer) < 60) return lx;
  const ok = (x) => free(x) && (lx === null || Math.abs(x - lx) < 0.5 || Math.abs(x - lx) >= 40);
  if (ok(prefer)) return prefer;
  let best = null;
  for (let x = lo; x <= hi; x += 2) if (ok(x) && (best === null || Math.abs(x - prefer) < Math.abs(best - prefer))) best = x;
  if (best === null) for (let x = lo; x <= hi; x += 2) if (free(x) && (best === null || Math.abs(x - prefer) < Math.abs(best - prefer))) best = x;
  return best === null ? prefer : best;
}
const escH = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const prog = (t, a, d) => clamp((t - a) / d);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeBack = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

function wordmark(F) {
  const ring = Math.round(1.14 * F), border = Math.round(0.12 * F);
  const logo = Math.round((ring - 2 * border) * 1.407);
  const w = el('div', 'wm');
  w.style.fontSize = F + 'px'; w.style.letterSpacing = Math.round(0.03 * F) + 'px';
  w.innerHTML = '<span>TITK</span><span class="ring"></span><span>S</span><span class="iras">ÍRÁS</span>';
  const r = w.querySelector('.ring');
  Object.assign(r.style, { width: ring + 'px', height: ring + 'px', borderWidth: border + 'px', margin: '0 ' + Math.round(0.03 * F) + 'px' });
  const img = new Image(); img.src = LOGO.src;
  const ih = Math.round(logo * LOGO.ratio);
  Object.assign(img.style, { width: logo + 'px', height: ih + 'px', left: ((ring - logo) / 2 - border) + 'px', top: ((ring - logo) / 2 - border - (ih - logo)) + 'px' });
  r.appendChild(img);
  return w;
}

// ---------------------------------------------------------------- jelenetek
const scenes = [];
const N = data.puzzles.length;

// Bevezető
{
  const s = el('section', 'scene'); s.id = 'intro';
  const site = el('div', 'site fredoka', 'napititkos.hu'); s.appendChild(site);
  const lw = el('div', 'logo-wrap center'); lw.appendChild(wordmark(112)); s.appendChild(lw);
  const h1 = el('h1', 'fredoka', 'A hét kriptikus<br>rejtvényei'); s.appendChild(h1);
  const range = el('div', 'range', escH(data.rangeText)); s.appendChild(range);
  const sp = el('div', 'spoiler', '<div class="tag fredoka">SPOILER!</div><p>Ha te magad fejtenéd meg, állítsd meg a videót, vagy látogass el a <b>napititkos.hu</b> oldalra!</p>');
  s.appendChild(sp);
  stage.appendChild(s);
  // A spoiler-figyelmeztetés 1,9 mp-nél jelenik meg (a cím és a dátum előtte): utána átlagos olvasási sebességgel
  // (kb. 14 karakter/mp + 1 mp) elolvasható maradjon.
  const introRead = 1.9 + 1 + sp.textContent.length / 14;
  scenes.push({ kind: 'intro', node: s, dur: Math.max(6.5, introRead + 0.55), minAdv: introRead, parts: { site, lw, h1, range, sp } });
}

// Rejtvények
function tileLayout(answer, availW, tileMax) {
  const words = answer.split(' ').filter(Boolean).map((w) => Array.from(w));
  for (let t = tileMax; t >= 30; t -= 2) {
    const gap = Math.max(5, Math.round(t * 0.12)), wordGap = Math.round(t * 0.45);
    const wpx = (n) => n * t + (n - 1) * gap;
    const chunks = [];
    for (const w of words) {
      if (w.length > 14) for (let i = 0; i < w.length; i += 12) chunks.push(w.slice(i, i + 12));
      else chunks.push(w);
    }
    if (Math.max(...chunks.map((c) => wpx(c.length))) > availW) continue;
    const rows = []; let row = [], used = 0;
    for (const c of chunks) {
      const add = wpx(c.length) + (row.length ? wordGap : 0);
      if (row.length && used + add > availW) { rows.push(row); row = []; used = 0; }
      used += row.length ? wpx(c.length) + wordGap : wpx(c.length);
      row.push(c);
    }
    if (row.length) rows.push(row);
    if (rows.length <= 3) return { rows, t, gap, wordGap, rowGap: Math.round(t * 0.25) };
  }
  return null;
}

data.puzzles.forEach((pz, idx) => {
  const s = el('section', 'scene');
  const head = el('div', 'p-head center');
  head.appendChild(wordmark(122)); // a honlapon a logó a képernyő szélességének ~70%-a
  head.appendChild(el('div', 'p-title', 'A hét kriptikus rejtvényei · ' + (idx + 1) + '/' + N));
  const dots = el('div', 'dots');
  for (let i = 0; i < N; i++) dots.appendChild(el('i', i === idx ? 'on' : i < idx ? 'past' : ''));
  head.appendChild(dots);
  s.appendChild(head);

  const card = el('div', 'card');
  card.appendChild(el('div', 'p-day', '<b>#' + pz.dayNumber + '</b> · ' + escH(pz.weekday) + ' · ' + escH(pz.huDate)));
  const clue = el('div', 'clue');
  const toks = [];
  for (const tk of pz.tokens) {
    if (tk.w < 0) { const pt = el('span', tk.t.trim() ? 'pt' : 'pt sp'); pt.textContent = tk.t; clue.appendChild(pt); continue; }
    const sp = el('span', 'tk'); sp.textContent = tk.t; clue.appendChild(sp);
    toks.push({ node: sp, m: tk.m || [] });
  }
  clue.appendChild(document.createTextNode(' '));
  clue.appendChild(el('span', 'en', escH(pz.enumeration)));
  card.appendChild(clue);
  const types = ORDER.filter((t) => toks.some((x) => x.m.includes(t)));
  const labels = el('div', 'labels');
  const chips = {};
  for (const t of types) {
    const c = el('div', 'chip', LABELS[t]);
    Object.assign(c.style, { background: hl[t][0], color: hl[t][1], borderColor: hl[t][1] });
    labels.appendChild(c); chips[t] = c;
  }
  if (types.length) card.appendChild(labels);
  const sol = el('div', 'sol');
  const lbl = el('div', 'lbl', 'MEGOLDÁS'); sol.appendChild(lbl);
  const rowsEl = el('div', 'rows'); sol.appendChild(rowsEl);
  card.appendChild(sol);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'arrows');
  card.insertBefore(svg, card.firstChild);
  s.appendChild(card);
  const url = el('div', 'p-url fredoka', 'napititkos.hu'); s.appendChild(url);
  stage.appendChild(s);

  // betűdobozok
  const lay = tileLayout(pz.answer, 840, 100) || tileLayout(pz.answer, 840, 60);
  const letters = [];
  rowsEl.style.gap = lay.rowGap + 'px';
  for (const row of lay.rows) {
    const r = el('div', 'row'); r.style.gap = lay.wordGap + 'px';
    for (const w of row) {
      const wd = el('div', 'word'); wd.style.gap = lay.gap + 'px';
      for (const ch of w) {
        const tl = el('div', 'tile');
        Object.assign(tl.style, { width: lay.t + 'px', height: lay.t + 'px', borderWidth: Math.max(3, Math.round(lay.t * 0.06)) + 'px', borderRadius: Math.round(lay.t * 0.21) + 'px' });
        const sp = el('span'); sp.textContent = ch; sp.style.fontSize = Math.round(lay.t * 0.56) + 'px';
        tl.appendChild(sp); wd.appendChild(tl); letters.push({ tile: tl, span: sp });
      }
      r.appendChild(wd);
    }
    rowsEl.appendChild(r);
  }

  // idővonal (a jeleneten belül, másodpercben)
  const tHl0 = q(1.8), step = q(1.6);
  const tAns = tHl0 + types.length * step + q(types.length ? 0.2 : 0.6);
  const tLetters = tAns + q(0.45);
  const per = q(Math.min(0.07, 1.4 / Math.max(1, letters.length)));
  const tDone = tLetters + letters.length * per + q(0.5);
  // a meghatározás és a megoldás elolvasható legyen (kb. 14 karakter/mp + 1 mp)
  const hold = Math.max(2.2, 1 + ((pz.tokens || []).map((x) => x.t).join('').length + (pz.answer || '').length) / 14 - tDone);
  scenes.push({ kind: 'puzzle', node: s, dur: tDone + hold, content: tDone, parts: { head, card, clue, toks, types, chips, svg, lbl, letters, url }, tl: { tHl0, step, tAns, tLetters, per }, fontFit: true });
});

// A mai rejtvény, megfejtés nélkül: „Mai rejtvény”, a dátum, a meghatározás és üres betűdobozok,
// alatta „Te tudod a megoldást?”.
if (data.todayPuzzle && data.todayPuzzle.tokens?.length) {
  const tp = data.todayPuzzle;
  const s = el('section', 'scene');
  const head = el('div', 'p-head center');
  head.appendChild(wordmark(122));
  head.appendChild(el('div', 't-label fredoka', 'Mai rejtvény'));
  s.appendChild(head);
  const card = el('div', 'card');
  card.appendChild(el('div', 'p-day', (tp.dayNumber ? '<b>#' + tp.dayNumber + '</b> · ' : '') + escH(tp.weekday) + ' · ' + escH(tp.huDate)));
  const clue = el('div', 'clue');
  for (const tk of tp.tokens) { const sp = el('span', tk.w < 0 ? (tk.t.trim() ? 'pt' : 'pt sp') : 'tk'); sp.textContent = tk.t; clue.appendChild(sp); }
  clue.appendChild(document.createTextNode(' '));
  clue.appendChild(el('span', 'en', escH(tp.enumeration)));
  card.appendChild(clue);
  // üres betűdobozok a zárójeles számok szerint
  const nums = (String(tp.enumeration).match(/\d+/g) || []).map(Number).filter((n) => n > 0 && n < 30);
  const sol = el('div', 'sol'); const rowsEl = el('div', 'rows'); sol.appendChild(rowsEl); card.appendChild(sol);
  const lay = nums.length ? tileLayout(nums.map((n) => 'X'.repeat(n)).join(' '), 840, 100) || tileLayout(nums.map((n) => 'X'.repeat(n)).join(' '), 840, 60) : null;
  const tiles = [];
  if (lay) {
    rowsEl.style.gap = lay.rowGap + 'px';
    for (const row of lay.rows) {
      const r = el('div', 'row'); r.style.gap = lay.wordGap + 'px';
      for (const w of row) {
        const wd = el('div', 'word'); wd.style.gap = lay.gap + 'px';
        for (let i = 0; i < w.length; i++) {
          const tl = el('div', 'tile');
          Object.assign(tl.style, { width: lay.t + 'px', height: lay.t + 'px', borderWidth: Math.max(3, Math.round(lay.t * 0.06)) + 'px', borderRadius: Math.round(lay.t * 0.21) + 'px' });
          wd.appendChild(tl); tiles.push(tl);
        }
        r.appendChild(wd);
      }
      rowsEl.appendChild(r);
    }
  }
  s.appendChild(card);
  const ask = el('div', 't-q fredoka', 'Te tudod a megoldást?'); s.appendChild(ask);
  const url = el('div', 'p-url fredoka', 'napititkos.hu'); s.appendChild(url);
  stage.appendChild(s);
  const tAsk = q(1.6);
  const read = 1 + (clue.textContent.length + ask.textContent.length) / 14;
  scenes.push({ kind: 'today', node: s, dur: Math.max(tAsk + 2.5, read + 0.6), content: tAsk + 0.5, parts: { head, card, clue, url, ask, tiles }, fontFit: true });
}

// Zárókép
{
  const s = el('section', 'scene'); s.id = 'outro';
  const qEl = el('div', 'q fredoka', 'Te hányat tudtál<br><b>megfejteni?</b>'); s.appendChild(qEl);
  const count = el('div', 'count');
  const cells = [];
  for (let i = 0; i < N; i++) { const c = el('i', '', String(i + 1)); count.appendChild(c); cells.push(c); }
  s.appendChild(count);
  const lw = el('div', 'logo-wrap center'); lw.appendChild(wordmark(96)); s.appendChild(lw);
  const url = el('div', 'url fredoka', 'napititkos.hu'); s.appendChild(url);
  stage.appendChild(s);
  // UP: amíg a napititkos.hu felúszik (közben minden más elhalványul); utána jön a kérdés.
  const UP = q(1.1);
  scenes.push({ kind: 'outro', node: s, dur: 4.6 + UP, up: UP, parts: { q: qEl, cells, lw, url } });
}

// ---------------------------------------------------------------- mérés (a betűk betöltése után)
const CARD_TOP = 500;
const SAFE_BOTTOM = 1440; // a Reels felülete (felirat, gombok) alul eltakarja a képet; alatta a napititkos.hu
function fit(sc) {
  const { card, clue, url } = sc.parts;
  card.style.top = CARD_TOP + 'px';
  sc.node.style.opacity = 1;
  const len = clue.textContent.length;
  let fs = len <= 50 ? 66 : len <= 90 ? 58 : len <= 140 ? 50 : 44;
  for (; fs >= 34; fs -= 2) {
    clue.style.fontSize = fs + 'px';
    if (card.offsetTop + card.offsetHeight <= SAFE_BOTTOM) break;
  }
  // függőlegesen a rendelkezésre álló sávban középre
  const room = SAFE_BOTTOM - CARD_TOP - card.offsetHeight;
  if (room > 0) card.style.top = (CARD_TOP + Math.round(room * 0.3)) + 'px';
  if (sc.parts.ask) {
    sc.parts.ask.style.top = (card.offsetTop + card.offsetHeight + 40) + 'px';
    url.style.top = (sc.parts.ask.offsetTop + sc.parts.ask.offsetHeight + 30) + 'px';
  } else url.style.top = (card.offsetTop + card.offsetHeight + 40) + 'px';
}
function measure(sc) {
  const { card, toks, types, chips, svg } = sc.parts;
  const cr = card.getBoundingClientRect();
  svg.setAttribute('width', cr.width); svg.setAttribute('height', cr.height);
  svg.setAttribute('viewBox', '0 0 ' + cr.width + ' ' + cr.height);
  // a koordináták az SVG saját bal felső sarkához mérve (a kártya kerete miatt az eltolódna)
  const or = svg.getBoundingClientRect();
  const clueBottom = sc.parts.clue.getBoundingClientRect().bottom - or.top;
  sc.paths = {};
  const words = [];
  for (const n of sc.parts.clue.children) for (const r of n.getClientRects()) if (r.width > 4 && n.textContent.trim()) words.push(r);
  types.forEach((t, li) => {
    const col = hl[t][1];
    const laneY = clueBottom + 26 + li * 34;
    const ch = chips[t].getBoundingClientRect();
    const lx = ch.left + ch.width / 2 - or.left, ly = ch.top - or.top - 4;
    const xs = [lx];
    const mk = (d) => {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', col);
      p.setAttribute('stroke-width', '6'); p.setAttribute('stroke-linecap', 'square');
      p.setAttribute('pathLength', '1'); p.style.strokeDasharray = '1 1'; p.style.strokeDashoffset = '1';
      svg.appendChild(p); return p;
    };
    const drops = [];
    for (const tk of toks) {
      if (!tk.m.includes(t)) continue;
      const rects = tk.node.getClientRects();
      const r = rects[rects.length - 1];
      const x = dropX(r, r.left + r.width / 2 - or.left + (tk.m.length > 1 ? (tk.m.indexOf(t) - (tk.m.length - 1) / 2) * 16 : 0), words, or.left, lx);
      drops.push(mk('M' + x.toFixed(1) + ' ' + (r.bottom - or.top - 2).toFixed(1) + 'V' + laneY.toFixed(1)));
      xs.push(x);
    }
    const lane = mk('M' + Math.min(...xs).toFixed(1) + ' ' + laneY.toFixed(1) + 'H' + Math.max(...xs).toFixed(1));
    const down = mk('M' + lx.toFixed(1) + ' ' + laneY.toFixed(1) + 'V' + (ly - 10).toFixed(1));
    const head = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    head.setAttribute('d', 'M' + (lx - 16) + ' ' + (ly - 22) + 'L' + lx + ' ' + ly + 'L' + (lx + 16) + ' ' + (ly - 22) + 'Z');
    head.setAttribute('fill', col);
    svg.appendChild(head);
    sc.paths[t] = { drops, lane, down, head };
  });
}

// ---------------------------------------------------------------- idővonal
let T = 0;
const OVER = q(0.8); // átúszás két jelenet között
// A jelenetek kezdete: rács nélkül a jelenet hossza mínusz az átúszás; ütemráccsal minden jelenet
// ütemre kezdődik (az első rejtvény az első ütemek egyikén), és egyik sem tart tovább, mint rács nélkül.
scenes.forEach((sc, i) => {
  sc.start = T;
  if (i === scenes.length - 1) { sc.dur = q(sc.dur); T += sc.dur; return; }
  let adv = sc.dur - OVER;
  if (G) {
    const p = G.period;
    if (sc.kind === 'intro') { const k = Math.ceil((Math.max(adv - p, sc.minAdv || 0) - G.offset) / p - 1e-6); adv = Math.max(0, k) * p + G.offset; if (adv < p) adv += p; }
    else adv = Math.max(Math.ceil((sc.content || 0) / p - 1e-6) * p, Math.floor(adv / p + 1e-6) * p);
  }
  sc.dur = adv + OVER;
  T += adv;
});
window.DURATION = T;
// ellenőrzéshez: a jelenetek kezdete és a rejtvények kiemeléseinek időpontjai
window.TIMELINE = scenes.map((sc) => ({ kind: sc.kind, start: sc.start, ...(sc.tl ? { hl: sc.parts.types.map((_, k) => sc.start + sc.tl.tHl0 + k * sc.tl.step), ans: sc.start + sc.tl.tAns } : {}) }));

// ---------------------------------------------------------------- hópelyhek (karácsonykor)
const snow = document.getElementById('snow');
const sctx = snow.getContext('2d');
const flakes = [];
{ let s = 11; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 70; i++) flakes.push({ x: rnd() * 1080, y: rnd() * 1920, z: 10 + rnd() * 22, v: 40 + rnd() * 70, a: rnd() * 6.28, w: 20 + rnd() * 40 }); }
function drawSnow(t) {
  sctx.clearRect(0, 0, 1080, 1920);
  if (xmas !== true && xmas !== 'xmas') return; // csak karácsonykor havazik
  sctx.strokeStyle = C.soft; sctx.globalAlpha = 0.35; sctx.lineCap = 'round';
  for (const f of flakes) {
    const y = (f.y + t * f.v) % 2000 - 40;
    const x = f.x + Math.sin(t * 0.8 + f.a) * f.w;
    const r = f.z / 2; sctx.lineWidth = Math.max(1.4, f.z / 12);
    sctx.save(); sctx.translate(x, y); sctx.rotate(t * 0.3 + f.a);
    for (let k = 0; k < 3; k++) { sctx.rotate(Math.PI / 3); sctx.beginPath(); sctx.moveTo(-r, 0); sctx.lineTo(r, 0); sctx.stroke(); }
    sctx.restore();
  }
}

// ---------------------------------------------------------------- seek
function sceneAlpha(sc, i, t) {
  const lt = t - sc.start;
  // az előző jelenet az átúszás első felében elhalványul, az új csak a második felében jelenik meg
  // (nem látszanak egymáson)
  const inP = i === 0 ? 1 : easeInOut(prog(lt, OVER / 2, OVER / 2));
  const outP = i === scenes.length - 1 ? 0 : easeInOut(prog(lt, sc.dur - OVER, OVER / 2));
  return { lt, inP, outP };
}
function hlStyle(tk, sc, lt) {
  const active = tk.m.filter((t) => lt >= sc.tl.tHl0 + sc.parts.types.indexOf(t) * sc.tl.step);
  if (!active.length) { tk.node.style.backgroundImage = 'none'; tk.node.style.color = ''; return; }
  const last = active[active.length - 1];
  const p = easeOut(prog(lt, sc.tl.tHl0 + sc.parts.types.indexOf(last) * sc.tl.step, 0.35));
  const prev = active.slice(0, -1);
  const grad = (list) => list.length === 1 ? 'linear-gradient(' + hl[list[0]][0] + ',' + hl[list[0]][0] + ')'
    : 'repeating-linear-gradient(135deg,' + list.map((t, i) => hl[t][0] + ' ' + i * 10 + 'px ' + (i + 1) * 10 + 'px').join(',') + ')';
  // a korábbi kiemelés teljes, az új balról jobbra húzódik rá
  tk.node.style.backgroundImage = grad(active) + (prev.length ? ',' + grad(prev) : '');
  tk.node.style.backgroundSize = (p * 100) + '% 100%' + (prev.length ? ',100% 100%' : '');
  tk.node.style.color = active.length === 1 ? hl[last][1] : C.ink;
}
window.seek = function (t) {
  drawSnow(t);
  scenes.forEach((sc, i) => {
    const { lt, inP, outP } = sceneAlpha(sc, i, t);
    const visible = lt > -0.01 && lt < sc.dur + 0.01;
    // a zárókép nem úszik be: a napititkos.hu felirata az előző kép helyéről indul
    const inA = sc.kind === 'outro' && sc.urlFrom ? 1 : inP;
    sc.node.style.opacity = visible ? String(Math.min(inA, 1 - outP)) : '0';
    if (!visible) return;
    sc.node.style.transform = sc.kind === 'outro' && sc.urlFrom ? 'none' : 'scale(' + (0.97 + 0.03 * inP) + ')';
    const P2 = sc.parts;
    // az előző kép napititkos.hu felirata a zárókép kezdetekor átadja a helyét a felúszónak
    if (sc.urlHand && P2.url) P2.url.style.opacity = t >= sc.urlHand.start ? '0' : '1';
    if (sc.kind === 'intro') {
      P2.site.style.opacity = prog(lt, q(0.05), 0.4); P2.site.style.transform = 'translateY(' + (1 - easeOut(prog(lt, q(0.05), 0.5))) * -40 + 'px)';
      const a = easeBack(prog(lt, q(0.2), 0.7));
      P2.lw.style.transform = 'scale(' + (0.6 + 0.4 * a) + ')'; P2.lw.style.opacity = prog(lt, q(0.2), 0.4);
      P2.h1.style.opacity = prog(lt, q(0.7), 0.5); P2.h1.style.transform = 'translateY(' + (1 - easeOut(prog(lt, q(0.7), 0.5))) * 40 + 'px)';
      P2.range.style.opacity = prog(lt, q(1.0), 0.5);
      const b = easeBack(prog(lt, q(1.6), 0.6));
      P2.sp.style.opacity = prog(lt, q(1.6), 0.3); P2.sp.style.transform = 'scale(' + (0.85 + 0.15 * b) + ')';
    } else if (sc.kind === 'puzzle') {
      const { tl } = sc;
      for (const tk of P2.toks) hlStyle(tk, sc, lt);
      P2.types.forEach((ty, k) => {
        const t0 = tl.tHl0 + k * tl.step;
        const A = sc.paths[ty];
        const d1 = easeOut(prog(lt, t0 + 0.2, 0.3)), d2 = easeInOut(prog(lt, t0 + 0.5, 0.25)), d3 = easeOut(prog(lt, t0 + 0.75, 0.2));
        for (const d of A.drops) d.style.strokeDashoffset = String(1 - d1);
        A.lane.style.strokeDashoffset = String(1 - d2);
        A.down.style.strokeDashoffset = String(1 - d3);
        A.head.style.opacity = d3 >= 0.98 ? 1 : 0;
        const cp = prog(lt, t0 + 0.85, 0.35);
        P2.chips[ty].style.opacity = cp;
        P2.chips[ty].style.transform = 'scale(' + (0.6 + 0.4 * easeBack(cp)) + ')';
        typed(P2.chips[ty], LABELS[ty], t0 + 0.95, lt, 40);
      });
      const lp = easeOut(prog(lt, tl.tAns, 0.45));
      P2.lbl.style.opacity = lp; P2.lbl.style.transform = 'translateY(' + (1 - lp) * -50 + 'px)';
      typed(P2.lbl, 'MEGOLDÁS', tl.tAns + 0.1, lt, 40);
      P2.letters.forEach((L, k) => {
        const p = prog(lt, tl.tLetters + k * tl.per, 0.5);
        L.span.style.opacity = clamp(p * 3);
        L.span.style.transform = 'translateY(' + (1 - easeBack(p)) * -140 + 'px)';
        L.tile.style.borderColor = p >= 1 ? C.accent : '';
        L.tile.style.background = p >= 1 ? C.card : '';
      });
    } else if (sc.kind === 'today') {
      const ap = easeBack(prog(lt, q(1.6), 0.5));
      P2.ask.style.opacity = prog(lt, q(1.6), 0.35); P2.ask.style.transform = 'scale(' + (0.8 + 0.2 * ap) + ')';
    } else if (sc.kind === 'outro') {
      // 1. a napititkos.hu felúszik és megnő (közben az előző kép többi része elhalványul)
      const U = sc.urlFrom ? sc.up : 0;
      if (sc.urlFrom) {
        const m = easeInOut(prog(lt, 0, U));
        const sc0 = sc.urlFrom.s + (1 - sc.urlFrom.s) * m;
        P2.url.style.opacity = '1';
        P2.url.style.transform = 'translateY(' + (sc.urlFrom.dy * (1 - m)).toFixed(1) + 'px) scale(' + sc0.toFixed(4) + ')';
      } else P2.url.style.opacity = prog(lt, 0, 0.4);
      // 2. alatta a kérdés, a számok és a logó
      const a = easeBack(prog(lt, U + q(0.15), 0.6));
      P2.q.style.opacity = prog(lt, U + q(0.15), 0.4); P2.q.style.transform = 'scale(' + (0.8 + 0.2 * a) + ')';
      P2.cells.forEach((c, k) => { const p = prog(lt, U + q(0.7) + k * q(0.12), 0.35); c.style.opacity = p; c.style.transform = 'translateY(' + (1 - easeBack(p)) * -60 + 'px)'; });
      P2.lw.style.opacity = prog(lt, U + q(1.8), 0.5);
    }
  });
};

window.READY = (async () => {
  await document.fonts.ready;
  // Minden magyar ékezetes betűnek a beágyazott betűkészletből kell jönnie (nem tartalék betűtípusból).
  const HU = 'áéíóöőúüűÁÉÍÓÖŐÚÜŰ';
  for (const f of ['700 40px Fredoka', '800 40px Nunito']) {
    await document.fonts.load(f, HU);
    if (!document.fonts.check(f, HU)) throw new Error('Hiányzó betűkészlet: ' + f);
  }
  await Promise.all([...document.images].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; }))));
  for (const sc of scenes) if (sc.kind === 'puzzle') { fit(sc); measure(sc); sc.node.style.opacity = 0; }
  for (const sc of scenes) if (sc.kind === 'today') { fit(sc); sc.node.style.opacity = 0; }
  // a zárókép napititkos.hu felirata az előző jelenet aljáról indul (annak helyéről és méretéről)
  const oi = scenes.findIndex((sc) => sc.kind === 'outro');
  const prevSc = scenes[oi - 1];
  if (oi > 0 && prevSc.parts.url) {
    const o = scenes[oi];
    const from = prevSc.parts.url, to = o.parts.url;
    o.urlFrom = { dy: from.offsetTop - to.offsetTop, s: parseFloat(getComputedStyle(from).fontSize) / parseFloat(getComputedStyle(to).fontSize) };
    prevSc.urlHand = o;
  }
  // hanghatások (render.mjs keveri a zenéhez): buborékszerű pattanás minden felugró elemnél, a
  // napi videóéhoz hasonlóan; a feliratok mélyebben (soronként kicsit eltérő mélységgel), a
  // dobozok / betűk / számok magasabban, egymás után emelkedve
  const sfx = [];
  const pop = (t, f, i) => { if (t >= 0) sfx.push({ t: t + 0.03, kind: 'pop', ...(f ? { f } : {}), ...(i != null ? { i } : {}) }); };
  for (const sc of scenes) {
    const S = sc.start;
    if (sc.kind === 'intro') {
      pop(S + q(0.2), 190); pop(S + q(0.7), 205); pop(S + q(1.6), 180);
    } else if (sc.kind === 'puzzle') {
      const { tl } = sc;
      sc.parts.types.forEach((ty, k) => pop(S + tl.tHl0 + k * tl.step + 0.85, 300 + (k % 3) * 15));
      pop(S + tl.tAns, 215);
      sc.parts.letters.forEach((L, k) => pop(S + tl.tLetters + k * tl.per, null, k));
    } else if (sc.kind === 'today') {
      pop(S + q(1.6), 205);
    } else if (sc.kind === 'outro') {
      const U = sc.urlFrom ? sc.up : 0;
      pop(S + U + q(0.15), 195);
      sc.parts.cells.forEach((c, k) => pop(S + U + q(0.7) + k * q(0.12), null, k));
    }
  }
  window.SFX = sfx;
  window.seek(0);
  return window.DURATION;
})();
`;
