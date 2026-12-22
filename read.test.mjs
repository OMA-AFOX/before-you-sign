// Run with: node --test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXAMPLES } from './examples.js';
import { explain } from './read.js';

const A = '1111111111111111111111111111111111111111', B = '2222222222222222222222222222222222222222';
const w = (v) => BigInt(v).toString(16).padStart(64, '0'), ad = (a) => a.padStart(64, '0');
const MAX = (1n << 256n) - 1n;
const approve = (n) => `095ea7b3${ad(A)}${w(n)}`;

test('approvals: unlimited, limited and removed', () => {
  assert.equal(explain(`0x${approve(MAX)}`).level, 'danger');
  assert.equal(explain(`0x${approve(5000000n)}`).level, 'care');
  assert.equal(explain(`0x${approve(0)}`).level, 'note');
  assert.ok(explain(`0x${approve(5000000n)}`).facts.some(([, v]) => v.includes('5 for a coin like USDC')));
});

test('NFT collection access', () => {
  assert.equal(explain(`0xa22cb465${ad(A)}${w(1)}`).level, 'danger');
  assert.equal(explain(`0xa22cb465${ad(A)}${w(0)}`).level, 'note');
  assert.equal(explain(`0xa22cb465${ad(A)}${w(7)}`).level, 'unknown', 'a yes/no value of 7 is not valid');
});

test('sending tokens names the right person', () => {
  const r = explain(`0xa9059cbb${ad(B)}${w(10n ** 18n)}`);
  assert.equal(r.level, 'care');
  assert.equal(r.facts[0][1], `0x${B}`);
});

test('a bundle takes the level of its worst step', () => {
  const pack = (list) => {
    let heads = '', bodies = '';
    for (const x of list) { heads += w(list.length * 32 + bodies.length / 2); bodies += w(x.length / 2) + x.padEnd(Math.ceil(x.length / 64) * 64, '0'); }
    return `0xac9650d8${w(32)}${w(list.length)}${heads}${bodies}`;
  };
  const r = explain(pack([`a9059cbb${ad(B)}${w(1)}`, approve(MAX)]));
  assert.equal(r.level, 'danger'); assert.equal(r.steps.length, 2);
  assert.equal(explain(pack([approve(0), 'deadbeef'])).level, 'unknown');
});

test('signature requests', () => {
  const permit = (message, primaryType = 'Permit') => explain(JSON.stringify({ primaryType, domain: {}, message }));
  assert.equal(permit({ owner: `0x${B}`, spender: `0x${A}`, value: MAX.toString(), nonce: 0, deadline: 1900000000 }).level, 'danger');
  assert.equal(permit({ holder: `0x${B}`, spender: `0x${A}`, allowed: true, nonce: 0, expiry: 0 }).level, 'danger');
  const order = (recipient) => permit({ offerer: `0x${B}`, offer: [{ token: `0x${A}`, startAmount: '1' }], consideration: [{ token: `0x${'0'.repeat(40)}`, startAmount: '1', recipient }] }, 'OrderComponents');
  assert.equal(order(`0x${B}`).level, 'care');
  assert.equal(order(`0x${A}`).level, 'danger', 'nothing is paid to the seller');
  assert.equal(permit({ a: 1 }, 'Mystery').level, 'unknown');
  assert.equal(permit({ spender: 'nope', value: '1' }).level, 'unknown');
});

test('anything broken or strange is unknown, never fine', () => {
  for (const x of ['0xdeadbeef', '0x095ea7b3', `0x${approve(MAX).slice(0, 90)}`, `0x095ea7b3${'f'.repeat(128)}`, 'hello', `0x${A}`, `0x${w(5)}`, '{', '{"a":1}', '0x123', `0xac9650d8${w(MAX)}`, `0xac9650d8${w(32)}${w(3)}`])
    assert.equal(explain(x).level, 'unknown', x);
  assert.equal(explain('  '), null);
});

test('every example is read', () => { for (const [name, data] of EXAMPLES) assert.notEqual(explain(data).level, name === 'Something unknown' ? null : 'unknown', name); });
