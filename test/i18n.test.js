import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { UI, TERMS, say, term, sizeWords, plainDigits } from '../public/i18n.js';
import { CATALOGUE, UNITS, ROOMS } from '../public/catalogue.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
const SCRIPTS = [/\p{Script=Devanagari}/u, /\p{Script=Oriya}/u];
const OTHERS = [/\p{Script=Oriya}/u, /\p{Script=Devanagari}(?<!।)/u];

test('every line is translated, in the right script, with the same {blanks}', () => {
  for (const [key, pair] of [...Object.entries(UI), ...Object.entries(TERMS)]) {
    assert.equal(pair.length, 2, key);
    pair.forEach((text, i) => {
      assert.match(text, SCRIPTS[i], key);
      assert.doesNotMatch(text, OTHERS[i], key);
      assert.equal(holes(text), holes(key), key);
    });
  }
});

test('every sentence the screens and server use has a translation', () => {
  const used = [...read('public/app.js').matchAll(/\btr\('((?:[^'\\]|\\.)+)'/g)].map((m) => m[1]);
  const server = [...read('server.js').matchAll(/UserError\(\d+, '([^']+)'/g)].map((m) => m[1]);
  assert.ok(used.length > 80 && server.length > 8);
  for (const text of [...used, ...server]) {
    if (['Not found.', 'Not allowed.'].includes(text)) continue;
    assert.ok(Object.hasOwn(UI, text), text);
  }
  const all = read('public/app.js') + read('server.js');
  for (const key of Object.keys(UI)) assert.ok(all.includes(`'${key}'`), `unused: ${key}`);
});

test('every product, unit, colour and room has a translation', () => {
  const words = [...UNITS, ...ROOMS, ...CATALOGUE.flatMap((c) => [c.type, ...c.products.flatMap((p) => [p.name, p.unit, ...p.colours])])];
  for (const w of words) assert.ok(Object.hasOwn(TERMS, w), w);
});

test('own words stay as typed, blanks are filled, digits are understood', () => {
  assert.equal(term('hi', 'Solar panel'), 'Solar panel');
  assert.equal(term('en', 'Wires'), 'Wires');
  assert.equal(term('or', 'constructor'), 'constructor');
  assert.equal(say('hi', '{n} products', { n: 4 }), '4 सामान');
  assert.equal(sizeWords('hi', '3 module'), '3 मॉड्यूल');
  assert.equal(sizeWords('or', '2.5 sq mm'), '2.5 sq mm');
  assert.equal(plainDigits('१२.५ ୩୪'), '12.5 34');
});
