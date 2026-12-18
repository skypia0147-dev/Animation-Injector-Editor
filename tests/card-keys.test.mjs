import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {keepCardKeys} from '../src/graph/cardKeys.ts';

const passes = key => {
  let stopped = false;
  keepCardKeys({key, nativeEvent: {isComposing: false}, stopPropagation: () => (stopped = true)});
  return !stopped;
};

test('a card keeps the keys that would delete or leave it; the app shortcuts go on', () => {
  for (const key of ['Delete', 'Backspace', 'Escape']) assert.ok(!passes(key), key);
  for (const key of ['s', 'o', 'e', 'F7', 'z']) assert.ok(passes(key), key);
});

test('no card body stops every key', () => {
  for (const file of fs.readdirSync('src/graph').filter(f => f.endsWith('.tsx')))
    assert.ok(!fs.readFileSync('src/graph/' + file, 'utf8').includes('onKeyDown={e => e.stopPropagation()}'), file);
});
