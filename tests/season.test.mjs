import test from 'node:test';
import assert from 'node:assert/strict';
import { easterSunday, seasonFor, seasonFromUrl, SEASON_INLINE_JS } from '../lib/season.js';
import { agoHu } from '../lib/relTime.js';

test('húsvétvasárnap: ismert évek', () => {
  assert.deepEqual(easterSunday(2024), [3, 31]);
  assert.deepEqual(easterSunday(2025), [4, 20]);
  assert.deepEqual(easterSunday(2026), [4, 5]);
  assert.deepEqual(easterSunday(2027), [3, 28]);
  assert.deepEqual(easterSunday(2030), [4, 21]);
});

test('alkalmi kinézetek: a napok', () => {
  assert.equal(seasonFor('2026-12-01'), 'xmas');
  assert.equal(seasonFor('2026-12-25'), 'xmas');
  assert.equal(seasonFor('2026-12-26'), '');
  assert.equal(seasonFor('2026-12-31'), 'party');
  assert.equal(seasonFor('2027-01-01'), 'party');
  assert.equal(seasonFor('2027-01-02'), '');
  assert.equal(seasonFor('2026-09-16'), 'party');
  assert.equal(seasonFor('2026-09-15'), '');
  assert.equal(seasonFor('2026-10-23'), '');
  assert.equal(seasonFor('2026-10-24'), 'halloween');
  assert.equal(seasonFor('2026-10-31'), 'halloween');
  assert.equal(seasonFor('2026-11-01'), '');
  // 2026: húsvét április 5.: virágvasárnaptól (március 29.) húsvéthétfőig (április 6.)
  assert.equal(seasonFor('2026-03-28'), '');
  assert.equal(seasonFor('2026-03-29'), 'easter');
  assert.equal(seasonFor('2026-04-06'), 'easter');
  assert.equal(seasonFor('2026-04-07'), '');
  assert.equal(seasonFor('2026-06-01'), 'pride');
  assert.equal(seasonFor('2026-06-30'), 'pride');
  assert.equal(seasonFor('2026-07-01'), '');
});

test('a képek címében kipróbálható alkalom', () => {
  assert.equal(seasonFromUrl('https://x.hu/a?season=easter', '2026-07-01'), 'easter');
  assert.equal(seasonFromUrl('https://x.hu/a?season=none', '2026-12-10'), '');
  assert.equal(seasonFromUrl('https://x.hu/a?x=1', '2026-07-01'), 'xmas');
  assert.equal(seasonFromUrl('https://x.hu/a', '2026-06-10'), 'pride');
});

test('a fejléc szkriptje minden napra ugyanazt dönti, mint a szerver (2020-2035)', () => {
  let bad = 0;
  for (let t = Date.UTC(2020, 0, 1); t < Date.UTC(2036, 0, 1); t += 86400000) {
    const iso = new Date(t).toISOString().slice(0, 10);
    const cls = new Set();
    const g = {
      document: { documentElement: { classList: { add: (c) => cls.add(c) } } },
      location: { search: '' },
      URLSearchParams,
      Intl: { DateTimeFormat: function () { return { format: () => iso }; } },
      Date,
    };
    new Function(...Object.keys(g), SEASON_INLINE_JS)(...Object.values(g));
    const s = [...cls].find((c) => c.startsWith('season-'))?.slice(7) || '';
    if (s !== seasonFor(iso)) bad++;
    if (s === 'xmas' && !cls.has('xmas')) bad++;
  }
  assert.equal(bad, 0);
});

test('értesítés ideje: mindig a legnagyobb egység', () => {
  const now = Date.UTC(2026, 11, 24, 12, 0, 0);
  assert.equal(agoHu(now - 20 * 1000, now), 'épp most');
  assert.equal(agoHu(now - 5 * 60 * 1000, now), '5 perce');
  assert.equal(agoHu(now - 59 * 60 * 1000, now), '59 perce');
  assert.equal(agoHu(now - 3 * 3600 * 1000 - 50 * 60 * 1000, now), '3 órája');
  assert.equal(agoHu(now - 2 * 86400 * 1000 - 5 * 3600 * 1000, now), '2 napja');
  assert.equal(agoHu(0, now), '');
});

test('csempe díszítés: procedurális, csempénként egyedi, de újratöltéskor ugyanaz', async () => {
  const { snowDeco, grassDeco, rng, hashStr } = await import('../lib/seasonDeco.js');
  for (const fn of [snowDeco, grassDeco]) {
    const a = fn(360, rng(hashStr('a')));
    const a2 = fn(360, rng(hashStr('a')));
    const b = fn(360, rng(hashStr('b')));
    assert.equal(a.svg, a2.svg, 'ugyanaz a mag: ugyanaz a rajz');
    assert.notEqual(a.svg, b.svg, 'más csempe: más rajz');
    assert.match(a.svg, /^<svg [^>]*viewBox="0 0 \d+ \d+"/);
    assert.ok(a.box.w > 300 && a.box.w <= 360, 'a csempe szélességére készül (nem ismétlődő minta)');
    assert.ok(a.svg.length < 60000, 'kicsi marad (gyors)');
    const w = fn(180, rng(1));
    assert.ok(w.box.w < 180);
  }
  const t0 = performance.now();
  for (let i = 0; i < 20; i++) snowDeco(400, rng(i)), grassDeco(400, rng(i));
  assert.ok(performance.now() - t0 < 400, 'gyorsan elkészül');
});
