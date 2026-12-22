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

// ---------- added with swaps, vaults and shared wallets ----------
const USDC = 'a0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', WETH = 'c02aaa39b223fe8d0a0e5c4f27ead9083c756cc2';
const factsOf = (r) => Object.fromEntries(r.facts);
const bytes = (x) => w(x.length / 2) + x.padEnd(Math.ceil(x.length / 64) * 64, '0');
const list = (xs) => { let heads = '', bodies = ''; for (const x of xs) { heads += w(xs.length * 32 + bodies.length / 2); bodies += bytes(x); } return w(xs.length) + heads + bodies; };
const route = (codes, inputs) => { const c = bytes(codes); return `0x3593564c${w(96)}${w(96 + c.length / 2)}${w(1900000000)}${c}${list(inputs)}`; };

test('a known coin gives a real amount', () => {
  const r = explain(JSON.stringify({ to: `0x${USDC}`, data: `0x${approve(5000000n)}` }));
  assert.equal(factsOf(r)['How much'], '5 USDC');
  assert.equal(explain(`0xa9059cbb${ad(B)}${w(1500000n)}`, `0x${USDC}`).facts[1][1], '1.5 USDC');
});

test('swaps say what goes in, what comes out and who gets it', () => {
  const v2 = (min) => explain(`0x38ed1739${w(500000000)}${w(min)}${w(160)}${ad(B)}${w(1900000000)}${w(2)}${ad(USDC)}${ad(WETH)}`);
  const r = v2(10n ** 17n), f = factsOf(r);
  assert.equal(r.title, 'Swaps USDC for WETH'); assert.equal(r.level, 'care');
  assert.equal(f['You pay'], '500 USDC'); assert.equal(f['You receive at least'], '0.1 WETH'); assert.equal(f['Who receives it'], `0x${B}`);
  assert.match(v2(0).text, /almost nothing/);
  const v3 = factsOf(explain(`0x04e45aaf${ad(USDC)}${ad(WETH)}${w(500)}${ad(B)}${w(2000000)}${w(5)}${w(0)}`));
  assert.equal(v3['You pay'], '2 USDC'); assert.equal(v3['Who receives it'], `0x${B}`);
  assert.equal(factsOf(explain(`0x414bf389${ad(USDC)}${ad(WETH)}${w(500)}${ad(B)}${w(1900000000)}${w(3000000)}${w(5)}${w(0)}`))['You pay'], '3 USDC');
});

test('Universal Router: each step is read, and unknown steps are never skipped', () => {
  const path = `${USDC}0001f4${WETH}`, swapStep = `${w(2)}${w(1000000)}${w(7)}${w(160)}${w(1)}${bytes(path)}`;
  const ok = explain(route('000c', [swapStep, `${w(1)}${w(7)}`]));
  assert.equal(ok.level, 'care'); assert.equal(ok.steps[0].title, 'Swaps USDC for WETH'); assert.equal(ok.steps[1].title, 'Turns WETH back into ETH');
  const stolen = explain(route('0004', [swapStep, `${ad(WETH)}${ad(A)}${w(0)}`]));
  assert.match(stolen.steps[1].title, /someone else/); assert.equal(factsOf(stolen.steps[1])['Who receives it'], `0x${A}`);
  assert.equal(explain(route('8010', [swapStep, w(1)])).level, 'unknown', 'one step it can’t read');
  const permit = `${ad(USDC)}${w((1n << 160n) - 1n)}${w(1900000000)}${w(0)}${ad(A)}${w(1900000000)}${w(224)}${bytes('aa')}`;
  assert.equal(explain(route('0a00', [permit, swapStep])).level, 'danger', 'an unlimited permission inside a swap');
  assert.equal(explain(route('0000', [swapStep])).level, 'unknown', 'a step without its data');
});

test('vaults and lending pools', () => {
  assert.equal(factsOf(explain(`0x6e553f65${w(5)}${ad(B)}`))['Who gets the share'], `0x${B}`);
  assert.equal(factsOf(explain(`0xb460af94${w(5)}${ad(A)}${ad(B)}`))['Who receives it'], `0x${A}`);
  assert.equal(factsOf(explain(`0x617ba037${ad(USDC)}${w(1000000)}${ad(B)}${w(0)}`))['How much'], '1 USDC');
  assert.equal(factsOf(explain(`0x69328dec${ad(USDC)}${w(MAX)}${ad(B)}`))['How much'], 'All of it');
  assert.equal(factsOf(explain(`0xa415bcad${ad(USDC)}${w(1000000)}${w(2)}${w(0)}${ad(B)}`))['Who owes it'], `0x${B}`);
  assert.equal(explain(`0xc04a8a10${ad(A)}${w(5)}`).level, 'danger');
});

test('shared wallets: the inside is read, and borrowed code is high risk', () => {
  const safeTx = (operation, data, value = 0) => explain(JSON.stringify({ primaryType: 'SafeTx', domain: {}, message: { to: `0x${A}`, value: String(value), data, operation } }));
  assert.equal(safeTx(1, `0xa9059cbb${ad(B)}${w(0)}`).level, 'danger');
  assert.equal(safeTx(0, `0x${approve(MAX)}`).level, 'danger');
  assert.equal(safeTx(0, `0xa9059cbb${ad(B)}${w(1)}`).level, 'care');
  assert.equal(safeTx(0, '0xdeadbeef').level, 'unknown'); assert.equal(safeTx(3, '0x').level, 'unknown');
  assert.equal(safeTx(0, `0xa9059cbb${ad(B)}${w(1)}`, 5).steps.length, 2, 'ETH sent as well');
  const inner = approve(MAX);
  assert.equal(explain(`0x6a761202${ad(A)}${w(0)}${w(320)}${w(0)}${w(0)}${w(0)}${w(0)}${w(0)}${w(0)}${w(480)}${bytes(inner)}${bytes('')}`).level, 'danger');
  assert.equal(explain(`0x610b5925${ad(A)}`).level, 'danger'); assert.equal(explain(`0x0d582f13${ad(A)}${w(1)}`).level, 'danger');
});

test('friendly names are not trusted', () => { for (const x of ['1249c58b', '4e71d92d', `a0712d68${w(1)}`]) assert.equal(explain(`0x${x}`).level, 'unknown'); });

test('a lookalike of a well-known address is called out', () => {
  const real = '7a250d5630b4cf539739df2c5dacb4c659f2488d', fake = `7a25${'0'.repeat(32)}488d`;
  assert.match(explain(`0x095ea7b3${ad(real)}${w(5)}`).text, /Uniswap v2 router/);
  assert.equal(explain(`0x095ea7b3${ad(real)}${w(MAX)}`).level, 'danger', 'a known name never lowers the risk');
  const r = explain(`0x095ea7b3${ad(fake)}${w(5)}`); assert.equal(r.level, 'danger'); assert.match(r.title, /pretending/);
});

test('cutting any request short never reads as fine', () => {
  for (const [name, data] of EXAMPLES) { if (name === 'Something unknown' || !data.startsWith('0x')) continue;
    for (let n = 12; n < data.length; n += 2) assert.equal(explain(data.slice(0, n)).level, 'unknown', `${name} at ${n}`); }
});

test('nothing in the whole file says “safe” about a request', () => { for (const [, data] of EXAMPLES) assert.doesNotMatch(JSON.stringify(explain(data)), /\bsafe\b/i); });
