// Új lofi szám felvétele a heti videó zenéi közé, titkosítva (a szám licence nem engedi az önálló
// közzétételt, a repó pedig nyilvános).
// Használat: REEL_ZENE_KULCS=<kulcs> node scripts/reel/zene-titkositas.mjs <szám.mp3> <scripts/reel/zenek/nev.enc>
// Utána a scripts/reel/zenek.json "tracks" listájába: { "title", "credit" (a leírásban kért
// forrásmegjelölés pontosan), "file": "zenek/nev.enc" }.
// Új kulcs: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
// (kulcscserénél az összes számot újra kell titkosítani, és a GitHub-titkot is cserélni).
import fs from 'node:fs';
import { decryptTrack, encryptTrack, trackKey } from './music.mjs';

const [, , src, out] = process.argv;
if (!src || !out) {
  console.error('Használat: REEL_ZENE_KULCS=<kulcs> node scripts/reel/zene-titkositas.mjs <szám.mp3> <kimenet.enc>');
  process.exit(1);
}
const key = trackKey();
if (!key) {
  console.error('Hiányzik a REEL_ZENE_KULCS.');
  process.exit(1);
}
const buf = fs.readFileSync(src);
const enc = encryptTrack(buf, key);
if (!decryptTrack(enc, key).equals(buf)) throw new Error('Ellenőrzés sikertelen.');
fs.writeFileSync(out, enc);
console.log(`Kész: ${out} (${(enc.length / 1048576).toFixed(1)} MB)`);
