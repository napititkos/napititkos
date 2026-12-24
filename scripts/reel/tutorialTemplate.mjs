// A tutorial-videók (Kisokos-epizódok, 1080×1920) HTML-sablonja. Mint a heti videónál, minden mozgás
// az idő tiszta függvénye (window.seek(t)), így a renderelés determinisztikus.
// Felépítés: nyitókép (napititkos.hu, a játék neve, KISOKOS, a rész címe) → a tábla és alatta a kos
// buboréka, lépésenként ("beat") új felirattal és mozgással → zárókép (Próbáld ki te is!).
import { HL, LABELS, W, H, seasonPalette } from './template.mjs';
import { HOW } from '../../lib/tutorialReel.js';

export function buildTutorialHtml({ data, theme, xmas, fonts, logo, grid = null }) {
  const C = seasonPalette(theme, xmas);
  const hl = HL[theme] || HL.dark;
  // A KISOKOS címke a honlap elsődleges gombszínével (fehér betűvel mindkét témában jól olvasható).
  const sn = xmas === true ? 'xmas' : xmas || '';
  const pillBg = sn === 'xmas' ? (theme === 'dark' ? '#B5404C' : '#A8323F') : { halloween: '#B04A10', party: '#2B55B5', easter: '#BC3C74' }[sn] || '#8E4C80';
  const payload = JSON.stringify({ data, theme, xmas, C, hl, LABELS, grid, how: HOW }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="hu"><head><meta charset="utf-8">
<style>
@font-face { font-family: 'Fredoka'; src: url(data:font/woff2;base64,${fonts.fredoka}) format('woff2'); font-weight: 300 700; }
@font-face { font-family: 'Nunito'; src: url(data:font/woff2;base64,${fonts.nunito}) format('woff2'); font-weight: 200 1000; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: ${C.paper}; }
body { font-family: 'Nunito', sans-serif; color: ${C.ink}; -webkit-font-smoothing: antialiased; }
#stage { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; background-color: ${C.paper};
  background-image: radial-gradient(${C.dot} 2.4px, transparent 2.6px); background-size: 46px 46px; }
#snow { position: absolute; inset: 0; pointer-events: none; }
.scene { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; opacity: 0; }
.fredoka { font-family: 'Fredoka', sans-serif; font-weight: 700; }
.center { display: flex; flex-direction: column; align-items: center; }
/* A játékok logói, mint a honlapon (components/Wordmark.js): a kos a gyűrűben az O helyén. */
.wm { display: flex; align-items: center; justify-content: center; font-family: 'Fredoka'; font-weight: 700; line-height: 1; letter-spacing: 0.03em; white-space: nowrap; color: ${C.ink}; }
.wm .iras { color: ${C.iras}; }
.wm .ring { position: relative; flex: none; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box;
  width: 1.14em; height: 1.14em; margin: 0 0.03em; border: 0.12em solid ${C.ink}; border-radius: 50%; }
.wm .ring.bare { border-color: transparent; }
.wm .ring img { position: relative; z-index: 1; flex: none; }
.acc-letter { position: relative; display: inline-block; }
.acc-clip { position: absolute; left: 0; top: -0.1em; width: 100%; height: 0.24em; overflow: hidden; line-height: 1; }
.acc-clip > span { position: absolute; left: 0; top: 0.1em; line-height: 1; }
.acc-letter .acc-clip.acc-l { left: -0.15em; transform: scaleX(0.72); }
.acc-letter .acc-clip.acc-r { left: 0.13em; transform: scaleX(0.72); }
.ring .acc-clip { top: -0.37em; left: 50%; width: 0.72em; margin-left: -0.3em; z-index: 3; color: ${C.ink}; }
.pill { display: inline-block; font-family: 'Fredoka'; font-weight: 700; letter-spacing: 4px; color: #fff; background: ${pillBg}; border-radius: 999px; }
.part { font-weight: 800; color: ${C.soft}; text-align: center; }

/* A nyitókép minden eleme a kép közepének 1080×1080-as négyzetében van (y 420-1500): ebből lesz a
   borítókép, és a Facebook / Instagram négyzetesre vagy 4:5-re vágja. */
#title .site { position: absolute; top: 540px; width: 100%; text-align: center; font-size: 76px; color: ${C.accent}; }
#title .name { position: absolute; top: 750px; width: 100%; }
#title .kis { position: absolute; top: 990px; width: 100%; text-align: center; }
#title .kis .pill { font-size: 64px; padding: 14px 46px; }
#title .part { position: absolute; top: 1150px; width: 100%; font-size: 62px; }
#title .how { position: absolute; top: 1270px; width: 100%; text-align: center; font-size: 54px; color: ${C.ink}; }

#main .head { position: absolute; top: 150px; left: 0; width: 100%; }
#main .head .pill { font-size: 34px; padding: 8px 26px; margin-top: 22px; }
#main .head .part { font-size: 38px; margin-top: 14px; }
#main .board { position: absolute; left: 0; top: 440px; width: 100%; height: 760px; }
.bubble { position: absolute; left: 60px; top: 1230px; width: 960px; min-height: 250px; padding: 34px 40px 34px 190px; border-radius: 44px;
  background: ${C.card}; border: 3px solid ${C.line}; }
.bubble img { position: absolute; left: 30px; top: 50%; transform: translateY(-50%); width: 130px; }
.bubble .txt { position: relative; font-size: 44px; line-height: 1.32; font-weight: 800; color: ${C.ink}; }
.bubble .txt > span { position: absolute; left: 0; top: 0; width: 100%; }
.ghost { opacity: 0; }

#main .url { position: absolute; left: 0; width: 100%; top: 1545px; text-align: center; font-size: 52px; color: ${C.accent}; }
/* fejezetjelző (több feladatos szakaszoknál) */
.chapters { position: absolute; left: 110px; top: 1660px; width: 860px; display: flex; gap: 16px; }
.chap { position: relative; height: 16px; border-radius: 999px; background: ${C.line}; flex-basis: 0; }
.chap i { position: absolute; left: 0; top: 0; height: 100%; border-radius: 999px; background: ${C.accent}; }
.chap span { position: absolute; left: 0; top: 30px; width: 100%; text-align: center; font-family: 'Fredoka'; font-weight: 700; font-size: 32px; color: ${C.soft}; }
/* a rejtvény három része */
.comp { position: absolute; left: 0; top: 60px; width: 100%; display: flex; flex-direction: column; align-items: center; gap: 70px; opacity: 0; }
.chip.comp-chip { font-size: 84px; padding: 22px 64px; border-width: 6px; }

#outro .q { position: absolute; top: 560px; width: 100%; text-align: center; font-size: 104px; color: ${C.ink}; }
#outro .u { position: absolute; top: 760px; width: 100%; text-align: center; font-size: 66px; color: ${C.accent}; }
#outro .lw { position: absolute; top: 960px; width: 100%; }

/* titkosírás tábla (mint a heti videóban) */
.card { position: absolute; left: 60px; top: 0; width: 960px; padding: 46px 50px 50px; border-radius: 48px; background: ${C.card}; border: 3px solid ${C.line}; }
.arrows { position: absolute; left: 0; top: 0; overflow: visible; z-index: 0; }
.clue { position: relative; z-index: 1; text-align: center; line-height: 1.75; font-weight: 800; }
.clue .tk, .clue .pt, .clue .en { background-color: ${C.card}; }
/* a szóközök átlátszók: a szavak közötti résben a nyíl szára végig látszik (nem törik ketté) */
.clue .pt.sp { background-color: transparent; }
.clue .tk { background-repeat: no-repeat; border-radius: 10px; padding: 0 6px; margin: 0 -3px; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
.clue .en { color: ${C.soft}; white-space: nowrap; display: inline-block; padding: 0 0.12em; margin-left: 0.1em; transform-origin: 50% 55%; }
.labels { position: relative; z-index: 1; display: flex; justify-content: space-around; margin-top: 140px; }
.chip { font-family: 'Fredoka'; font-weight: 700; font-size: 40px; padding: 10px 28px; border-radius: 999px; border: 4px solid; opacity: 0; }
.sol { position: relative; z-index: 1; margin-top: 40px; padding-top: 34px; border-top: 3px dashed ${C.line}; display: flex; flex-direction: column; align-items: center; }
.sol .lbl { font-family: 'Fredoka'; font-weight: 700; font-size: 42px; color: ${C.accent}; letter-spacing: 3px; margin-bottom: 22px; opacity: 0; }
.tiles { display: flex; flex-direction: column; align-items: center; }
.trow, .tword { display: flex; }
.tile { position: relative; display: flex; align-items: center; justify-content: center; border-style: solid; border-color: ${C.tile}; background: ${C.paper}; }
.tile span { font-family: 'Fredoka'; font-weight: 700; color: ${C.ink}; }

/* szókereső */
.szo-grid { position: absolute; left: 255px; top: 0; width: 570px; height: 570px; }
.szo-cell { position: absolute; width: 170px; height: 170px; border-radius: 36px; background: ${C.card}; border: 5px solid ${C.tile};
  display: flex; align-items: center; justify-content: center; font-family: 'Fredoka'; font-weight: 700; font-size: 94px; color: ${C.ink}; }
.szo-line { position: absolute; left: 0; top: 0; overflow: visible; }
.szo-found { position: absolute; left: 60px; top: 600px; width: 960px; display: flex; justify-content: center; gap: 18px; flex-wrap: wrap; }
.szo-word { font-family: 'Fredoka'; font-weight: 700; font-size: 40px; padding: 8px 22px; border-radius: 999px; background: ${C.card}; border: 3px solid ${C.line}; color: ${C.ink}; opacity: 0; }
.szo-word b { color: ${C.accent}; margin-left: 10px; }
.szo-bar { position: absolute; left: 160px; top: 630px; width: 760px; height: 34px; border-radius: 999px; background: ${C.line}; opacity: 0; }
.szo-bar i { position: absolute; left: 0; top: 0; height: 100%; border-radius: 999px; background: ${C.accent}; }
.szo-bar .star { position: absolute; top: -26px; width: 80px; height: 80px; margin-left: -40px; font-size: 64px; line-height: 80px; text-align: center; color: ${C.tile}; }

/* szólánc */
.szl { position: absolute; left: 0; top: 0; width: 100%; display: flex; flex-direction: column; align-items: center; gap: 22px; }
.szl-row { display: flex; gap: 16px; }
.szl-tile { width: 128px; height: 128px; border-radius: 26px; border: 5px solid ${C.tile}; background: ${C.card}; display: flex; align-items: center; justify-content: center;
  font-family: 'Fredoka'; font-weight: 700; font-size: 74px; color: ${C.ink}; }
.szl-lab { font-family: 'Fredoka'; font-weight: 700; font-size: 32px; color: ${C.soft}; letter-spacing: 3px; }

/* sudoku */
.sdk { position: absolute; left: 240px; top: 0; width: 600px; height: 600px; border: 6px solid ${C.ink}; border-radius: 18px; overflow: hidden; background: ${C.card}; }
.sdk-c { position: absolute; width: 100px; height: 100px; display: flex; align-items: center; justify-content: center; font-family: 'Fredoka'; font-size: 60px; color: ${C.ink}; }
.sdk-c.given { font-weight: 700; }
.sdk-c.user { font-weight: 600; color: ${C.accent}; }
.sdk-notes { position: absolute; inset: 6px; display: grid; grid-template-columns: repeat(3, 1fr); font-size: 26px; font-weight: 700; color: ${C.soft}; text-align: center; line-height: 29px; }
.sdk-lines { position: absolute; left: 0; top: 0; }
.sdk-lv { position: absolute; left: 60px; top: 0; width: 960px; display: flex; justify-content: center; gap: 10px; opacity: 0; }
.sdk-lv span { font-family: 'Fredoka'; font-weight: 700; font-size: 32px; padding: 6px 10px; line-height: 1.15; border-radius: 14px; background: ${C.card}; border: 3px solid ${C.line}; text-align: center; min-width: 116px; }

/* mini */
.mini { position: absolute; left: 272px; top: 110px; width: 540px; height: 540px; }
.mini-c { position: absolute; width: 110px; height: 110px; border: 3px solid ${theme === 'dark' ? C.tile : C.ink}; background: ${C.card}; display: flex; align-items: center; justify-content: center;
  font-family: 'Fredoka'; font-weight: 700; font-size: 64px; color: ${C.ink}; }
.mini-c.black { background: ${theme === 'dark' ? '#07060A' : C.ink}; border-color: ${theme === 'dark' ? '#07060A' : C.ink}; }
.mini-clue { position: absolute; left: 60px; top: 0; width: 960px; text-align: center; font-family: 'Fredoka'; font-weight: 700; font-size: 44px; color: ${C.ink};
  background: ${C.card}; border: 3px solid ${C.line}; border-radius: 26px; padding: 18px 20px; opacity: 0; }
</style></head>
<body><div id="stage"><canvas id="snow" width="${W}" height="${H}"></canvas></div>
<script>
const P = ${payload};
const LOGO = ${JSON.stringify(logo)};
${RUNTIME}
</script></body></html>`;
}

const RUNTIME = String.raw`
const { data, C, hl, LABELS, xmas } = P;
// Ütemrács (lásd template.mjs): q(d) a legnagyobb, d-nél nem hosszabb rácsérték.
const G = P.grid;
const q = (d) => { if (!G) return d; const p = G.period; if (d >= p) return Math.floor(d / p + 1e-6) * p; let s = p; while (s > d + 1e-9) s /= 2; return s; };
const ep = data.episode;
const stage = document.getElementById('stage');
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const prog = (t, a, d) => clamp((t - a) / d);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeBack = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const SVGNS = 'http://www.w3.org/2000/svg';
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


function ramImg(w) { const i = new Image(); i.src = LOGO.src; i.style.width = w + 'px'; i.style.height = Math.round(w * LOGO.ratio) + 'px'; return i; }
// A játékok logói (mint a honlapon, components/Wordmark.js): a kos a gyűrűben az O / Ó helyén, a
// Heti Mininél keret nélkül a két szó között. Az ékezetek (Ó a gyűrűn, Ő) a betűtípus Ó betűjéből
// kivágva, mert a Fredokából hiányzik az Ő.
const ACC = (cls) => '<span class="acc-clip ' + (cls || '') + '"><span>Ó</span></span>';
const ODBL = '<span class="acc-letter">O' + ACC('acc-l') + ACC('acc-r') + '</span>';
const MARKS = {
  titkos: ['TITK', '', 'S<span class="iras">ÍRÁS</span>'],
  szo: ['SZ', 'acute', '<span class="iras">KERES' + ODBL + '</span>'],
  szolanc: ['SZ', 'acute', '<span class="iras">LÁNC</span>'],
  sudoku: ['SUD', '', '<span class="iras">KU</span>'],
  mini: ['HETI', 'bare', '<span class="iras">MINI</span>'],
};
function wordmark(F, game = ep.game) {
  const [left, ring, right] = MARKS[game] || MARKS.titkos;
  const w = el('div', 'wm');
  w.style.fontSize = F + 'px';
  w.innerHTML = '<span>' + left + '</span><span class="ring' + (ring === 'bare' ? ' bare' : '') + '">' + (ring === 'acute' ? ACC() : '') + '</span><span>' + right + '</span>';
  // a kos képe: a korong a kép 71,06%-a, ezért a kép a gyűrű belsejének 140,7%-a
  const inner = 0.9 * F; const lw = Math.round(inner * 1.407);
  const img = new Image(); img.src = LOGO.src; img.style.width = lw + 'px'; img.style.height = Math.round(lw * LOGO.ratio) + 'px';
  w.querySelector('.ring').appendChild(img);
  return w;
}
const gameName = (F) => wordmark(F);

// ---------------------------------------------------------------- idővonal
const beats = data.beats;
// Olvasási idő: átlagos olvasási sebességgel (kb. 14 karakter/másodperc, mint a feliratoknál)
// plusz 1 mp, hogy a néző a feliratra nézzen.
const READ_CPS = 14;
const readTime = (chars) => 1 + chars / READ_CPS;
// a legkisebb egész ütemnyi hossz, ami legalább d (rács nélkül d)
const qUp = (d) => (G ? Math.ceil(d / G.period - 1e-6) * G.period : d);
// Áttűnés: az előző jelenet az első felében elhalványul, az új a második felében jelenik meg.
const OVER = q(0.8);
// A kos szövege begépelődik.
const TYPE_AT = 0.15;
// Az olvasási idő a gépelés kezdetétől számít (a gépelés közben már olvasható a szöveg); a lépés
// legalább 4 mp, hogy a táblán a mozgás is lezajlódjon.
// 10%-kal tempósabb, mint a számított olvasási idő (a néző meg is állíthatja a videót).
const PACE = 0.9;
const qNear = (d) => (G ? Math.max(1, Math.round(d / G.period)) * G.period : d);
// Felolvasással (voiceDur: a felolvasott szöveg hossza mp-ben) a lépés legalább addig tart, amíg
// a kos végigmondja, plusz egy kis szünet.
const beatDur = beats.map((b, i) => {
  const first = i === 0 ? OVER / 2 : 0;
  const d = qNear(PACE * Math.max(4, TYPE_AT + readTime(b.text.length) + first));
  return b.voiceDur ? Math.max(d, qUp(TYPE_AT + b.voiceDur + 0.6 + first)) : d;
});
// A nyitókép addig marad, amíg minden felirata kényelmesen elolvasható (az utolsó 1,6 mp-nél jelenik meg).
const titleChars = ('napititkos.hu ' + ep.title + ' KISOKOS ' + ep.part + (ep.part === P.how ? '' : ' ' + P.how)).length;
const TITLE_HOLD = Math.max(3.2, 0.2 + readTime(titleChars));
// A zárókép: a felirat, a cím és a logó elolvasható legyen.
const OUTRO = qUp(Math.max(4.6, 1.0 + readTime(('Próbáld ki te is! napititkos.hu' + ep.path).length) + OVER));
// A fő jelenet ütemre kezdődik, a nyitókép tartása után.
let mainStart = TITLE_HOLD;
if (G) { const k = Math.ceil((mainStart - G.offset) / G.period - 1e-6); mainStart = k * G.period + G.offset; }
const TITLE = mainStart + OVER;
const beatStart = []; { let t = 0; beatDur.forEach((d, i) => { beatStart.push(t); t += d; }); }
const mainDur = beatDur.reduce((a, b) => a + b, 0) + (G ? OVER : 0.8);
const outroStart = mainStart + mainDur - OVER;
window.DURATION = outroStart + OUTRO;
// ellenőrzéshez: a lépések kezdete (videóidőben)
window.TIMELINE = { main: mainStart, beats: beatStart.map((b) => mainStart + b), outro: outroStart };
const beatAt = (lt) => { let k = 0; for (let i = 0; i < beats.length; i++) if (lt >= beatStart[i]) k = i; return k; };

// ---------------------------------------------------------------- nyitókép
const sTitle = el('section', 'scene'); sTitle.id = 'title';
const tSite = el('div', 'site fredoka', 'napititkos.hu');
const tName = el('div', 'name center'); tName.appendChild(gameName(124));
const tKis = el('div', 'kis', '<span class="pill">KISOKOS</span>');
const tPart = el('div', 'part', esc(ep.part));
// „Így fejtsd meg!”: a titkosírás részeinél a rész címe alatt, a többinél ez maga a rész címe.
const tHow = el('div', 'how fredoka', ep.part === P.how ? '' : esc(P.how));
[tSite, tName, tKis, tPart, tHow].forEach((x) => sTitle.appendChild(x));
stage.appendChild(sTitle);

// ---------------------------------------------------------------- fő jelenet
const sMain = el('section', 'scene'); sMain.id = 'main';
const head = el('div', 'head center');
head.appendChild(gameName(ep.game === 'titkos' ? 104 : 96));
head.appendChild(el('span', 'pill', 'KISOKOS'));
head.appendChild(el('div', 'part', esc(ep.part)));
sMain.appendChild(head);
const board = el('div', 'board'); sMain.appendChild(board);
const bubble = el('div', 'bubble'); bubble.appendChild(ramImg(130));
const txt = el('div', 'txt'); bubble.appendChild(txt);
const spans = beats.map((b) => { const s = el('span', '', esc(b.text)); txt.appendChild(s); return s; });
sMain.appendChild(bubble);
sMain.appendChild(el('div', 'url fredoka', 'napititkos.hu'));
stage.appendChild(sMain);

// ---------------------------------------------------------------- zárókép
const sOut = el('section', 'scene'); sOut.id = 'outro';
const oQ = el('div', 'q fredoka', 'Próbáld ki te is!');
const oU = el('div', 'u fredoka', 'napititkos.hu' + esc(ep.path));
const oL = el('div', 'lw center'); oL.appendChild(gameName(96));
[oQ, oU, oL].forEach((x) => sOut.appendChild(x));
stage.appendChild(sOut);

// ---------------------------------------------------------------- táblák
let drawBoard = () => {};
let layoutBoard = () => {};

if (data.kind === 'titkos') {
  // A lépések feladatonként: a feladat kártyája az első lépésétől az utolsó végéig látszik.
  const span = (pred) => { const ix = beats.map((b, i) => (pred(b) ? i : -1)).filter((i) => i >= 0); return ix.length ? [beatStart[ix[0]], beatStart[ix.at(-1)] + beatDur[ix.at(-1)]] : null; };
  // Váltás a kártyák között: az előző elhalványul, utána jelenik meg a következő.
  const fade = (lt, iv) => { if (!iv) return 0; const a = iv[0] === 0 ? 1 : easeInOut(prog(lt, iv[0], OVER / 2)); const b = iv[1] >= mainDur - 0.01 ? 0 : easeInOut(prog(lt, iv[1] - OVER / 2, OVER / 2)); return Math.min(a, 1 - b); };

  // A rejtvény három része (a Kezdetek elején, a rejtvény előtt).
  const compIv = span((b) => b.comp != null);
  let comp = null;
  if (compIv) {
    comp = el('div', 'comp');
    const items = ['fodder', 'indikator', 'definicio'].map((t) => { const c = el('div', 'chip comp-chip', LABELS[t]); Object.assign(c.style, { background: hl[t][0], color: hl[t][1], borderColor: hl[t][1] }); comp.appendChild(c); return { t, c }; });
    board.appendChild(comp);
    comp.items = items;
  }

  const cards = data.tasks.map((task, k) => {
    const card = el('div', 'card');
    const clue = el('div', 'clue');
    const toks = []; const plain = [];
    for (const tk of task.tokens) {
      if (tk.w < 0) { const pt = el('span', tk.t.trim() ? 'pt' : 'pt sp'); pt.textContent = tk.t; clue.appendChild(pt); plain.push(pt); continue; }
      const sp = el('span', 'tk'); sp.textContent = tk.t; clue.appendChild(sp); toks.push({ node: sp, m: tk.m || [] }); plain.push(sp);
    }
    clue.appendChild(document.createTextNode(' ')); const en = el('span', 'en', esc(task.enumeration)); clue.appendChild(en);
    const svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('class', 'arrows');
    card.appendChild(svg); card.appendChild(clue);
    const order = ['fodder', 'indikator', 'definicio'].filter((t) => toks.some((x) => x.m.includes(t)));
    const labels = el('div', 'labels'); const chips = {};
    for (const t of order) { const c = el('div', 'chip', LABELS[t]); Object.assign(c.style, { background: hl[t][0], color: hl[t][1], borderColor: hl[t][1] }); labels.appendChild(c); chips[t] = c; }
    card.appendChild(labels);
    const sol = el('div', 'sol'); const lbl = el('div', 'lbl', 'MEGOLDÁS'); sol.appendChild(lbl);
    const tilesEl = el('div', 'tiles'); sol.appendChild(tilesEl); card.appendChild(sol);
    board.appendChild(card);
    const words = task.answer.split(' ').filter(Boolean);
    const n = words.join('').length;
    const t = Math.min(100, Math.floor((840 - 12 * n) / Math.max(n, 1)));
    const letters = [];
    const row = el('div', 'trow'); row.style.gap = Math.round(t * 0.45) + 'px';
    for (const w of words) {
      const wd = el('div', 'tword'); wd.style.gap = Math.round(t * 0.12) + 'px';
      for (const ch of Array.from(w)) {
        const tl = el('div', 'tile'); Object.assign(tl.style, { width: t + 'px', height: t + 'px', borderWidth: Math.max(3, Math.round(t * 0.06)) + 'px', borderRadius: Math.round(t * 0.21) + 'px' });
        const sp = el('span'); sp.textContent = ch; sp.style.fontSize = Math.round(t * 0.56) + 'px'; sp.style.opacity = 0;
        tl.appendChild(sp); wd.appendChild(tl); letters.push({ tile: tl, span: sp });
      }
      row.appendChild(wd);
    }
    tilesEl.appendChild(row);
    // mikor jelenik meg egy tipptípus, illetve a megoldás (a fő jelenet idejében)
    const first = (pred) => beats.findIndex((b) => b.task === k && pred(b));
    const tType = {}; order.forEach((ty) => { tType[ty] = beatStart[first((b) => (b.reveal || []).includes(ty))] + q(0.3); });
    const ai = first((b) => b.answer); const tAns = beatStart[ai] + q(0.4);
    const fi = first((b) => b.enumFocus);
    return { card, clue, labels, en, plain, toks, svg, order, chips, lbl, letters, tType, tAns, fi, iv: span((b) => b.task === k), paths: {} };
  });

  layoutBoard = () => {
    for (const C2 of cards) {
      const { card, clue, svg, order, chips, toks, paths } = C2;
      const len = clue.textContent.length;
      // a nyilak sávjainak annyi hely kell, ahány tipptípus van
      C2.labels.style.marginTop = (64 + Math.max(0, order.length - 1) * 34) + 'px';
      let fs = len <= 40 ? 60 : len <= 80 ? 54 : 48;
      // ha nem fér el legalább 44 képpontos betűvel, szűkebb sorközzel próbáljuk
      const fit = (lh, min) => { for (let f = fs; f >= min; f -= 2) { clue.style.fontSize = f + 'px'; clue.style.lineHeight = lh; const lastTok = C2.plain[C2.plain.length - 1]; const enAlone = lastTok && C2.en.getBoundingClientRect().top > lastTok.getBoundingClientRect().bottom - 4; if (card.offsetHeight <= 760 && !enAlone) return true; } return false; };
      if (!fit('1.75', 44)) fit('1.6', 34);
      const cr = card.getBoundingClientRect();
      svg.setAttribute('width', cr.width); svg.setAttribute('height', cr.height);
      // a koordináták az SVG saját bal felső sarkához mérve (a kártya kerete miatt az eltolódna)
      const or = svg.getBoundingClientRect();
      const clueBottom = clue.getBoundingClientRect().bottom - or.top;
      // a mondat összes szavának (és írásjelének) téglalapja, soronként
      const words = [];
      for (const n of clue.children) for (const r of n.getClientRects()) if (r.width > 4 && n.textContent.trim()) words.push(r);
      order.forEach((ty, li) => {
        const col = hl[ty][1]; const laneY = clueBottom + 24 + li * 34;
        const ch = chips[ty].getBoundingClientRect(); const lx = ch.left + ch.width / 2 - or.left, ly = ch.top - or.top - 4;
        const mk = (d) => { const p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', col); p.setAttribute('stroke-width', '6'); p.setAttribute('stroke-linecap', 'square'); p.setAttribute('pathLength', '1'); p.style.strokeDasharray = '1 1'; p.style.strokeDashoffset = '1'; svg.appendChild(p); return p; };
        const xs = [lx]; const drops = [];
        for (const tk of toks) {
          if (!tk.m.includes(ty)) continue;
          const rs = tk.node.getClientRects(); const r = rs[rs.length - 1];
          const x = dropX(r, r.left + r.width / 2 - or.left + (tk.m.length > 1 ? (tk.m.indexOf(ty) - (tk.m.length - 1) / 2) * 16 : 0), words, or.left, lx);
          drops.push(mk('M' + x + ' ' + (r.bottom - or.top - 2) + 'V' + laneY)); xs.push(x);
        }
        const lane = mk('M' + Math.min(...xs) + ' ' + laneY + 'H' + Math.max(...xs));
        const down = mk('M' + lx + ' ' + laneY + 'V' + (ly - 10));
        const headA = document.createElementNS(SVGNS, 'path');
        headA.setAttribute('d', 'M' + (lx - 16) + ' ' + (ly - 22) + 'L' + lx + ' ' + ly + 'L' + (lx + 16) + ' ' + (ly - 22) + 'Z'); headA.setAttribute('fill', col);
        svg.appendChild(headA);
        paths[ty] = { drops, lane, down, head: headA };
      });
    }
  };

  const drawCard = (K, lt) => {
    for (const tk of K.toks) {
      const act = tk.m.filter((ty) => lt >= K.tType[ty]);
      if (!act.length) { tk.node.style.backgroundImage = 'none'; tk.node.style.color = ''; continue; }
      const last = act[act.length - 1]; const p = easeOut(prog(lt, K.tType[last], 0.35)); const prev = act.slice(0, -1);
      const grad = (list) => list.length === 1 ? 'linear-gradient(' + hl[list[0]][0] + ',' + hl[list[0]][0] + ')' : 'repeating-linear-gradient(135deg,' + list.map((x, i) => hl[x][0] + ' ' + i * 10 + 'px ' + (i + 1) * 10 + 'px').join(',') + ')';
      tk.node.style.backgroundImage = grad(act) + (prev.length ? ',' + grad(prev) : '');
      tk.node.style.backgroundSize = (p * 100) + '% 100%' + (prev.length ? ',100% 100%' : '');
      tk.node.style.color = act.length === 1 ? hl[last][1] : C.ink;
    }
    K.order.forEach((ty) => {
      const t0 = K.tType[ty]; const A = K.paths[ty];
      const d1 = easeOut(prog(lt, t0 + q(0.2), 0.3)), d2 = easeInOut(prog(lt, t0 + q(0.5), 0.25)), d3 = easeOut(prog(lt, t0 + q(0.75), 0.2));
      for (const d of A.drops) d.style.strokeDashoffset = String(1 - d1);
      A.lane.style.strokeDashoffset = String(1 - d2); A.down.style.strokeDashoffset = String(1 - d3); A.head.style.opacity = d3 >= 0.98 ? 1 : 0;
      const cp = prog(lt, t0 + q(0.85), 0.35); K.chips[ty].style.opacity = cp; K.chips[ty].style.transform = 'scale(' + (0.6 + 0.4 * easeBack(cp)) + ')';
      typed(K.chips[ty], LABELS[ty], t0 + q(0.85) + 0.1, lt, 40);
    });
    const lp = easeOut(prog(lt, K.tAns, 0.45)); K.lbl.style.opacity = lp; K.lbl.style.transform = 'translateY(' + (1 - lp) * -50 + 'px)';
    typed(K.lbl, 'MEGOLDÁS', K.tAns + 0.1, lt, 40);
    const per = Math.min(0.09, 1.2 / Math.max(1, K.letters.length));
    K.letters.forEach((L, k) => {
      const p = prog(lt, K.tAns + 0.4 + k * per, 0.5);
      L.span.style.opacity = clamp(p * 3); L.span.style.transform = 'translateY(' + (1 - easeBack(p)) * -140 + 'px)';
      L.tile.style.borderColor = p >= 1 ? C.accent : ''; L.tile.style.background = p >= 1 ? C.card : '';
    });
    // A zárójeles szám kiemelése: a mondat többi része elsötétül, a szám kiemelve.
    let d = 0;
    if (K.fi >= 0) {
      const a = beatStart[K.fi], b = beatStart[K.fi] + beatDur[K.fi];
      d = easeOut(prog(lt, a + q(0.3), 0.4)) * (1 - easeOut(prog(lt, b, 0.4)));
    }
    K.plain.forEach((x) => { x.style.opacity = String(1 - 0.78 * d); });
    K.en.style.transform = 'scale(' + (1 + 0.18 * d) + ')';
    K.en.style.color = d > 0.01 ? C.accent : '';
    K.en.style.borderRadius = '14px';
    K.en.style.boxShadow = d > 0.01 ? '0 0 0 ' + (5 * d).toFixed(1) + 'px ' + C.accent : 'none';
  };

  drawBoard = (lt) => {
    if (comp) {
      comp.style.opacity = fade(lt, compIv);
      const bi = beatAt(lt); const b = beats[bi];
      comp.items.forEach(({ t, c }, k) => {
        // az első lépésben egymás után jelennek meg, utána mindig az épp bemutatott van kiemelve
        const app = prog(lt, compIv[0] + q(0.4) + k * q(0.5), 0.35);
        const act = b.comp != null && b.comp > 0 ? (b.comp === k + 1 ? 1 : 0) : null;
        c.style.opacity = String(app * (act === 0 ? 0.3 : 1));
        c.style.transform = 'scale(' + ((0.6 + 0.4 * easeBack(app)) * (act === 1 ? 1.15 : 1)) + ')';
        typed(c, LABELS[t], compIv[0] + q(0.4) + k * q(0.5) + 0.1, lt, 40);
      });
    }
    cards.forEach((K) => { const o = fade(lt, K.iv); K.card.style.opacity = o; if (o > 0) drawCard(K, lt); });
  };

  // Fejezetjelző: ha a szakasznak több feladata van, lent egy folyamatosan haladó sáv, annyi
  // részre osztva, ahány feladat van.
  if (cards.length > 1) {
    const bar = el('div', 'chapters'); sMain.appendChild(bar);
    const total = mainDur; const segs = cards.map((K, k) => {
      const from = k === 0 ? 0 : K.iv[0]; const to = k === cards.length - 1 ? total : cards[k + 1].iv[0];
      const seg = el('div', 'chap'); seg.style.flexGrow = String(to - from);
      const fill = el('i'); seg.appendChild(fill); seg.appendChild(el('span', '', (k + 1) + '. példa'));
      bar.appendChild(seg); return { from, to, fill };
    });
    const prevDraw = drawBoard;
    drawBoard = (lt) => { prevDraw(lt); segs.forEach((S) => { S.fill.style.width = (clamp((lt - S.from) / (S.to - S.from)) * 100).toFixed(2) + '%'; }); };
  }
}

if (data.kind === 'szo') {
  const G = 570, cell = 170, gap = (G - 3 * cell) / 2;
  const grid = el('div', 'szo-grid');
  const svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('class', 'szo-line'); svg.setAttribute('width', G); svg.setAttribute('height', G);
  const cells = data.grid.map((ch, i) => { const c = el('div', 'szo-cell', esc(ch.toUpperCase())); c.style.left = (i % 3) * (cell + gap) + 'px'; c.style.top = Math.floor(i / 3) * (cell + gap) + 'px'; grid.appendChild(c); return c; });
  grid.appendChild(svg); board.appendChild(grid);
  const center = (i) => [(i % 3) * (cell + gap) + cell / 2, Math.floor(i / 3) * (cell + gap) + cell / 2];
  const found = el('div', 'szo-found'); board.appendChild(found);
  const wordBeats = beats.map((b, i) => ({ b, i })).filter((x) => x.b.path);
  const lines = {}; const chipsW = {};
  for (const { b, i } of wordBeats) {
    const p = document.createElementNS(SVGNS, 'polyline');
    p.setAttribute('points', b.path.map((k) => center(k).join(',')).join(' '));
    Object.assign(p.style, { fill: 'none', stroke: C.accent, strokeWidth: 26, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: 0.55 });
    p.setAttribute('pathLength', '1'); p.style.strokeDasharray = '1 1'; p.style.strokeDashoffset = '1';
    svg.appendChild(p); lines[i] = p;
    const w = el('span', 'szo-word', esc(b.word.toUpperCase()) + '<b>+' + b.points + '</b>'); found.appendChild(w); chipsW[i] = w;
  }
  const barI = beats.findIndex((b) => b.bar);
  const bar = el('div', 'szo-bar'); const fill = el('i'); bar.appendChild(fill);
  const stars = [1 / 3, 2 / 3].map((f) => { const s = el('div', 'star', '★'); s.style.left = f * 100 + '%'; bar.appendChild(s); return s; });
  board.appendChild(bar);
  drawBoard = (lt) => {
    const bi = beatAt(lt);
    cells.forEach((c) => { c.style.borderColor = ''; c.style.background = ''; c.style.transform = ''; });
    for (const { b, i } of wordBeats) {
      const t0 = beatStart[i] + q(0.5), dur = q(0.35) * b.path.length;
      const active = bi === i;
      const p = clamp((lt - t0) / dur);
      lines[i].style.strokeDashoffset = String(active ? 1 - p : 1);
      if (active) b.path.forEach((k, j) => { if (p * b.path.length >= j + 0.01) { cells[k].style.borderColor = C.accent; cells[k].style.background = hl.indikator[0]; } });
      if (active && p >= 1) { const q = prog(lt, t0 + dur, 0.3); b.path.forEach((k) => { cells[k].style.transform = 'scale(' + (1 + 0.06 * Math.sin(q * Math.PI)) + ')'; }); }
      const cp = prog(lt, t0 + dur + 0.1, 0.35);
      chipsW[i].style.opacity = cp; chipsW[i].style.transform = 'scale(' + (0.6 + 0.4 * easeBack(cp)) + ')';
    }
    if (barI >= 0) {
      const t0 = beatStart[barI] + q(0.3); const show = prog(lt, t0, 0.4);
      found.style.opacity = String(1 - show);
      bar.style.opacity = show; const f = easeInOut(prog(lt, t0 + q(0.4), 2.2)) * 0.72; fill.style.width = f * 100 + '%';
      stars.forEach((s, k) => { const on = f >= (k + 1) / 3; s.style.color = on ? C.accent : C.tile; s.style.transform = on ? 'scale(1.15)' : ''; });
      // a kifakuló betűk: a gyakorló rácsban a 'g' és az 'e' (jobb alsó) már nem kell (bemutató)
      if (lt >= t0 + q(1.6)) [8].forEach((k) => { cells[k].style.opacity = 0.35 + 0.65 * (1 - prog(lt, t0 + q(1.6), 0.6)); });
      else cells[8].style.opacity = 1;
    }
  };
}

if (data.kind === 'szolanc') {
  const wrap = el('div', 'szl'); board.appendChild(wrap);
  const mkRow = (word, cls) => { const r = el('div', 'szl-row ' + (cls || '')); const tiles = Array.from(word).map((ch) => { const t = el('div', 'szl-tile', esc(ch)); r.appendChild(t); return t; }); return { r, tiles, word }; };
  const lab1 = el('div', 'szl-lab', 'KEZDŐ SZÓ'); wrap.appendChild(lab1);
  const startRow = mkRow(data.start); wrap.appendChild(startRow.r);
  const mid = el('div', 'szl'); mid.style.position = 'relative'; mid.style.gap = '22px'; wrap.appendChild(mid);
  const lab2 = el('div', 'szl-lab', 'CÉL SZÓ');
  const endRow = mkRow(data.end);
  wrap.appendChild(lab2); wrap.appendChild(endRow.r);
  let shownKey = '';
  let midRows = [];
  drawBoard = (lt) => {
    const bi = beatAt(lt); const b = beats[bi];
    const rows = b.rows.filter((w) => w !== data.end || !b.done ? true : false);
    const key = bi + ':' + rows.join(',');
    if (key !== shownKey) {
      mid.innerHTML = ''; midRows = [];
      let prev = data.start;
      for (const w of rows) {
        const row = mkRow(w); row.tiles.forEach((t, k) => { if (w[k] !== prev[k]) { t.style.borderColor = C.accent; t.style.background = hl.indikator[0]; t.style.color = hl.indikator[1]; } });
        mid.appendChild(row.r); midRows.push(row); prev = w;
      }
      if (!rows.length || !b.done) { const empty = mkRow('    '); empty.tiles.forEach((t) => { t.style.borderStyle = 'dashed'; }); mid.appendChild(empty.r); midRows.push(empty); }
      shownKey = key;
    }
    // az új sor beúszása a lépés elején
    const t0 = beatStart[bi];
    midRows.forEach((row, k) => { const isNew = k === midRows.length - 1 && bi > 0; const p = isNew ? easeOut(prog(lt, t0 + q(0.4), 0.45)) : 1; row.r.style.opacity = p; row.r.style.transform = 'translateY(' + (1 - p) * -30 + 'px)'; });
    // a célszó helyén lévő betűi
    const last = rows.length ? rows[rows.length - 1] : data.start;
    endRow.tiles.forEach((t, k) => {
      const on = b.match && (b.done || last[k] === data.end[k]);
      t.style.borderColor = on ? C.accent : ''; t.style.background = on ? hl.definicio[0] : ''; t.style.color = on ? hl.definicio[1] : '';
    });
    lab1.textContent = b.alt ? 'KEZDŐ SZÓ (MÁSIK ÚT)' : 'KEZDŐ SZÓ';
  };
}

if (data.kind === 'sudoku') {
  const S = 600, c = 100;
  const g = el('div', 'sdk'); board.appendChild(g);
  const hlLayer = el('div'); hlLayer.style.position = 'absolute'; hlLayer.style.inset = '0'; g.appendChild(hlLayer);
  const cells = [];
  for (let i = 0; i < 36; i++) {
    const d = el('div', 'sdk-c' + (data.givens[i] ? ' given' : ''), data.givens[i] ? String(data.givens[i]) : '');
    d.style.left = (i % 6) * c + 'px'; d.style.top = Math.floor(i / 6) * c + 'px'; g.appendChild(d); cells.push(d);
  }
  const lines = document.createElementNS(SVGNS, 'svg'); lines.setAttribute('class', 'sdk-lines'); lines.setAttribute('width', S); lines.setAttribute('height', S);
  for (let k = 1; k < 6; k++) {
    const v = document.createElementNS(SVGNS, 'line'); v.setAttribute('x1', k * c); v.setAttribute('x2', k * c); v.setAttribute('y1', 0); v.setAttribute('y2', S); v.setAttribute('stroke', C.ink); v.setAttribute('stroke-width', k === 3 ? 6 : 1.5); v.setAttribute('opacity', k === 3 ? 1 : 0.35); lines.appendChild(v);
    const h = document.createElementNS(SVGNS, 'line'); h.setAttribute('y1', k * c); h.setAttribute('y2', k * c); h.setAttribute('x1', 0); h.setAttribute('x2', S); h.setAttribute('stroke', C.ink); h.setAttribute('stroke-width', k % 2 === 0 ? 6 : 1.5); h.setAttribute('opacity', k % 2 === 0 ? 1 : 0.35); lines.appendChild(h);
  }
  g.appendChild(lines);
  const lv = el('div', 'sdk-lv'); lv.style.top = '620px';
  [['H', 1], ['K', 1], ['Sze', 2], ['Cs', 2], ['P', 3], ['Szo', 4], ['V', 5]].forEach(([d, n]) => lv.appendChild(el('span', '', d + '<br>' + n + '/5')));
  board.appendChild(lv);
  const rowOf = (i) => Math.floor(i / 6), colOf = (i) => i % 6, boxOf = (i) => Math.floor(rowOf(i) / 2) * 2 + Math.floor(colOf(i) / 3);
  const paint = (idx, color) => { const d = el('div'); Object.assign(d.style, { position: 'absolute', left: (idx % 6) * c + 'px', top: Math.floor(idx / 6) * c + 'px', width: c + 'px', height: c + 'px', background: color }); hlLayer.appendChild(d); };
  drawBoard = (lt) => {
    const bi = beatAt(lt); const b = beats[bi]; const t0 = beatStart[bi];
    hlLayer.innerHTML = '';
    cells.forEach((d, i) => { if (!data.givens[i]) { d.className = 'sdk-c'; d.innerHTML = ''; } d.style.color = ''; });
    if (b.units) {
      const ph = Math.floor((lt - t0 - q(0.3)) / q(1.5));
      for (let i = 0; i < 36; i++) {
        const on = ph === 0 ? rowOf(i) === 0 : ph === 1 ? colOf(i) === 0 : ph >= 2 ? boxOf(i) === 0 : false;
        if (on) paint(i, hl.indikator[0]);
      }
    }
    if (b.cell != null) {
      const fresh = bi === beats.findIndex((x) => x.cell != null);
      if (fresh) { const p = prog(lt, t0 + q(0.4), q(1.6)); if (p < 1) for (let i = 0; i < 36; i++) if (i !== b.cell && (rowOf(i) === rowOf(b.cell) || colOf(i) === colOf(b.cell) || boxOf(i) === boxOf(b.cell))) paint(i, hl.definicio[0]); }
      paint(b.cell, hl.fodder[0]);
      const p = fresh ? prog(lt, t0 + q(2.0), 0.45) : 1;
      const d = cells[b.cell]; d.className = 'sdk-c user'; d.textContent = p > 0 ? String(b.digit) : ''; d.style.transform = 'scale(' + (0.5 + 0.5 * easeBack(p)) + ')';
    }
    if (b.note != null) {
      const fresh = bi === beats.findIndex((x) => x.note != null);
      const d = cells[b.note]; const n = el('div', 'sdk-notes');
      for (let k = 1; k <= 6; k++) { const s = el('span', '', b.notes.includes(k) ? String(k) : ''); const p = fresh ? prog(lt, t0 + q(0.5) + b.notes.indexOf(k) * 0.35, 0.3) : 1; s.style.opacity = b.notes.includes(k) ? p : 0; n.appendChild(s); }
      d.innerHTML = ''; d.appendChild(n); paint(b.note, hl.fodder[0]);
    }
    if (b.clash != null) {
      const p = prog(lt, t0 + q(0.5), 0.4);
      const d = cells[b.clash]; d.className = 'sdk-c user'; d.textContent = p > 0 ? String(b.clashDigit) : ''; d.style.color = '#D23B3B';
      if (p > 0) { paint(b.clash, 'rgba(210,59,59,0.18)'); paint(b.clashWith, 'rgba(210,59,59,0.18)'); cells[b.clashWith].style.color = '#D23B3B'; }
    }
    const lp = b.levels ? easeOut(prog(lt, t0 + q(0.4), 0.5)) : 0;
    lv.style.opacity = lp; lv.style.transform = 'translateY(' + (1 - lp) * 30 + 'px)';
  };
}

if (data.kind === 'mini') {
  const c = 110; const g = el('div', 'mini'); board.appendChild(g);
  const clueBox = el('div', 'mini-clue'); board.appendChild(clueBox);
  const cells = [];
  data.rows.forEach((row, r) => row.forEach((ch, k) => {
    const d = el('div', 'mini-c' + (ch === '#' ? ' black' : '')); d.style.left = k * (c - 3) + 'px'; d.style.top = r * (c - 3) + 'px'; g.appendChild(d); cells.push({ d, ch, r, k });
  }));
  const at = (r, k) => cells.find((x) => x.r === r && x.k === k);
  const cellsOf = (e) => [...Array(e.len).keys()].map((j) => (e.dir === 'A' ? at(e.row, e.col + j) : at(e.row + j, e.col)));
  drawBoard = (lt) => {
    const bi = beatAt(lt); const b = beats[bi]; const t0 = beatStart[bi];
    cells.forEach((x) => { if (x.ch !== '#') { x.d.style.background = ''; x.d.textContent = ''; x.d.style.color = ''; } });
    const filled = new Set();
    (b.fill || []).forEach((e, ei) => {
      const isNew = !(beats[bi - 1]?.fill || []).some((f) => f === e || (f.dir === e.dir && f.row === e.row && f.col === e.col));
      cellsOf(e).forEach((x, j) => { const p = isNew ? prog(lt, t0 + q(0.8) + j * 0.35, 0.2) : 1; if (p > 0) { x.d.textContent = x.ch.toUpperCase(); filled.add(x); } });
    });
    if (b.entry) cellsOf(b.entry).forEach((x) => { x.d.style.background = hl.indikator[0]; });
    if (b.entry) { const first = cellsOf(b.entry)[0]; first.d.style.background = hl.fodder[0]; }
    if (b.check) { const p = prog(lt, t0 + q(0.6), 0.4); if (p > 0) filled.forEach((x) => { x.d.style.background = hl.definicio[0]; x.d.style.color = hl.definicio[1]; }); }
    const clueText = b.clue || (b.entry ? (b.entry.dir === 'A' ? 'Vízszintes: ' : 'Függőleges: ') + '„' + b.entry.clue + '”' : '');
    clueBox.textContent = clueText; clueBox.style.opacity = clueText ? 1 : 0;
  };
}

// ---------------------------------------------------------------- hó
const snow = document.getElementById('snow'); const sctx = snow.getContext('2d'); const flakes = [];
{ let s = 11; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 70; i++) flakes.push({ x: rnd() * 1080, y: rnd() * 1920, z: 10 + rnd() * 22, v: 40 + rnd() * 70, a: rnd() * 6.28, w: 20 + rnd() * 40 }); }
function drawSnow(t) {
  sctx.clearRect(0, 0, 1080, 1920); if (xmas !== true && xmas !== 'xmas') return;
  sctx.strokeStyle = C.soft; sctx.globalAlpha = 0.35; sctx.lineCap = 'round';
  for (const f of flakes) { const y = (f.y + t * f.v) % 2000 - 40; const x = f.x + Math.sin(t * 0.8 + f.a) * f.w; const r = f.z / 2; sctx.lineWidth = Math.max(1.4, f.z / 12);
    sctx.save(); sctx.translate(x, y); sctx.rotate(t * 0.3 + f.a); for (let k = 0; k < 3; k++) { sctx.rotate(Math.PI / 3); sctx.beginPath(); sctx.moveTo(-r, 0); sctx.lineTo(r, 0); sctx.stroke(); } sctx.restore(); }
}

// ---------------------------------------------------------------- seek
// Jelenetváltás: az előző jelenet elhalványul, és csak utána jelenik meg az új (nem látszanak egymáson).
const vis = (node, t, a, d, last) => {
  const inP = a === 0 ? 1 : easeInOut(prog(t, a + OVER / 2, OVER / 2));
  const outP = last ? 0 : easeInOut(prog(t, a + d - OVER, OVER / 2));
  const on = t > a - 0.01 && t < a + d + 0.01;
  node.style.opacity = on ? String(Math.min(inP, 1 - outP)) : '0';
  node.style.transform = 'scale(' + (0.97 + 0.03 * inP) + ')';
  return on;
};
window.seek = function (t) {
  drawSnow(t);
  if (vis(sTitle, t, 0, TITLE)) {
    tSite.style.opacity = prog(t, q(0.05), 0.4);
    const a = easeBack(prog(t, q(0.25), 0.7)); tName.style.opacity = prog(t, q(0.25), 0.4); tName.style.transform = 'scale(' + (0.6 + 0.4 * a) + ')';
    const k = easeBack(prog(t, q(0.8), 0.5)); tKis.style.opacity = prog(t, q(0.8), 0.3); tKis.style.transform = 'scale(' + (0.5 + 0.5 * k) + ')';
    tPart.style.opacity = prog(t, q(1.2), 0.4); tHow.style.opacity = prog(t, q(1.6), 0.4);
  }
  if (vis(sMain, t, mainStart, mainDur)) {
    const lt = t - mainStart; const bi = beatAt(lt);
    spans.forEach((s, i) => { const a = beatStart[i] + (i === 0 ? OVER / 2 : 0); const on = i === bi; s.style.opacity = on ? 1 : 0; if (on) typed(s, beats[i].text, a + TYPE_AT, lt); });
    drawBoard(lt);
  }
  if (vis(sOut, t, outroStart, OUTRO, true)) {
    const lt = t - outroStart; const a = easeBack(prog(lt, q(0.15), 0.6)); oQ.style.opacity = prog(lt, q(0.15), 0.4); oQ.style.transform = 'scale(' + (0.8 + 0.2 * a) + ')';
    oU.style.opacity = prog(lt, q(0.6), 0.4); oL.style.opacity = prog(lt, q(1.0), 0.5);
  }
};

window.READY = (async () => {
  await document.fonts.ready;
  const HU = 'áéíóöőúüűÁÉÍÓÖŐÚÜŰ';
  for (const f of ['700 40px Fredoka', '800 40px Nunito']) { await document.fonts.load(f, HU); if (!document.fonts.check(f, HU)) throw new Error('Hiányzó betűkészlet: ' + f); }
  await Promise.all([...document.images].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; }))));
  sMain.style.opacity = 1; layoutBoard();
  // a buborék magassága a leghosszabb szöveghez
  let mh = 0; spans.forEach((s) => { mh = Math.max(mh, s.offsetHeight); }); txt.style.height = mh + 'px';
  sMain.style.opacity = 0;
  window.seek(0);
  return window.DURATION;
})();
`;
