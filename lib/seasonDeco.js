// A csempék alkalmi díszítésének procedurális rajzolója (components/SeasonDeco.js hívja a böngészőben).
// Minden csempe a saját méretére kap egy egyedi rajzot (nem ismétlődő mintát): a véletlen a csempe
// címéből számolt magból jön, így ugyanaz a csempe újratöltéskor is ugyanúgy néz ki.
//   snow:  karácsonykor vastag, domború hósapka a csempe tetején, a végein elvékonyodva, az élén
//          lecsorgó csomókkal és csillanással
//   grass: húsvétkor a csempe tetején nőtt fű (hátul sötétebb, elöl világosabb szálakkal, csomókban),
//          közte virágokkal
// Mindegyik egy { svg, box } párt ad: box a rajz helye a csempéhez képest (px), svg a rajz.

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s) {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
// sima zaj (értékzaj, koszinuszos átmenettel), 0..1
function noise1(rnd, step) {
  const knots = [];
  return (x) => {
    const i = Math.floor(x / step), f = x / step - i;
    while (knots.length <= i + 1) knots.push(rnd());
    const a = knots[Math.max(0, i)], b = knots[Math.max(0, i + 1)];
    const u = (1 - Math.cos(Math.PI * f)) / 2;
    return a + (b - a) * u;
  };
}
const f1 = (v) => (Math.round(v * 10) / 10).toString();
// Catmull-Rom görbe a pontokon át (köbös Bézier szakaszokkal)
function smoothPath(pts, move = true) {
  let d = move ? `M${f1(pts[0][0])} ${f1(pts[0][1])}` : `L${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d;
}
const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---------------------------------------------------------------- hó
export function snowDeco(tileW, rnd, dark = false) {
  const W = Math.max(40, Math.round(tileW - 6)), H = 46, E = 21;
  const nBig = noise1(rnd, 46), nSmall = noise1(rnd, 13);
  const taper = (x) => smoothstep(0, 26, x) * smoothstep(0, 26, W - x);
  const top = [];
  for (let x = 0; x <= W; x += 5) {
    const th = (6 + 7 * nBig(x) + 2.4 * nSmall(x)) * taper(x);
    top.push([x, E + 1 - th]);
  }
  if (top[top.length - 1][0] !== W) top.push([W, E + 1]);
  // csorgások az élen: véletlen helyeken, változó szélességgel és hosszal
  const drips = [];
  for (let x = 14 + rnd() * 20; x < W - 14; x += 16 + rnd() * 42) drips.push({ c: x, w: 3 + rnd() * 5, l: 3 + rnd() * 11 });
  const bottom = [];
  for (let x = W; x >= 0; x -= 2) {
    let y = E + 1.5 + 2.2 * taper(x) * (0.6 + 0.4 * nSmall(x + 500));
    for (const d of drips) {
      const u = (x - d.c) / d.w;
      if (Math.abs(u) < 1.6) y += d.l * Math.exp(-Math.pow(Math.abs(u), 2.6)) * taper(x);
    }
    bottom.push([x, y]);
  }
  const body = `${smoothPath(top)} ${bottom.map(([x, y]) => `L${f1(x)} ${f1(y)}`).join(' ')} Z`;
  const ridge = smoothPath(top);
  const [c1, c2, c3, c4] = dark ? ['#FFFFFF', '#EBF1F8', '#C9D7E7', '#98ADC6'] : ['#FFFFFF', '#F7FAFD', '#E3ECF5', '#C3D4E5'];
  let sparkles = '';
  for (let i = 0; i < W / 26; i++) {
    const x = 8 + rnd() * (W - 16), t = top[Math.round(x / 5)] || top[0];
    sparkles += `<circle cx="${f1(x)}" cy="${f1(t[1] + 2 + rnd() * 3)}" r="${f1(0.5 + rnd() * 0.7)}" fill="#fff" opacity="${f1(0.6 + rnd() * 0.4)}"/>`;
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="none">` +
    `<defs><linearGradient id="g" x1="0" y1="${E - 14}" x2="0" y2="${E + 15}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${c1}"/><stop offset=".4" stop-color="${c2}"/><stop offset=".72" stop-color="${c3}"/><stop offset="1" stop-color="${c4}"/></linearGradient></defs>` +
    `<path d="${body}" fill="url(#g)"/>` +
    `<path d="${ridge}" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" transform="translate(0 1.8)" opacity=".9"/>` +
    `<path d="${ridge}" fill="none" stroke="${c4}" stroke-width=".6" opacity=".55"/>` +
    sparkles +
    `</svg>`;
  return { svg, box: { l: 3, t: -E, w: W, h: H } };
}

// ---------------------------------------------------------------- fű
export function grassDeco(tileW, rnd) {
  const W = Math.max(40, Math.round(tileW - 14)), H = 32, B = H;
  const clump = noise1(rnd, 26), wind = noise1(rnd, 60);
  const blade = (x, h, w, lean, fill) => {
    const tipX = x + lean, tipY = B - h;
    return `<path d="M${f1(x - w / 2)} ${B}Q${f1(x + lean * 0.3)} ${f1(B - h * 0.55)} ${f1(tipX)} ${f1(tipY)}Q${f1(x + lean * 0.2 + w * 0.25)} ${f1(B - h * 0.5)} ${f1(x + w / 2)} ${B}Z" fill="${fill}"/>`;
  };
  const layer = (density, hMin, hVar, fills) => {
    let out = '';
    for (let x = -3; x < W + 3; x += density * (0.6 + rnd() * 0.8)) {
      const c = clump(x + 100);
      const h = (hMin + hVar * c) * (0.7 + rnd() * 0.5);
      const lean = (wind(x) - 0.5) * 8 + (rnd() - 0.5) * 5;
      out += blade(x, h, 2 + rnd() * 2, lean, fills[Math.floor(rnd() * fills.length)]);
    }
    return out;
  };
  const back = layer(1.6, 6, 13, ['url(#b1)', 'url(#b2)']);
  const front = layer(1.9, 4, 10, ['url(#f1)', 'url(#f2)', 'url(#f3)']);
  // virágok: véletlen helyen és számban, többféle színnel és mérettel
  const palette = [
    ['#F28DB8', '#FFF1C9'],
    ['#F7C948', '#FFF6D8'],
    ['#FFFFFF', '#F5C542'],
    ['#C9A7F2', '#FFF1C9'],
    ['#F7A8C9', '#FFF1C9'],
  ];
  let flowers = '';
  const nF = Math.round((W / 75) * (0.6 + rnd() * 0.8));
  for (let i = 0; i < nF; i++) {
    const fx = 8 + rnd() * (W - 16), fy = B - 8 - rnd() * 8, r = 1.6 + rnd() * 0.9, [pc, cc] = palette[Math.floor(rnd() * palette.length)];
    flowers += `<path d="M${f1(fx)} ${B}Q${f1(fx + (rnd() - 0.5) * 4)} ${f1((B + fy) / 2)} ${f1(fx)} ${f1(fy + r)}" stroke="#3E8E52" stroke-width="1" fill="none"/>`;
    const np = 5 + (rnd() < 0.3 ? 1 : 0), rot = rnd() * 72;
    for (let k = 0; k < np; k++) {
      const a = ((rot + (k * 360) / np) * Math.PI) / 180;
      flowers += `<ellipse cx="${f1(fx + r * 1.15 * Math.cos(a))}" cy="${f1(fy + r * 1.15 * Math.sin(a))}" rx="${f1(r * 0.75)}" ry="${f1(r * 0.55)}" transform="rotate(${f1((a * 180) / Math.PI)} ${f1(fx + r * 1.15 * Math.cos(a))} ${f1(fy + r * 1.15 * Math.sin(a))})" fill="${pc}"/>`;
    }
    flowers += `<circle cx="${f1(fx)}" cy="${f1(fy)}" r="${f1(r * 0.6)}" fill="${cc}"/>`;
  }
  const g = (id, a, b) => `<linearGradient id="${id}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="none"><defs>` +
    g('b1', '#285F36', '#3F8A50') + g('b2', '#2E6B3C', '#4E9A5E') +
    g('f1', '#3A8A4C', '#8BD196') + g('f2', '#469A59', '#ADE3A1') + g('f3', '#3F914F', '#9AD98C') +
    `</defs>${back}${flowers}${front}</svg>`;
  return { svg, box: { l: 7, t: -(H - 4), w: W, h: H } };
}
