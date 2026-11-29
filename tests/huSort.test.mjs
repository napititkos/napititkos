import test from 'node:test';
import assert from 'node:assert/strict';
import { huCompare } from '../lib/huSort.js';

test('magyar betűrend: ékezetek és kétjegyű betűk', () => {
  const s = (arr) => arr.slice().sort(huCompare);
  assert.deepEqual(s(['ős', 'ok', 'öt', 'óra', 'zab']), ['ok', 'óra', 'ős', 'öt', 'zab']);
  assert.deepEqual(s(['csap', 'cukor', 'dzsem', 'dzéta', 'dob']), ['cukor', 'csap', 'dob', 'dzéta', 'dzsem']);
  assert.deepEqual(s(['kéz', 'kez', 'kert']), ['kert', 'kez', 'kéz']);
  assert.deepEqual(s(['szél', 'sül', 'tél']), ['sül', 'szél', 'tél']);
  assert.deepEqual(s(['ütés', 'út', 'uborka']), ['uborka', 'út', 'ütés']);
});
