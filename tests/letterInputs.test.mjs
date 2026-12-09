import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('betűmezők: nincs automatikus kiegészítés (autocomplete="off", nincs name, így a böngésző nem ajánl fel korábbi betűket)', () => {
  for (const f of ['components/LetterBoxes.js', 'components/MiniPlayer.js', 'components/UserMiniEditor.js']) {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    const inputs = src.match(/<input[\s\S]*?\/>/g) || [];
    assert.ok(inputs.length > 0, f);
    for (const inp of inputs) {
      assert.ok(/autoComplete="off"/.test(inp), `${f}: autoComplete="off" hiányzik`);
      assert.ok(!/\sname=/.test(inp), `${f}: a betűmezőnek ne legyen name attribútuma`);
    }
  }
});

test('ablakból oldalváltás: a Játszom gomb előbb jelzi az oldalváltást (napi-navigate), a BackCloser ilyenkor nem lép vissza', () => {
  const fm = fs.readFileSync(path.join(root, 'components/FramedModal.js'), 'utf8');
  const play = fm.slice(fm.indexOf('function play()'), fm.indexOf('return (', fm.indexOf('function play()')));
  assert.ok(play.indexOf("new Event('napi-navigate')") > -1 && play.indexOf("new Event('napi-navigate')") < play.indexOf('onClose()'), 'az esemény a bezárás előtt megy');
  const bc = fs.readFileSync(path.join(root, 'components/BackCloser.js'), 'utf8');
  assert.ok(/addEventListener\('napi-navigate'/.test(bc) && /Date\.now\(\) - navAt < \d+\) return/.test(bc) && /closest\?\.\('a\[href\]'\)/.test(bc));
});
