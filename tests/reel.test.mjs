import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { addDays, mondayOf, reelCaptions, reelEntries, reelTokens, reelWeekFor } from '../lib/reelData.js';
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

test('heti videó: feliratok a dátumtartománnyal, megfejtés és em-dash nélkül', () => {
  const c = reelCaptions({ from: '2026-11-30', to: '2026-12-06', siteUrl: 'https://www.napititkos.hu' });
  assert.ok(c.fb.includes('2026.11.30.–2026.12.06.'));
  assert.ok(c.fbComment.endsWith('https://www.napititkos.hu/titkosiras'));
  assert.ok(/profilban/.test(c.ig) && !c.ig.includes('https://'));
  for (const s of Object.values(c)) assert.ok(!s.includes('—'));
});

// Hamis Graph szerver a feltöltésekhez.
async function fakeGraph() {
  const log = [];
  let polls = 0;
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
      if (u.pathname.startsWith('/up/')) return send({ success: true });
      if (u.pathname === '/178/media') return send({ id: 'ct9', uri: `${base}/up/ct9` });
      if (u.pathname === '/ct9') return send({ status_code: ++polls < 3 ? 'IN_PROGRESS' : 'FINISHED' });
      if (u.pathname === '/178/media_publish') return send({ id: 'm9' });
      if (u.pathname === '/v1/comments') return send({ id: 'c9' });
      send({ error: { message: 'ismeretlen' } }, 404);
    });
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  return { srv, log, base: `http://127.0.0.1:${srv.address().port}` };
}

test('Reels feltöltés: Facebook (start, bináris feltöltés OAuth fejléccel, finish) és Instagram (konténer, feltöltés, várakozás, közzététel)', async () => {
  const { srv, log, base } = await fakeGraph();
  const file = path.join(os.tmpdir(), `reel-teszt-${process.pid}.mp4`);
  fs.writeFileSync(file, Buffer.alloc(4096, 7));
  try {
    const meta = metaClient({ token: 'tok', graphBase: base, sleep: async () => {} });
    const vid = await meta.facebookReel({ pageId: '111', file, description: 'Leírás' });
    assert.equal(vid, 'v1');
    const up = log.find((l) => l.path === '/up/v1');
    assert.equal(up.headers.authorization, 'OAuth tok');
    assert.equal(up.headers.file_size, '4096');
    assert.equal(up.size, 4096);
    const fin = log.find((l) => l.form.upload_phase === 'finish');
    assert.equal(fin.form.video_state, 'PUBLISHED');
    assert.equal(fin.form.description, 'Leírás');
    assert.ok(log.every((l) => !String(l.path).includes('tok')));

    const mid = await meta.instagramReel({ igUserId: '178', file, caption: 'IG', pollMs: 0 });
    assert.equal(mid, 'm9');
    const ct = log.find((l) => l.path === '/178/media');
    assert.equal(ct.form.media_type, 'REELS');
    assert.equal(ct.form.upload_type, 'resumable');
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
  const a = audioArgs({ file: 'x.mp3', start: 33, fade: 3 }, 74);
  assert.deepEqual(a.input, ['-ss', '33', '-i', 'x.mp3']);
  assert.ok(a.filter[1].includes('atrim=0:74.00') && a.filter[1].includes('afade=t=out:st=71.00:d=3'));
  assert.ok(audioArgs({ file: null }, 10).input.join(' ').includes('anullsrc'));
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
    assert.equal(await tt.inboxUpload({ file, pollMs: 0 }), 'v_inbox_file~v2.123');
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
  } finally {
    srv.close();
    fs.rmSync(file, { force: true });
  }
});
