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
