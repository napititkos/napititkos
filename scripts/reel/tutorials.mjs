// A tutorial-videók (Kisokos-epizódok) kézi posztoláshoz: mind a 8 epizód egy mappába, epizódonként
// egy MP4, egy borítókép (PNG, a nyitókép: minden felirata a kép közepének négyzetében van, így a
// Facebook / Instagram vágása után is látszik) és egy szövegfájl (Facebook, Instagram, TikTok,
// YouTube szöveg, a zene kötelező forrásmegjelölésével). Nem karácsonyi kinézet; a világos és a sötét téma epizódonként váltakozik;
// az animációk a zene ütemére mennek.
// Használat:
//   node scripts/reel/tutorials.mjs --out <mappa> --zene "<zenefájl>|<credit-sor>" [--zene ...] [--csak 0,3]
// Több zene esetén az epizódok sorban kapják őket (1. epizód az 1. zenét, 2. a 2.-at, ...).
import fs from 'node:fs';
import path from 'node:path';
import { renderReel } from './render.mjs';
import { tutorialEpisodeData } from './tutorialData.mjs';
import { tutorialCaptions } from '../../lib/tutorialReel.js';

const args = process.argv.slice(2);
const opt = (name) => args.flatMap((a, i) => (a === name ? [args[i + 1]] : []));
const out = opt('--out')[0] || 'tutorialok';
const zenek = opt('--zene').map((z) => {
  const [file, credit] = z.split('|');
  if (!fs.existsSync(file)) throw new Error(`Nincs ilyen zenefájl: ${file}`);
  return { file, credit: (credit || '').trim() };
});
const csak = opt('--csak')[0] ? opt('--csak')[0].split(',').map(Number) : [0, 1, 2, 3, 4, 5, 6, 7];
const site = (process.env.SITE_URL || 'https://www.napititkos.hu').replace(/\/+$/, '');
fs.mkdirSync(out, { recursive: true });

for (const i of csak) {
  const data = tutorialEpisodeData(i);
  const ep = data.episode;
  const zene = zenek.length ? zenek[i % zenek.length] : null;
  const theme = i % 2 === 0 ? 'light' : 'dark';
  const name = `${String(i + 1).padStart(2, '0')}-${ep.id}`;
  console.log(`${name} (${theme})${zene ? `, zene: ${zene.credit || zene.file}` : ''}`);
  const r = await renderReel({
    data,
    out: path.join(out, `${name}.mp4`),
    coverOut: path.join(out, `${name}-borito.png`),
    theme,
    xmas: false,
    kind: 'tutorial',
    music: zene ? { file: zene.file, start: 'auto', fade: 3 } : undefined,
    log: (m) => /tempó|Időtartam|kezdete/.test(m) && console.log(`  ${m}`),
  });
  const c = tutorialCaptions(ep, site);
  const credit = zene?.credit ? `\n\n🎵 ${zene.credit}` : '';
  const txt = [
    `${ep.title} - ${ep.part} (${r.duration.toFixed(1)} mp)`,
    `Borítókép: ${name}-borito.png (a videó ${r.cover.toFixed(1)}. másodperce; Facebookon feltöltéskor a Borítókép résznél add meg, Instagramon a borító kiválasztásánál ezt a kockát válaszd)`,
    '',
    '=== Facebook ===',
    c.fb + credit,
    '',
    'Első hozzászólás:',
    c.fbComment,
    '',
    '=== Instagram ===',
    c.ig + credit,
    '',
    'Első hozzászólás:',
    c.igComment,
    '',
    '=== TikTok ===',
    c.tt + credit,
    '',
    '=== YouTube (Shorts) ===',
    `Cím: ${c.ytTitle}`,
    'Leírás:',
    c.ytDescription + credit,
    '',
  ].join('\n');
  fs.writeFileSync(path.join(out, `${name}.txt`), txt);
}
console.log(`Kész: ${out}`);
