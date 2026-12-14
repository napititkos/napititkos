import crypto from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { addDays, dailyReelCaptions, mondayOf, reelCaptions, reelEntries, reelTokens, reelWeekFor, todayEntry } from '../lib/reelData.js';
import { metaClient } from '../scripts/reel/meta.mjs';

test('heti videó: az előző teljes hét, hétfőtől vasárnapig', () => {
  assert.deepEqual(reelWeekFor('2026-12-07'), { from: '2026-11-30', to: '2026-12-06' }); // hétfő
  assert.deepEqual(reelWeekFor('2026-12-13'), { from: '2026-11-30', to: '2026-12-06' }); // vasárnap
  assert.equal(mondayOf('2026-12-03'), '2026-11-30');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('heti videó: szavak a tipptípusokkal, csak a bekapcsolt, kijelölt tippek; az enumeráció lekerül', () => {
  const hints = {
    definicio: { enabled: true, words: [2] },
    indikator: { enabled: false, words: [0] },
    fodder: { enabled: true, words: [0, 2] },
  };
  const toks = reelTokens('Alma, fa körte (5)', hints);
  const words = toks.filter((t) => t.w >= 0);
  assert.deepEqual(words.map((t) => t.t), ['Alma', 'fa', 'körte']);
  assert.deepEqual(words[0].m, ['fodder']);
  assert.equal(words[1].m, undefined);
  assert.deepEqual(words[2].m, ['definicio', 'fodder']);
  assert.ok(!toks.some((t) => t.t.includes('(5)')));
});

test('heti videó: a hét napjai sorban, napi utolsó bejegyzés, élő javítással, a mai nap nélkül', () => {
  const history = [
    { id: 'a', shownDate: '2026-11-30', clue: 'Régi szöveg', answer: 'ALMA', hints: {} },
    { id: 'b', shownDate: '2026-11-30', clue: 'Csere aznap', answer: 'körte', hints: {} },
    { id: 'c', shownDate: '2026-12-02', clue: 'Szerdai', answer: 'SZILVA FA', hints: {} },
    { id: 'd', shownDate: '2026-12-07', clue: 'Mai', answer: 'MA', hints: {} },
  ];
  const list = [{ id: 'c', clue: 'Szerdai, javítva', answer: 'SZILVAFA', hints: { definicio: { enabled: true, words: [0] } } }];
  const e = reelEntries({ history, list, from: '2026-11-30', to: '2026-12-06', today: '2026-12-07' });
  assert.deepEqual(e.map((x) => x.date), ['2026-11-30', '2026-12-02']);
  assert.equal(e[0].answer, 'KÖRTE');
  assert.equal(e[0].dayNumber, 2);
  assert.equal(e[1].answer, 'SZILVAFA');
  assert.equal(e[1].enumeration, '(8)');
  assert.equal(e[1].weekday, 'szerda');
  assert.deepEqual(e[1].tokens[0].m, ['definicio']);
  // a folyamatban lévő hét mai és jövőbeli napja nem kerül bele
  const cur = reelEntries({ history, list, from: '2026-12-07', to: '2026-12-13', today: '2026-12-07' });
  assert.equal(cur.length, 0);
});

test('heti videó: a mai rejtvény a végére, megfejtés és tipp-kiemelés nélkül', () => {
  const history = [
    { id: 'c', shownDate: '2026-12-06', clue: 'Vasárnapi', answer: 'X', hints: {} },
    { id: 'd', shownDate: '2026-12-07', clue: 'Mai titkos rejtvény', answer: 'Szilva fa', difficulty: 4, hints: { definicio: { enabled: true, words: [0] } } },
  ];
  const t = todayEntry({ history, list: [], today: '2026-12-07' });
  assert.equal(t.difficulty, 4);
  assert.equal(todayEntry({ history: [{ ...history[1], difficulty: 9 }], list: [], today: '2026-12-07' }).difficulty, 0);
  assert.equal(t.date, '2026-12-07');
  assert.equal(t.dayNumber, 2);
  assert.equal(t.weekday, 'hétfő');
  assert.equal(t.enumeration, '(6,2)');
  assert.equal(t.answer, undefined);
  assert.ok(t.tokens.every((x) => x.m === undefined));
  assert.ok(!JSON.stringify(t).toUpperCase().includes('SZILVA'));
  assert.equal(todayEntry({ history, list: [], today: '2026-12-08' }), null);
});

test('heti videó: feliratok a dátumtartománnyal, megfejtés és em-dash nélkül', () => {
  const c = reelCaptions({ from: '2026-11-30', to: '2026-12-06', siteUrl: 'https://www.napititkos.hu' });
  assert.ok(c.fb.includes('2026.11.30.-2026.12.06.'));
  assert.ok(c.fbComment.endsWith('https://www.napititkos.hu/titkosiras'));
  assert.ok(/profilban/.test(c.ig) && !c.ig.includes('https://'));
  for (const s of Object.values(c)) assert.ok(!s.includes('\u2014') && !s.includes('\u2013'));
});

const hashtagCount = (s) => (s.match(/#[^\s#]+/g) || []).filter((h) => !/^#\d+$/.test(h)).length;

test('heti videó: a link hozzászólásban (FB és IG), TikTokon legfeljebb 5 hashtag', () => {
  const c = reelCaptions({ from: '2026-11-30', to: '2026-12-06', siteUrl: 'https://www.napititkos.hu' });
  assert.ok(/első hozzászólásban/.test(c.fb) && /első hozzászólásban/.test(c.ig));
  assert.ok(c.igComment.endsWith('https://www.napititkos.hu/titkosiras'));
  assert.ok(hashtagCount(c.tt) <= 5, c.tt);
  assert.ok(!c.tt.includes('#fyp'));
});

test('napi videó: feliratok a sorszámmal és dátummal, link csak hozzászólásban, TikTokon max. 5 hashtag', () => {
  const c = dailyReelCaptions({ dayNumber: 303, date: '2026-12-08', siteUrl: 'https://www.napititkos.hu' });
  assert.ok(c.fb.startsWith('Napi Titkosírás #303 · 2026. december 8.'), c.fb);
  // TikTokon a sorszám (#303) is hashtagnek számít: vele együtt legfeljebb 5
  assert.ok(c.tt.includes('#303') && (c.tt.match(/#[^\s#]+/g) || []).length <= 5, c.tt);
  assert.ok(!c.fb.includes('https://') && !c.ig.includes('https://'));
  assert.ok(c.fbComment.endsWith('https://www.napititkos.hu/titkosiras'));
  assert.ok(c.igComment.endsWith('https://www.napititkos.hu/titkosiras'));
  assert.ok(hashtagCount(c.tt) <= 5, c.tt);
  assert.ok(c.ytTitle.length <= 100 && c.ytTitle.includes('#Shorts'));
  assert.ok(c.ytDescription.includes('https://www.napititkos.hu/titkosiras'));
  for (const s of Object.values(c)) assert.ok(!s.includes('\u2014') && !s.includes('\u2013'), s);
});

// Hamis Graph szerver a feltöltésekhez.
async function fakeGraph() {
  const log = [];
  let polls = 0;
  let igUploads = 0;
  const srv = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (d) => chunks.push(d));
    req.on('end', () => {
      const u = new URL(req.url, 'http://x');
      const body = Buffer.concat(chunks);
      log.push({ method: req.method, path: u.pathname, headers: req.headers, size: body.length, form: Object.fromEntries(new URLSearchParams(body.toString())) });
      const send = (o, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
      const base = `http://127.0.0.1:${srv.address().port}`;
      if (u.pathname === '/111/video_reels' && log.at(-1).form.upload_phase === 'start') return send({ video_id: 'v1', upload_url: `${base}/up/v1` });
      if (u.pathname === '/111/video_reels' && log.at(-1).form.upload_phase === 'finish') return send({ success: true });
      // az Instagram feltöltője az első kérésre ProcessingFailedError-t ad (mint élesben), másodikra sikerül
      if (u.pathname === '/up/ct9' && ++igUploads === 1) return send({ debug_info: { retriable: false, type: 'ProcessingFailedError', message: 'Request processing failed' } }, 400);
      if (u.pathname.startsWith('/up/')) return send({ success: true });
      if (u.pathname === '/178/media') return send({ id: 'ct9', uri: `${base}/up/ct9` });
      if (u.pathname === '/ct9') return send({ status_code: ++polls < 3 ? 'IN_PROGRESS' : 'FINISHED' });
      if (u.pathname === '/178/media_publish') return send({ id: 'm9' });
      if (u.pathname === '/v1/comments') return send({ id: 'c9' });
      if (u.pathname === '/v1/thumbnails') return send({ success: true });
      send({ error: { message: 'ismeretlen' } }, 404);
    });
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  return { srv, log, base: `http://127.0.0.1:${srv.address().port}` };
}

test('Reels feltöltés: a feltöltő hibaüzenete (debug_info) látszik, és más hibánál nem próbálja újra', async () => {
  let n = 0;
  const srv = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.writeHead(req.url.startsWith('/178/media') ? 200 : 400, { 'content-type': 'application/json' });
      if (req.url.startsWith('/178/media')) return res.end(JSON.stringify({ id: 'ct1', uri: `http://127.0.0.1:${srv.address().port}/up/ct1` }));
      n++;
      res.end(JSON.stringify({ debug_info: { retriable: false, type: 'AuthError', message: 'unauthorized user request' } }));
    });
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const file = path.join(os.tmpdir(), `reel-hiba-${process.pid}.mp4`);
  fs.writeFileSync(file, Buffer.alloc(100, 1));
  try {
    const base = `http://127.0.0.1:${srv.address().port}`;
    const meta = metaClient({ token: 'tok', graphBase: base, sleep: async () => {} });
    await assert.rejects(meta.instagramReel({ igUserId: '178', file, caption: 'x', pollMs: 0 }), /unauthorized user request/);
    assert.equal(n, 1);
  } finally {
    srv.close();
    fs.rmSync(file, { force: true });
  }
});

test('Instagram: ha a közvetlen feltöltést a Meta tartósan elutasítja, rejtett Facebook-videó letöltési címéről veszi át, utána a segédvideó törlődik', async () => {
  const log = [];
  let polls = 0;
  const srv = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (d) => chunks.push(d));
    req.on('end', () => {
      const u = new URL(req.url, 'http://x');
      const body = Buffer.concat(chunks);
      const form = req.headers['content-type']?.startsWith('application/x-www-form-urlencoded') ? Object.fromEntries(new URLSearchParams(body.toString())) : {};
      log.push({ method: req.method, path: u.pathname, query: Object.fromEntries(u.searchParams), headers: req.headers, size: body.length, form, raw: body });
      const base = `http://127.0.0.1:${srv.address().port}`;
      const send = (o, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
      if (u.pathname === '/178/media' && form.upload_type === 'resumable') return send({ id: 'ct1', uri: `${base}/up/ct1` });
      if (u.pathname === '/up/ct1') return send({ debug_info: { retriable: false, type: 'ProcessingFailedError', message: 'Request processing failed' } }, 400);
      if (u.pathname === '/111/videos') return send({ id: 'hv1' });
      if (u.pathname === '/111/photos') return send({ id: 'ph1' });
      if (u.pathname === '/ph1' && req.method === 'GET') return send({ images: [{ width: 540, source: `${base}/cdn/kicsi.jpg` }, { width: 1080, source: `${base}/cdn/nagy.jpg` }] });
      if (u.pathname === '/ph1' && req.method === 'DELETE') return send({ success: true });
      if (u.pathname === '/hv1' && req.method === 'GET') return send(++polls < 2 ? { status: { video_status: 'processing' } } : { status: { video_status: 'ready' }, source: `${base}/cdn/hv1.mp4` });
      if (u.pathname === '/hv1' && req.method === 'DELETE') return send({ success: true });
      if (u.pathname === '/178/media' && form.video_url) return send({ id: 'ct2' });
      if (u.pathname === '/ct2') return send({ status_code: 'FINISHED' });
      if (u.pathname === '/178/media_publish') return send({ id: 'm2' });
      send({ error: { message: 'ismeretlen' } }, 404);
    });
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const file = path.join(os.tmpdir(), `ig-kerulo-${process.pid}.mp4`);
  fs.writeFileSync(file, Buffer.alloc(5000, 2));
  const png = path.join(os.tmpdir(), `ig-borito-${process.pid}.png`);
  fs.writeFileSync(png, Buffer.from('89504e470d0a1a0a', 'hex'));
  try {
    const base = `http://127.0.0.1:${srv.address().port}`;
    const meta = metaClient({ token: 'tok', graphBase: base, sleep: async () => {} });
    const warns = [];
    let committed = false;
    const id = await meta.instagramReel({ igUserId: '178', file, caption: 'IG szöveg', thumbOffsetMs: 3000, pollMs: 0, coverFile: png, fallbackPageId: '111', onWarn: (m) => warns.push(m), onCommit: () => { committed = true; } });
    assert.equal(id, 'm2');
    assert.ok(committed);
    assert.equal(log.filter((l) => l.path === '/up/ct1').length, 3, 'előbb háromszor próbálja a közvetlen feltöltést');
    const hv = log.find((l) => l.path === '/111/videos');
    assert.match(hv.headers['content-type'], /^multipart\/form-data/);
    const raw = hv.raw.toString('latin1');
    assert.ok(/name="published"\r\n\r\nfalse/.test(raw) && /name="no_story"\r\n\r\ntrue/.test(raw), 'rejtett, hírfolyamba nem kerülő videó');
    const c2 = log.find((l) => l.path === '/178/media' && l.form.video_url);
    assert.equal(c2.form.video_url, `${base}/cdn/hv1.mp4`);
    assert.equal(c2.form.caption, 'IG szöveg');
    assert.equal(c2.form.thumb_offset, '3000');
    assert.equal(log.find((l) => l.path === '/178/media_publish').form.creation_id, 'ct2');
    assert.ok(log.some((l) => l.path === '/hv1' && l.method === 'DELETE'), 'a segédvideó törlődik');
    // saját borítókép: rejtett fotóként fel, a legnagyobb változata cover_url-ként mindkét konténerben, utána törlődik
    const ph = log.find((l) => l.path === '/111/photos');
    assert.ok(/name="published"\r\n\r\nfalse/.test(ph.raw.toString('latin1')));
    assert.ok(log.filter((l) => l.path === '/178/media').every((l) => l.form.cover_url === `${base}/cdn/nagy.jpg`));
    assert.ok(log.some((l) => l.path === '/ph1' && l.method === 'DELETE'), 'a rejtett borítókép törlődik');
    assert.equal(warns.length, 1);
    // kerülőút nélkül (fallbackPageId nélkül) a hiba továbbmegy, és nincs rejtett videó
    const n = log.length;
    await assert.rejects(meta.instagramReel({ igUserId: '178', file, caption: 'x', pollMs: 0 }), /Request processing failed/);
    assert.ok(!log.slice(n).some((l) => l.path === '/111/videos'));
  } finally {
    srv.close();
    fs.rmSync(file, { force: true });
    fs.rmSync(png, { force: true });
  }
});

test('Instagram: nyilvános tárhellyel az eredeti videót és a borítót letöltési címről veszi át, közvetlen feltöltés nélkül; utána mindkettő törlődik', async () => {
  const log = [];
  const srv = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (d) => chunks.push(d));
    req.on('end', () => {
      const u = new URL(req.url, 'http://x');
      const form = Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString()));
      log.push({ method: req.method, path: u.pathname, form });
      const send = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
      if (u.pathname === '/178/media') return send({ id: 'ct5' });
      if (u.pathname === '/ct5') return send({ status_code: 'FINISHED' });
      if (u.pathname === '/178/media_publish') return send({ id: 'm5' });
      res.writeHead(404); res.end('{}');
    });
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const file = path.join(os.tmpdir(), `ig-blob-${process.pid}.mp4`);
  fs.writeFileSync(file, Buffer.alloc(100, 1));
  const png = path.join(os.tmpdir(), `ig-blob-${process.pid}.png`);
  fs.writeFileSync(png, Buffer.from('89504e470d0a1a0a', 'hex'));
  try {
    const meta = metaClient({ token: 'tok', graphBase: `http://127.0.0.1:${srv.address().port}`, sleep: async () => {} });
    const hosted = [], cleaned = [];
    const host = async (f, type) => { hosted.push([path.extname(f), type]); const url = `https://x.public.blob.vercel-storage.com/${path.basename(f)}`; return { url, cleanup: async () => { cleaned.push(url); } }; };
    const id = await meta.instagramReel({ igUserId: '178', file, caption: 'IG', coverFile: png, pollMs: 0, fallbackPageId: '111', host });
    assert.equal(id, 'm5');
    assert.deepEqual(hosted, [['.png', 'image/png'], ['.mp4', 'video/mp4']]);
    const c = log.find((l) => l.path === '/178/media');
    assert.equal(c.form.video_url, `https://x.public.blob.vercel-storage.com/${path.basename(file)}`);
    assert.equal(c.form.cover_url, `https://x.public.blob.vercel-storage.com/${path.basename(png)}`);
    assert.ok(!c.form.upload_type, 'nincs közvetlen (resumable) feltöltés');
    assert.ok(!log.some((l) => l.path.startsWith('/111/')), 'nincs rejtett Facebook-segédfájl');
    assert.equal(cleaned.length, 2, 'a videó és a borító is törlődik');
  } finally {
    srv.close();
    fs.rmSync(file, { force: true });
    fs.rmSync(png, { force: true });
  }
});

test('blobHost: kulcs az oldaltól, nyilvános, véletlen utótagú feltöltés és törlés; beállítás nélkül null', async () => {
  const { blobHost } = await import('../scripts/reel/blobHost.mjs');
  const file = path.join(os.tmpdir(), `blob-${process.pid}.mp4`);
  fs.writeFileSync(file, Buffer.alloc(10, 1));
  try {
    const calls = [];
    const sdk = {
      put: async (name, body, opts) => { calls.push(['put', name, body.length, opts]); return { url: 'https://s.public.blob.vercel-storage.com/reel/x-abc.mp4' }; },
      del: async (url, opts) => { calls.push(['del', url, opts]); },
    };
    const okFetch = async (url, init) => { calls.push(['fetch', url, init.headers.Authorization]); return new Response(JSON.stringify({ token: 'vercel_blob_rw_x' }), { status: 200 }); };
    const host = await blobHost({ site: 'https://oldal', auth: { Authorization: 'Bearer cron' }, fetchImpl: okFetch, sdk });
    const h = await host(file, 'video/mp4');
    await h.cleanup();
    assert.deepEqual(calls[0], ['fetch', 'https://oldal/api/social/reel/blob', 'Bearer cron']);
    assert.equal(calls[1][1], `reel/${path.basename(file)}`);
    assert.deepEqual({ ...calls[1][3] }, { access: 'public', addRandomSuffix: true, contentType: 'video/mp4', token: 'vercel_blob_rw_x', multipart: false });
    assert.deepEqual(calls[2], ['del', 'https://s.public.blob.vercel-storage.com/reel/x-abc.mp4', { token: 'vercel_blob_rw_x' }]);
    assert.equal(h.url, 'https://s.public.blob.vercel-storage.com/reel/x-abc.mp4');
    const none = await blobHost({ site: 'https://oldal', auth: {}, fetchImpl: async () => new Response('{}', { status: 404 }), sdk });
    assert.equal(none, null);
    const bad = await blobHost({ site: 'https://oldal', auth: {}, fetchImpl: async () => { throw new Error('hálózat'); }, sdk });
    assert.equal(bad, null);
  } finally {
    fs.rmSync(file, { force: true });
  }
});

test('Instagram: a rejtett videó letöltési címe csak a Meta CDN-je lehet', async () => {
  const srv = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.writeHead(200, { 'content-type': 'application/json' });
      if (req.url.startsWith('/111/videos')) return res.end(JSON.stringify({ id: 'hv9' }));
      res.end(JSON.stringify({ status: { video_status: 'ready' }, source: 'https://evil.example.com/x.mp4' }));
    });
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const file = path.join(os.tmpdir(), `ig-cdn-${process.pid}.mp4`);
  fs.writeFileSync(file, Buffer.alloc(100, 2));
  try {
    const meta = metaClient({ token: 'tok', graphBase: `http://127.0.0.1:${srv.address().port}`, sleep: async () => {} });
    await assert.rejects(meta.hostVideo({ pageId: '111', file, pollMs: 0 }), /váratlan letöltési cím/);
  } finally {
    srv.close();
    fs.rmSync(file, { force: true });
  }
});

test('Reels feltöltés: Facebook (start, bináris feltöltés OAuth fejléccel, finish) és Instagram (konténer, feltöltés, várakozás, közzététel)', async () => {
  const { srv, log, base } = await fakeGraph();
  const file = path.join(os.tmpdir(), `reel-teszt-${process.pid}.mp4`);
  fs.writeFileSync(file, Buffer.alloc(4096, 7));
  try {
    const meta = metaClient({ token: 'tok', graphBase: base, sleep: async () => {} });
    const png = path.join(os.tmpdir(), `reel-borito-${process.pid}.png`);
    fs.writeFileSync(png, Buffer.from('89504e470d0a1a0a', 'hex'));
    // onCommit: közvetlenül a közzététel (finish) előtt, a feltöltés után
    let fbCommitAt = -1;
    const vid = await meta.facebookReel({ pageId: '111', file, description: 'Leírás', thumbnail: png, onCommit: () => { fbCommitAt = log.length; } });
    assert.equal(vid, 'v1');
    assert.equal(log[fbCommitAt].form.upload_phase, 'finish');
    // a borítókép a feltöltés után, a közzététel előtt, elsődlegesként
    const th = log.findIndex((l) => l.path === '/v1/thumbnails');
    assert.ok(th > log.findIndex((l) => l.path === '/up/v1') && th < log.findIndex((l) => l.form.upload_phase === 'finish'));
    assert.match(log[th].headers['content-type'], /^multipart\/form-data/);
    assert.equal(log[th].headers.authorization, 'Bearer tok');
    fs.rmSync(png, { force: true });
    // ha a borítókép nem megy, a videó attól még kimegy
    const warns = [];
    assert.equal(await meta.facebookReel({ pageId: '111', file, description: 'L', thumbnail: '/nincs/ilyen.png', onWarn: (m) => warns.push(m) }), 'v1');
    assert.equal(warns.length, 1);
    const up = log.find((l) => l.path === '/up/v1');
    assert.equal(up.headers.authorization, 'OAuth tok');
    assert.equal(up.headers.file_size, '4096');
    assert.equal(up.size, 4096);
    const fin = log.find((l) => l.form.upload_phase === 'finish');
    assert.equal(fin.form.video_state, 'PUBLISHED');
    assert.equal(fin.form.description, 'Leírás');
    assert.ok(log.every((l) => !String(l.path).includes('tok')));

    let igCommitAt = -1;
    const mid = await meta.instagramReel({ igUserId: '178', file, caption: 'IG', thumbOffsetMs: 3400, pollMs: 0, onCommit: () => { igCommitAt = log.length; } });
    assert.equal(log[igCommitAt].path, '/178/media_publish');
    assert.equal(log.filter((l) => l.path === '/up/ct9').length, 2, 'ProcessingFailedError után ugyanabba a konténerbe újra feltölt');
    assert.equal(mid, 'm9');
    const ct = log.find((l) => l.path === '/178/media');
    assert.equal(ct.form.media_type, 'REELS');
    assert.equal(ct.form.upload_type, 'resumable');
    assert.equal(ct.form.thumb_offset, '3400');
    assert.equal(log.filter((l) => l.path === '/ct9').length, 3);
    assert.equal(log.find((l) => l.path === '/178/media_publish').form.creation_id, 'ct9');
  } finally {
    srv.close();
    fs.rmSync(file, { force: true });
  }
});

test('Reels feltöltés: a token csak Meta (vagy a beállított Graph) címre mehet', () => {
  const meta = metaClient({ token: 't', graphBase: 'http://127.0.0.1:5555' });
  assert.ok(meta.uploadAllowed('https://rupload.facebook.com/video-upload/v24.0/1'));
  assert.ok(meta.uploadAllowed('http://127.0.0.1:5555/up/1'));
  assert.ok(!meta.uploadAllowed('https://evil.example.com/up'));
  assert.ok(!meta.uploadAllowed('http://rupload.facebook.com/x'));
  assert.ok(!meta.uploadAllowed('https://facebook.com.evil.example/x'));
});

test('heti videó zene: alapból a saját zene, kezdőpont mp-ben vagy pp:mm-ben, elhalkulás a végén', async () => {
  const { musicSettings, audioArgs } = await import('../scripts/reel/render.mjs');
  const def = musicSettings({});
  assert.ok(def.file.endsWith('zene.m4a') && fs.existsSync(def.file));
  assert.equal(def.start, 0);
  assert.equal(def.fade, 3);
  assert.equal(musicSettings({ REEL_MUSIC_START: '0:33' }).start, 33);
  assert.equal(musicSettings({ REEL_MUSIC_START: '1:05.5' }).start, 65.5);
  assert.equal(musicSettings({ REEL_FADE_OUT: '' }).fade, 3);
  assert.equal(musicSettings({ REEL_FADE_OUT: '5' }).fade, 5);
  assert.throws(() => musicSettings({ REEL_MUSIC_START: 'fél perc' }));
  assert.throws(() => musicSettings({ REEL_MUSIC: '/nincs/ilyen.mp3' }));
  assert.equal(musicSettings({ REEL_MUSIC: 'none' }).file, null);
  assert.equal(musicSettings({ REEL_MUSIC_START: 'auto' }).start, 'auto');
  const a = audioArgs({ file: 'x.mp3', start: 33, fade: 3 }, 74);
  assert.deepEqual(a.input, ['-ss', '33', '-i', 'x.mp3']);
  assert.ok(a.filter[1].includes('atrim=0:74.00') && a.filter[1].includes('afade=t=out:st=71.00:d=3'));
  assert.ok(audioArgs({ file: null }, 10).input.join(' ').includes('anullsrc'));
  // hanghatásokkal: a zene és a hanghatások keverése (filter_complex), a kimenet a keverék
  const b = audioArgs({ file: 'x.mp3', start: 33, fade: 3 }, 20, '/tmp/s.wav');
  assert.deepEqual(b.input, ['-ss', '33', '-i', 'x.mp3', '-i', '/tmp/s.wav']);
  assert.deepEqual(b.map, ['-map', '[a]']);
  assert.ok(b.filter[0] === '-filter_complex' && /\[m\]\[s\]amix=inputs=2:duration=first:normalize=0\[a\]$/.test(b.filter[1]));
  const c = audioArgs({ file: null }, 20, '/tmp/s.wav');
  assert.ok(c.input.join(' ').includes('anullsrc') && c.filter[1].includes('amix'));
});

test('hanghatások: gépelés, dobozok, kattintás a megadott időpontokban; determinisztikus WAV', async () => {
  const { renderSfx, writeSfxWav } = await import('../scripts/reel/sfx.mjs');
  const ev = [{ t: 0.1, kind: 'key' }, { t: 0.2, kind: 'space' }, { t: 0.5, kind: 'pop', i: 2 }, { t: 0.8, kind: 'click' }, { t: 0.65, kind: 'pop', f: 190 }];
  const a = renderSfx(ev, 1), b = renderSfx(ev, 1);
  assert.equal(a.length, 48000);
  assert.deepEqual(a, b);
  const peak = (from, to) => Math.max(...Array.from(a.slice(from * 48000, to * 48000)).map(Math.abs));
  assert.equal(peak(0, 0.099), 0, 'az első leütés előtt csend');
  for (const [f, t] of [[0.1, 0.15], [0.2, 0.27], [0.5, 0.62], [0.8, 0.83]]) assert.ok(peak(f, t) > 0.02, `${f}: hallható`);
  assert.ok(Math.max(...Array.from(a).map(Math.abs)) < 1, 'nincs túlvezérlés');
  const f = path.join(os.tmpdir(), `sfx-${process.pid}.wav`);
  writeSfxWav(f, ev, 1);
  const buf = fs.readFileSync(f);
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.readUInt32LE(24), 48000);
  assert.equal(buf.length, 44 + 48000 * 4);
  fs.rmSync(f);
});

test('heti videó témája: ISO-hét szerint, páros hét világos, páratlan sötét', async () => {
  const { isoWeek, weekTheme } = await import('../lib/reelData.js');
  assert.equal(isoWeek('2026-11-30'), 49);
  assert.equal(isoWeek('2026-12-07'), 50);
  assert.equal(isoWeek('2020-12-28'), 53);
  assert.equal(isoWeek('2027-01-04'), 1);
  assert.equal(weekTheme('2026-11-30'), 'dark');
  assert.equal(weekTheme('2026-12-07'), 'light');
});

test('TikTok: darabolás (64 MB-ig egy darab, fölötte 10 MB-osak, a maradék az utolsóban)', async () => {
  const { chunkPlan } = await import('../scripts/reel/tiktok.mjs');
  const MB = 1024 * 1024;
  assert.deepEqual(chunkPlan(7 * MB), { chunkSize: 7 * MB, count: 1 });
  assert.deepEqual(chunkPlan(64 * MB), { chunkSize: 64 * MB, count: 1 });
  assert.deepEqual(chunkPlan(95 * MB), { chunkSize: 10 * MB, count: 9 });
});

test('TikTok: piszkozat-feltöltés (init, PUT Content-Range fejléccel, állapot a postafiókba kerülésig); a feltöltési cím ellenőrzött', async () => {
  const { tiktokClient } = await import('../scripts/reel/tiktok.mjs');
  const log = [];
  let polls = 0;
  const srv = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (d) => chunks.push(d));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      log.push({ method: req.method, path: req.url, headers: req.headers, size: body.length, json: req.headers['content-type']?.startsWith('application/json') ? JSON.parse(body.toString()) : null });
      const send = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
      const base = `http://127.0.0.1:${srv.address().port}`;
      if (req.url === '/v2/post/publish/inbox/video/init/') return send({ data: { publish_id: 'v_inbox_file~v2.123', upload_url: `${base}/upload/1` }, error: { code: 'ok' } });
      if (req.url === '/upload/1') { res.writeHead(201); return res.end(); }
      if (req.url === '/v2/post/publish/status/fetch/') return send({ data: { status: ++polls < 2 ? 'PROCESSING_UPLOAD' : 'SEND_TO_USER_INBOX' }, error: { code: 'ok' } });
      res.writeHead(404); res.end('{}');
    });
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const file = path.join(os.tmpdir(), `tt-teszt-${process.pid}.mp4`);
  fs.writeFileSync(file, Buffer.alloc(3000, 1));
  try {
    const tt = tiktokClient({ token: 'act.x', apiBase: `http://127.0.0.1:${srv.address().port}`, sleep: async () => {} });
    let ttCommitAt = -1;
    assert.deepEqual(await tt.inboxUpload({ file, pollMs: 0, onCommit: () => { ttCommitAt = log.length; } }), { id: 'v_inbox_file~v2.123', pending: false });
    assert.equal(log[ttCommitAt].method, 'PUT'); // az (utolsó) darab feltöltése előtt
    const init = log.find((l) => l.path.includes('/init/'));
    assert.equal(init.headers.authorization, 'Bearer act.x');
    assert.deepEqual(init.json.source_info, { source: 'FILE_UPLOAD', video_size: 3000, chunk_size: 3000, total_chunk_count: 1 });
    const put = log.find((l) => l.method === 'PUT');
    assert.equal(put.headers['content-range'], 'bytes 0-2999/3000');
    assert.equal(put.size, 3000);
    assert.equal(put.headers.authorization, undefined); // a token nem megy a feltöltési címre
    assert.ok(tt.uploadAllowed('https://open-upload.tiktokapis.com/upload/?id=1'));
    assert.ok(!tt.uploadAllowed('https://evil.example.com/x'));
    assert.ok(!tt.uploadAllowed('https://tiktokapis.com.evil.example/x'));
    // ha a TikTok sokáig dolgozza fel, az nem hiba: a feltöltés megvan, „pending” jelzéssel jön vissza
    polls = -1000;
    assert.deepEqual(await tt.inboxUpload({ file, pollMs: 0, maxPolls: 3 }), { id: 'v_inbox_file~v2.123', pending: true });
  } finally {
    srv.close();
    fs.rmSync(file, { force: true });
  }
});

test('tutorial: 8 epizód, a posztszövegekben a cím www nélkül, YouTube-cím legfeljebb 100 karakter', async () => {
  const { TUTORIAL_EPISODES, tutorialCaptions } = await import('../lib/tutorialReel.js');
  assert.equal(TUTORIAL_EPISODES.length, 8);
  const c = tutorialCaptions(TUTORIAL_EPISODES[5], 'https://www.napititkos.hu');
  assert.ok(c.fbComment.endsWith('https://www.napititkos.hu/sudoku'));
  assert.ok(/első hozzászólásban/.test(c.ig) && !c.ig.includes('https://'));
  assert.ok(c.tt.includes(' napititkos.hu ') && !c.tt.includes('www.'));
  assert.ok(c.ytDescription.startsWith('Kisokos: Sudoku - Így fejtsd meg! Próbáld ki'));
  // csak egyszer szerepel az „Így fejtsd meg!”, és nincs „Így működik” / „Így játssz”
  for (const ep of TUTORIAL_EPISODES) {
    for (const s of Object.values(tutorialCaptions(ep, 'https://www.napititkos.hu'))) {
      assert.ok(!/Így működik|Így játssz/.test(s), s);
      assert.ok((s.match(/Így fejtsd meg!/g) || []).length <= 1, s);
    }
  }
  assert.ok(c.ytTitle.length <= 100 && c.ytTitle.includes('#Shorts'));
  for (const s of Object.values(c)) assert.ok(!s.includes('\u2013') && !s.includes('\u2014'));
  // TikTokon legfeljebb 5 hashtag, Instagramon a link hozzászólásban
  for (const ep of TUTORIAL_EPISODES) {
    const k = tutorialCaptions(ep, 'https://www.napititkos.hu');
    assert.ok(hashtagCount(k.tt) <= 5, k.tt);
    assert.ok(k.igComment && k.igComment.includes('https://www.napititkos.hu'));
  }
});

test('tutorial: tikTokTags legfeljebb 5 hashtaget hagy meg', async () => {
  const { tikTokTags } = await import('../lib/tutorialReel.js');
  assert.equal(tikTokTags('#a #b #c #d #e #f #g'), '#a #b #c #d #e');
  assert.equal(tikTokTags('#a szó #b'), '#a #b');
});

test('tutorial: mind a 8 epizód forgatókönyve teljes (szövegek, tábla, megoldás)', async () => {
  const { tutorialEpisodeData } = await import('../scripts/reel/tutorialData.mjs');
  const kinds = [];
  for (let i = 0; i < 8; i++) {
    const d = tutorialEpisodeData(i);
    kinds.push(d.kind);
    assert.ok(d.beats.length >= 4, d.episode.id);
    if (d.episode.id === 'kezdetek') {
      // előbb a rejtvény három része, utána a rejtvény és a zárójeles szám
      assert.deepEqual(d.beats.slice(0, 4).map((b) => b.comp), [0, 1, 2, 3]);
      assert.ok(d.beats[5].enumFocus && d.beats[5].task === 0);
    }
    for (const b of d.beats) assert.ok(b.text.length > 10 && b.text.length < 200 && !/[–—]/.test(b.text), `${d.episode.id}: ${b.text}`);
    if (d.kind === 'titkos') {
      // minden feladatnak van definíciója és megoldás-lépése; a Kisokos összes példája benne van
      d.tasks.forEach((t, k) => {
        assert.ok(t.tokens.some((x) => x.m?.includes('definicio')), `${d.episode.id} ${k}`);
        assert.ok(d.beats.some((b) => b.task === k && b.answer), `${d.episode.id} ${k}: nincs megoldás`);
      });
      const n = { kezdetek: 1, szojatek: 2, betujatek: 2, joker: 3 }[d.episode.id];
      assert.equal(d.tasks.length, n, d.episode.id);
    }
    if (d.kind === 'szo') for (const b of d.beats.filter((x) => x.path)) assert.equal(b.path.length, Array.from(b.word).length);
    if (d.kind === 'sudoku') {
      const b = d.beats[1];
      assert.ok(!d.givens[b.cell] && b.digit >= 1 && b.digit <= 6);
      const c = d.beats[3];
      assert.equal(d.givens[c.clashWith] || (c.clashWith === b.cell ? b.digit : 0), c.clashDigit);
    }
  }
  assert.deepEqual(kinds, ['titkos', 'szo', 'titkos', 'szolanc', 'titkos', 'sudoku', 'titkos', 'mini']);
  assert.equal(tutorialEpisodeData(8).episode.id, 'kezdetek');
});

test('YouTube: folytatható feltöltés (metaadat, majd a videó a kapott címre), a token csak Google-címre', async () => {
  const { youtubeClient } = await import('../scripts/reel/youtube.mjs');
  const log = [];
  const srv = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (d) => chunks.push(d));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      log.push({ method: req.method, path: req.url, headers: req.headers, size: body.length, json: req.method === 'POST' ? JSON.parse(body.toString()) : null });
      const base = `http://127.0.0.1:${srv.address().port}`;
      if (req.method === 'POST' && req.url.startsWith('/upload/youtube/v3/videos?uploadType=resumable')) { res.writeHead(200, { location: `${base}/up/sess1` }); return res.end(); }
      if (req.method === 'PUT' && req.url === '/up/sess1') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ id: 'yt123', status: { privacyStatus: 'private' } })); }
      res.writeHead(404); res.end('{}');
    });
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const file = path.join(os.tmpdir(), `yt-teszt-${process.pid}.mp4`);
  fs.writeFileSync(file, Buffer.alloc(2500, 3));
  try {
    const yt = youtubeClient({ token: 'ya29.x', apiBase: `http://127.0.0.1:${srv.address().port}` });
    let ytCommitAt = -1;
    const r = await yt.upload({ file, title: 'Cím #Shorts', description: 'Leírás', tags: ['a'], onCommit: () => { ytCommitAt = log.length; } });
    assert.equal(ytCommitAt, 1); // a konténer (init) után, a videó feltöltése előtt
    assert.deepEqual(r, { id: 'yt123', privacy: 'private', url: 'https://www.youtube.com/shorts/yt123' });
    const init = log[0];
    assert.equal(init.headers.authorization, 'Bearer ya29.x');
    assert.equal(init.headers['x-upload-content-length'], '2500');
    assert.equal(init.json.snippet.title, 'Cím #Shorts');
    assert.equal(init.json.status.privacyStatus, 'public');
    assert.equal(init.json.status.selfDeclaredMadeForKids, false);
    assert.equal(log[1].size, 2500);
    // próbafuttatásnál privát
    await yt.upload({ file, title: '[TESZT] Cím', description: 'Leírás', privacy: 'private' });
    assert.equal(log[2].json.status.privacyStatus, 'private');
    assert.ok(yt.uploadAllowed('https://www.googleapis.com/upload/youtube/v3/videos?upload_id=1'));
    assert.ok(!yt.uploadAllowed('https://evil.example.com/x'));
    assert.ok(!yt.uploadAllowed('https://googleapis.com.evil.example/x'));
  } finally {
    srv.close();
    fs.rmSync(file, { force: true });
  }
});

test('Instagram: a poszt nyilvános linkje (permalink), hiba esetén null', async () => {
  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(url);
    if (url.includes('/m1?')) return new Response(JSON.stringify({ permalink: 'https://www.instagram.com/reel/abc/' }), { status: 200 });
    return new Response(JSON.stringify({ error: { message: 'nincs' } }), { status: 400 });
  };
  const meta = metaClient({ token: 't', graphBase: 'http://127.0.0.1:1', fetchImpl: fakeFetch });
  assert.equal(await meta.permalink('m1'), 'https://www.instagram.com/reel/abc/');
  assert.equal(await meta.permalink('m2'), null);
  assert.ok(calls[0].includes('fields=permalink'));
});

test('zene: a lista érvényes (cím, credit, a szerző letöltési linkje), a sorsolás hetente determinisztikus', async () => {
  const { loadTracks, pickTrack } = await import('../scripts/reel/music.mjs');
  // kulcs nélkül csak a letölthetők, kulccsal a repóban titkosítva tároltak is
  const open = loadTracks();
  assert.ok(open.length >= 1 && open.every((t) => /^https:\/\/drive\.google\.com\//.test(t.download)));
  const tracks = loadTracks(undefined, { key: Buffer.alloc(32) });
  assert.ok(tracks.length >= 5);
  for (const t of tracks) {
    assert.match(t.credit, /^Chillpeach - .+ : https:\/\/youtu\.be\/[\w-]+$/);
    assert.ok(t.download || fs.existsSync(t.file), t.title);
    if (t.file) assert.equal(fs.readFileSync(t.file).subarray(0, 4).toString(), 'NTZ1', `${t.title}: nincs titkosítva`);
  }
  const list = [{ title: 'A' }, { title: 'B' }, { title: 'C' }];
  assert.equal(pickTrack(list, '2026-11-30'), pickTrack(list, '2026-11-30'));
  const seen = new Set(['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07'].map((d) => pickTrack(list, d).title));
  assert.ok(seen.size >= 2);
  assert.equal(pickTrack([], 'x'), null);
});

test('zene: letöltés csak a szerző Drive-linkjéről; a Drive megerősítő oldalát követi; a fájl nem kerül a repóba', async () => {
  const { downloadTrack } = await import('../scripts/reel/music.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zene-'));
  await assert.rejects(downloadTrack({ title: 'x', download: 'https://evil.example.com/a.mp3' }, dir), /Nem engedélyezett/);
  const calls = [];
  const audio = Buffer.alloc(20000, 9);
  const fakeFetch = async (url) => {
    calls.push(url);
    if (url.includes('confirm=')) return new Response(audio, { status: 200, headers: { 'content-type': 'audio/mpeg' } });
    return new Response('<html><form action="https://drive.usercontent.google.com/download" method="get"><input type="hidden" name="id" value="ABC"><input type="hidden" name="confirm" value="t"></form></html>', { status: 200, headers: { 'content-type': 'text/html' } });
  };
  const f = await downloadTrack({ title: 'In Dreamland', download: 'https://drive.google.com/uc?export=download&id=ABC' }, dir, { fetchImpl: fakeFetch });
  assert.equal(fs.statSync(f).size, 20000);
  assert.ok(calls[1].startsWith('https://drive.usercontent.google.com/download?') && calls[1].includes('confirm=t'));
  assert.ok(!fs.readdirSync(path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'scripts', 'reel')).some((n) => /\.(mp3|wav|audio)$/.test(n)), 'zenefájl nincs a repóban');
});

test('ütemkövetés: szabályos ütemes jelből a tempó és az első ütem helye', async () => {
  const { beatsFromPcm } = await import('../scripts/reel/music.mjs');
  const rate = 11025;
  const bpm = 84;
  const off = 0.41;
  const x = new Float32Array(rate * 40);
  for (let k = 0; off + (k * 60) / bpm < 40; k++) {
    const i0 = Math.round((off + (k * 60) / bpm) * rate);
    for (let j = 0; j < 900 && i0 + j < x.length; j++) x[i0 + j] += Math.sin((2 * Math.PI * 60 * j) / rate) * Math.exp(-j / 250) * (k % 2 ? 0.6 : 1);
  }
  const r = beatsFromPcm(x, rate);
  assert.ok(Math.abs(r.bpm - bpm) < 0.6, String(r.bpm));
  const err = Math.abs(((r.offset - off + r.period / 2) % r.period) - r.period / 2);
  assert.ok(err < 0.04, `fáziseltérés: ${err}`);
});

test('zene: a kezdőpont ott van, ahol a basszus belép', async () => {
  const { bassStartFromPcm } = await import('../scripts/reel/music.mjs');
  const rate = 11025;
  const len = 60 * rate;
  const x = new Float32Array(len);
  // végig halk magas hang (hi-hat/pad), 20 mp-től erős 55 Hz-es basszus
  for (let i = 0; i < len; i++) {
    const t = i / rate;
    x[i] = 0.05 * Math.sin(2 * Math.PI * 2000 * t) + (t >= 20 ? 0.4 * Math.sin(2 * Math.PI * 55 * t) : 0);
  }
  const s = bassStartFromPcm(x, rate);
  assert.ok(s >= 19.75 && s <= 20.25, `basszus belépése: ${s}`);
  // ha az elejétől szól, 0
  const y = new Float32Array(len);
  for (let i = 0; i < len; i++) y[i] = 0.4 * Math.sin((2 * Math.PI * 55 * i) / rate);
  assert.equal(bassStartFromPcm(y, rate), 0);
});

test('zene: a repóbeli számok titkosítva vannak, a kulccsal visszafejthetők, rossz kulccsal nem', async () => {
  const { encryptTrack, decryptTrack, obtainTrack, trackKey } = await import('../scripts/reel/music.mjs');
  const key = crypto.randomBytes(32);
  const audio = crypto.randomBytes(50000);
  const enc = encryptTrack(audio, key);
  assert.ok(!enc.includes(audio.subarray(0, 64)));
  assert.ok(decryptTrack(enc, key).equals(audio));
  assert.throws(() => decryptTrack(enc, crypto.randomBytes(32)), /nem az a kulcs/);
  assert.throws(() => decryptTrack(audio, key), /Nem titkosított/);
  assert.equal(trackKey({}), null);
  assert.equal(trackKey({ REEL_ZENE_KULCS: ` ${key.toString('base64')}\n` }).length, 32);
  assert.throws(() => trackKey({ REEL_ZENE_KULCS: 'rovid' }), /32 bájtos/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zene-'));
  const src = path.join(dir, 'a.enc');
  fs.writeFileSync(src, enc);
  const out = await obtainTrack({ title: 'Próba szám', file: src }, path.join(dir, 'ki'), { key });
  assert.ok(fs.readFileSync(out).equals(audio));
  await assert.rejects(obtainTrack({ title: 'x', file: src }, dir, {}), /nincs kulcs/);
});

test('napi videó: naponta 2026.12.08-tól, így titkosírásról nincs képes poszt (Facebook, Instagram), a szókereső + szólánc marad', async () => {
  const { dailyReelDue, socialPlan } = await import('../lib/reelData.js');
  assert.equal(dailyReelDue('2026-12-07'), false);
  for (const d of ['2026-12-08', '2026-12-09', '2026-12-10', '2027-01-02']) assert.equal(dailyReelDue(d), true, d);
  assert.equal(dailyReelDue('rossz'), false);
  // reeles nap (élesben minden nap): csak a szókereső + szólánc, délelőtt; Instagramon nincs kép
  assert.deepEqual(socialPlan({ date: '2026-12-10', combo: true, comboFirst: false, slot: 'am' }), { reelDay: true, fbOrder: ['combo'], withIg: false });
  assert.deepEqual(socialPlan({ date: '2026-12-09', combo: true, comboFirst: true, slot: 'pm' }), { reelDay: true, fbOrder: [], withIg: false });
  assert.deepEqual(socialPlan({ date: '2026-12-11', combo: false, comboFirst: true, slot: 'all' }), { reelDay: true, fbOrder: [], withIg: false });
  // a gyakoriság felülírható (a tesztekhez): 2 naponta a köztes napokon a megszokott rend
  process.env.DAILY_REEL_EVERY = '2';
  try {
    assert.equal(dailyReelDue('2026-12-09'), false);
    assert.equal(dailyReelDue('2026-12-10'), true);
    assert.deepEqual(socialPlan({ date: '2026-12-09', combo: true, comboFirst: false, slot: 'am' }), { reelDay: false, fbOrder: ['titkos'], withIg: true });
    assert.deepEqual(socialPlan({ date: '2026-12-09', combo: true, comboFirst: false, slot: 'pm' }), { reelDay: false, fbOrder: ['combo'], withIg: false });
    assert.deepEqual(socialPlan({ date: '2026-12-09', combo: true, comboFirst: true, slot: 'all' }), { reelDay: false, fbOrder: ['combo', 'titkos'], withIg: true });
  } finally {
    delete process.env.DAILY_REEL_EVERY;
  }
});
