// A reakcióknál a + gombról választható teljes emojikészlet előállítása (public/emoji/hu.json és
// lib/emojiAllowed.js). Egyszer kell futtatni, ha a készlet változik:
//   npm i --no-save emojibase-data && node scripts/build-emoji.mjs
// Szabályok: minden emoji a Zászlók és a Szimbólumok (ikonok) csoport nélkül, csak az alapváltozatok
// (bőrszín nélkül), és csak a legfeljebb Emoji 13.0 verziójúak (ezeket ma szinte minden eszköz ki
// tudja rajzolni); az újabbak közül csak azok, amelyeket képként mellékelünk (lib/emojis.js
// EMOJI_IMAGES). Magyar nevek és kulcsszavak: Unicode CLDR (az emojibase-data hu fordítása).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(path.join(process.env.EMOJIBASE_DIR || root, 'package.json'));
const data = req('emojibase-data/hu/data.json');
const version = req('emojibase-data/package.json').version;
const { EMOJI_IMAGES } = await import(path.join(root, 'lib/emojis.js'));

const GROUPS = [
  [0, 'Arcok és érzelmek'],
  [1, 'Emberek és test'],
  [3, 'Állatok és természet'],
  [4, 'Étel és ital'],
  [5, 'Utazás és helyek'],
  [6, 'Tevékenységek'],
  [7, 'Tárgyak'],
];
const MAX_VERSION = 13;
const images = new Set(Object.keys(EMOJI_IMAGES));

const groups = GROUPS.map(([id, name]) => {
  const items = data
    .filter((e) => e.group === id && (e.version <= MAX_VERSION || images.has(e.emoji)))
    .sort((a, b) => a.order - b.order)
    .map((e) => [e.emoji, e.label, (e.tags || []).filter((t) => t !== e.label).join(' ')]);
  return { name, items };
});

const out = {
  source: `emojibase-data ${version} (MIT), magyar nevek és kulcsszavak a Unicode CLDR alapján; minden emoji a Zászlók és a Szimbólumok csoport nélkül, bőrszín-változatok nélkül, csak a legfeljebb Emoji ${MAX_VERSION}.0 verziójúak (az újabbak közül csak a képként mellékeltek)`,
  groups,
};
fs.writeFileSync(path.join(root, 'public/emoji/hu.json'), JSON.stringify(out));
const all = groups.flatMap((g) => g.items.map((i) => i[0]));
fs.writeFileSync(
  path.join(root, 'lib/emojiAllowed.js'),
  `// A teljes emojikészletből választható emojik (a public/emoji/hu.json alapján generálva, lásd
// scripts/build-emoji.mjs): a szerver csak ezeket (és az alap-emojikat) fogadja el reakcióként.
export const ALLOWED_EMOJIS = new Set(${JSON.stringify(all)});
`
);
console.log(groups.map((g) => `${g.name}: ${g.items.length}`).join(', '), '| összesen:', all.length);
