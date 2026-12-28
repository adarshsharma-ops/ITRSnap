'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
require('../vault.js');
const {seal, open} = globalThis.TaxVault;

const password = 'synthetic test phrase अप्रैल';
const snapshot = {salary: 1200500, notes: ['₹ received', true, null], records: [{payer: 'Sample payer'}]};

test('UTF-8 round trip, multiple chunks, fresh salt and nonce', async () => {
  const sample = {...snapshot, notes: ['तारीख '.repeat(5000)]};
  const a = await seal(sample, password);
  const b = await seal(sample, password);
  assert.equal(a.includes('Sample payer'), false);
  for (const key of ['iv', 'salt', 'ciphertext']) {
    assert.notEqual(JSON.parse(a)[key], JSON.parse(b)[key]);
  }
  assert.deepEqual(await open(a, password), sample);
});

test('wrong password or changes to encrypted data prevent opening', async () => {
  const encrypted = await seal(snapshot, password);
  await assert.rejects(open(encrypted, 'another test password'), /unlock/);
  for (const key of ['iv', 'salt', 'ciphertext']) {
    const envelope = JSON.parse(encrypted);
    const binary = Buffer.from(envelope[key], 'base64');
    binary[binary.length - 1] ^= 1;
    envelope[key] = binary.toString('base64');
    await assert.rejects(open(JSON.stringify(envelope), password), /unlock/);
  }
});

test('invalid size, malformed data, changed metadata and unsupported format reject', async () => {
  const encrypted = JSON.parse(await seal(snapshot, password));
  for (const value of [null, 'null', '{', '[]', 'x'.repeat(9 * 1024 * 1024 + 1),
      JSON.stringify({...encrypted, format: 'other'}), JSON.stringify({...encrypted, iterations: 1}),
      JSON.stringify({...encrypted, salt: 'bad'}), JSON.stringify({...encrypted, ciphertext: '!!!!!'})]) {
    await assert.rejects(open(value, password), /supported ITRSnap/);
  }
  await assert.rejects(seal({notes: 'x'.repeat(6 * 1024 * 1024)}, password), /too large/);
});

test('short or blank passwords and non-JSON data reject', async () => {
  for (const short of ['short', '12345678901', ' '.repeat(15)]) {
    await assert.rejects(seal(snapshot, short), /12 characters/);
  }
  for (const value of [null, [], 'hello', {x: NaN}, {x: undefined},
      JSON.parse('{"nested":{"__proto__":1}}')]) {
    await assert.rejects(seal(value, password), /supported ITRSnap/);
  }
});
