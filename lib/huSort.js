// Magyar betűrend (a böngésző beépített rendezésétől függetlenül, minden eszközön ugyanúgy):
// - a kétjegyű és háromjegyű betűk önálló betűk: cs, dz, dzs, gy, ly, ny, sz, ty, zs;
// - az o/ó és az ö/ő, valamint az u/ú és az ü/ű különböző betűk (ö az o után, ü az u után);
// - a rövid és hosszú magánhangzópárok (a–á, e–é, i–í, o–ó, ö–ő, u–ú, ü–ű) a betűrendben
//   egyenértékűek; ha a két szó csak ebben tér el, a rövid magánhangzós kerül előbbre.
const ORDER = ['a', 'b', 'c', 'cs', 'd', 'dz', 'dzs', 'e', 'f', 'g', 'gy', 'h', 'i', 'j', 'k', 'l', 'ly', 'm', 'n', 'ny', 'o', 'ö', 'p', 'q', 'r', 's', 'sz', 't', 'ty', 'u', 'ü', 'v', 'w', 'x', 'y', 'z', 'zs'];
const RANK = new Map(ORDER.map((l, i) => [l, i]));
const BASE = { á: 'a', é: 'e', í: 'i', ó: 'o', ő: 'ö', ú: 'u', ű: 'ü' };
const MULTI = ['dzs', 'cs', 'dz', 'gy', 'ly', 'ny', 'sz', 'ty', 'zs'];

// A szó betűkre bontása: [elsődleges rang, másodlagos (hosszú-e)].
function keyOf(word) {
  const w = String(word || '').toLocaleLowerCase('hu');
  const out = [];
  for (let i = 0; i < w.length; ) {
    const m = MULTI.find((d) => w.startsWith(d, i));
    if (m) {
      out.push([RANK.get(m), 0]);
      i += m.length;
      continue;
    }
    const ch = w[i];
    const base = BASE[ch] || ch;
    out.push([RANK.has(base) ? RANK.get(base) : 100 + base.charCodeAt(0), BASE[ch] ? 1 : 0]);
    i++;
  }
  return out;
}

export function huCompare(a, b) {
  const ka = keyOf(a), kb = keyOf(b);
  for (let i = 0; i < Math.min(ka.length, kb.length); i++) if (ka[i][0] !== kb[i][0]) return ka[i][0] - kb[i][0];
  if (ka.length !== kb.length) return ka.length - kb.length;
  for (let i = 0; i < ka.length; i++) if (ka[i][1] !== kb[i][1]) return ka[i][1] - kb[i][1];
  return 0;
}
