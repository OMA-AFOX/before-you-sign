// Turns transaction data or a signature request into plain English.
// Rule for this file: never call anything safe. If it can't be read in full, say so.
//
// level: 'danger'  someone gets lasting control over your things
//        'care'    something leaves, or a limited permission is given
//        'note'    takes a permission away, or only moves things between your own hands
//        'unknown' can't be read, so treat it as risky

const UNLIMITED = 1n << 128n;
export const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;

class Unreadable extends Error {}

/** Reads 32-byte words, refusing anything that isn't what it should be */
function reader(hex) {
  const word = (i) => { const w = hex.slice(i * 64, i * 64 + 64); if (w.length !== 64) throw new Unreadable('The data stops short.'); return w; };
  return {
    uint: (i) => BigInt(`0x${word(i)}`),
    address: (i) => { const w = word(i); if (!/^0{24}/.test(w)) throw new Unreadable('One of the addresses isn’t valid.'); return `0x${w.slice(24)}`; },
    bool: (i) => { const n = BigInt(`0x${word(i)}`); if (n > 1n) throw new Unreadable('One of the values isn’t valid.'); return n === 1n; },
    bytesList(i) {
      const base = Number(this.uint(i)) * 2, at = (offset) => { const w = hex.slice(offset, offset + 64); if (w.length !== 64) throw new Unreadable('The data stops short.'); return Number(BigInt(`0x${w}`)); };
      const count = at(base); if (count > 50) throw new Unreadable('There are too many steps to read.');
      return Array.from({ length: count }, (_, n) => {
        const start = base + 64 + at(base + 64 + n * 64) * 2, size = at(start) * 2, data = hex.slice(start + 64, start + 64 + size);
        if (data.length !== size) throw new Unreadable('The data stops short.');
        return data;
      });
    },
  };
}

function group(n) { return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function scaled(n, places) {
  const s = n.toString().padStart(places + 1, '0'), whole = s.slice(0, -places), part = s.slice(-places).replace(/0+$/, '').slice(0, 6);
  return group(whole) + (part ? `.${part}` : '');
}
export function amount(n) {
  if (n >= UNLIMITED) return 'No limit';
  if (n < 1000000n) return group(n);
  return `${group(n)} raw units. That’s ${scaled(n, 6)} for a coin like USDC, or ${scaled(n, 18)} for most others`;
}

const allow = (spender, n, how) => n === 0n
  ? { level: 'note', title: 'Takes away a permission', text: `Stops ${short(spender)} from spending this token for you.`, facts: [['Who loses access', spender]] }
  : { level: n >= UNLIMITED ? 'danger' : 'care',
      title: n >= UNLIMITED ? 'Lets someone take all of this token' : 'Lets someone take some of this token',
      text: n >= UNLIMITED ? `${how} ${short(spender)} could take every one of these tokens you hold, now or later, without asking again.` : `${how} ${short(spender)} could take up to the amount below without asking again. If it’s an NFT, this is permission to take that one NFT.`,
      facts: [['Who gets access', spender], ['How much', amount(n)]] };

const send = (to, n) => ({ level: 'care', title: 'Sends tokens away', text: `Moves tokens from you to ${short(to)}. It can’t be undone.`, facts: [['Who receives them', to], ['How much', amount(n)]] });
const move = (from, to, n, what = 'How much, or which NFT') => ({ level: 'care', title: 'Moves tokens or an NFT', text: `Moves something from ${short(from)} to ${short(to)}. If the first address is yours, you’re giving it away.`, facts: [['From', from], ['To', to], ...(n == null ? [] : [[what, amount(n)]])] });
const control = (who, text) => ({ level: 'danger', title: 'Hands over control of a contract', text, facts: [['Who or what takes over', who]] });

// Codes checked against the function names with keccak-256
const CALLS = {
  a9059cbb: ['transfer', (r) => send(r.address(0), r.uint(1))],
  '23b872dd': ['transferFrom', (r) => move(r.address(0), r.address(1), r.uint(2))],
  '42842e0e': ['safeTransferFrom', (r) => move(r.address(0), r.address(1), r.uint(2), 'Which NFT')],
  b88d4fde: ['safeTransferFrom', (r) => move(r.address(0), r.address(1), r.uint(2), 'Which NFT')],
  f242432a: ['safeTransferFrom', (r) => { const m = move(r.address(0), r.address(1), r.uint(2), 'Which item'); m.facts.push(['How many', amount(r.uint(3))]); return m; }],
  '2eb2c2d6': ['safeBatchTransferFrom', (r) => { const m = move(r.address(0), r.address(1)); m.title = 'Moves several items at once'; return m; }],
  '095ea7b3': ['approve', (r) => allow(r.address(0), r.uint(1), 'You’d be giving a permission, not sending anything yet.')],
  '39509351': ['increaseAllowance', (r) => allow(r.address(0), r.uint(1), 'This adds to a permission.')],
  a457c2d7: ['decreaseAllowance', (r) => ({ level: 'note', title: 'Shrinks a permission', text: `Lowers how much ${short(r.address(0))} can take.`, facts: [['Who it affects', r.address(0)], ['Lowered by', amount(r.uint(1))]] })],
  '87517c45': ['approve (Permit2)', (r) => { const n = r.uint(2), a = allow(r.address(1), n >= (1n << 150n) ? UNLIMITED : n, 'You’d be giving a permission, not sending anything yet.'); a.facts.unshift(['Token', r.address(0)]); return a; }],
  a22cb465: ['setApprovalForAll', (r) => { const who = r.address(0); return r.bool(1)
    ? { level: 'danger', title: 'Lets someone take the whole collection', text: `${short(who)} could take every NFT you own in this collection, now or later, without asking again. Marketplaces ask for this, and so do scams.`, facts: [['Who gets access', who]] }
    : { level: 'note', title: 'Takes away a permission', text: `Stops ${short(who)} from moving your NFTs in this collection.`, facts: [['Who loses access', who]] }; }],
  d505accf: ['permit', (r) => allow(r.address(1), r.uint(2), 'This uses a signature to give a permission.')],
  d0e30db0: ['deposit', () => ({ level: 'care', title: 'Deposits the ETH you attach', text: 'On the official WETH contract this swaps your ETH for the same amount of WETH. On any other contract it could simply keep it.', facts: [] })],
  '2e1a7d4d': ['withdraw', (r) => ({ level: 'care', title: 'Withdraws from a contract', text: 'On the official WETH contract this turns WETH back into ETH. Other contracts can use the same name for something else.', facts: [['How much', amount(r.uint(0))]] })],
  f2fde38b: ['transferOwnership', (r) => control(r.address(0), `If you own this contract, ${short(r.address(0))} becomes its owner instead of you.`)],
  '3659cfe6': ['upgradeTo', (r) => control(r.address(0), 'If you run this contract, its code gets replaced. Everything it holds is then in the hands of the new code.')],
  '4f1ef286': ['upgradeToAndCall', (r) => control(r.address(0), 'If you run this contract, its code gets replaced. Everything it holds is then in the hands of the new code.')],
  ac9650d8: ['multicall', (r, depth) => bundle(r.bytesList(0), depth)],
  '5ae401dc': ['multicall', (r, depth) => bundle(r.bytesList(1), depth)],
};

const RANK = ['note', 'care', 'unknown', 'danger'];
function bundle(list, depth) {
  if (!list.length) return unknown('It’s an empty bundle.');
  const steps = list.map((hex) => call(hex, depth + 1)), worst = steps.reduce((a, b) => (RANK.indexOf(b.level) > RANK.indexOf(a.level) ? b : a));
  return { level: worst.level, title: `Does ${steps.length} ${steps.length === 1 ? 'thing' : 'things'} at once`, text: `The one to worry about most: ${worst.title.toLowerCase()}.`, facts: [], steps };
}

const unknown = (why) => ({ level: 'unknown', title: 'I can’t tell what this does', text: `${why} That doesn’t make it a scam, but don’t sign it unless you trust where it came from.`, facts: [] });

function call(hex, depth = 0) {
  if (depth > 3) return unknown('It has bundles inside bundles.');
  const code = hex.slice(0, 8), known = CALLS[code];
  if (!known) return { ...unknown('It uses a function I don’t know.'), facts: [['Function code', `0x${code}`]] };
  try { return { name: known[0], ...known[1](reader(hex.slice(8)), depth) }; }
  catch (e) { if (e instanceof Unreadable || e instanceof RangeError) return unknown(`${e instanceof Unreadable ? e.message : 'The data doesn’t add up.'}`); throw e; }
}

// ---------- signature requests (EIP-712) ----------
const isAddress = (a) => typeof a === 'string' && /^0x[0-9a-f]{40}$/i.test(a);
const big = (v) => { try { return BigInt(v); } catch { throw new Unreadable('One of the amounts isn’t valid.'); } };
const need = (a) => { if (!isAddress(a)) throw new Unreadable('One of the addresses isn’t valid.'); return a.toLowerCase(); };
const until = (v) => { const n = big(v); return n > 32503680000n ? 'Never' : new Date(Number(n) * 1000).toUTCString().replace(':00 GMT', ' GMT'); };
const SIGNED = 'Signing is free and sends nothing by itself, but it hands over a permission that can be used later.';

function typed(d) {
  const m = d.message, type = d.primaryType, where = isAddress(d.domain?.verifyingContract) ? [['Contract', d.domain.verifyingContract]] : [];
  if (!m || typeof m !== 'object') return unknown('The message is missing.');
  let out;
  if (type === 'Permit' && 'value' in m) { out = allow(need(m.spender), big(m.value), SIGNED); out.facts.push(['Signature expires', until(m.deadline)]); }
  else if (type === 'Permit' && 'allowed' in m) out = allow(need(m.spender), m.allowed === true || m.allowed === 'true' ? UNLIMITED : 0n, SIGNED);
  else if (type === 'PermitSingle' || type === 'PermitBatch') {
    const list = [].concat(m.details), max = list.map((x) => big(x.amount)).reduce((a, b) => (b > a ? b : a), 0n);
    out = allow(need(m.spender), max >= 1n << 150n ? UNLIMITED : max, SIGNED);
    list.forEach((x) => out.facts.push(['Token', need(x.token)], ['Permission lasts until', until(x.expiration)]));
  } else if (type === 'PermitTransferFrom' || type === 'PermitBatchTransferFrom') {
    const list = [].concat(m.permitted);
    out = { level: 'care', title: 'Lets someone take tokens once', text: `${SIGNED} ${short(need(m.spender))} could take the tokens below, one time.`, facts: [['Who gets access', need(m.spender)], ...list.flatMap((x) => [['Token', need(x.token)], ['How much', amount(big(x.amount))]]), ['Expires', until(m.deadline)]] };
  } else if (type === 'OrderComponents' && Array.isArray(m.offer) && Array.isArray(m.consideration)) {
    const mine = m.consideration.filter((c) => String(c.recipient).toLowerCase() === String(m.offerer).toLowerCase());
    out = { level: mine.length ? 'care' : 'danger', title: mine.length ? 'Lists your items for sale' : 'Gives your items away for nothing',
      text: mine.length ? 'Anyone who meets the price can take the items below. Check that what you get back is what you expect.' : 'It’s written like a marketplace listing, but nothing in it is paid to you. This is a common scam.',
      facts: [...m.offer.map((o) => ['You give', `${amount(big(o.startAmount))} from ${o.token}`]), ...mine.map((c) => ['You get', `${amount(big(c.startAmount))} of ${/^0x0{40}$/.test(c.token) ? 'the network’s own coin, such as ETH' : c.token}`])] };
  } else out = { ...unknown(`It’s a “${String(type).slice(0, 40)}” request, which I don’t know.`) };
  out.facts.push(...where);
  return { name: `${String(type).slice(0, 40)} signature`, ...out };
}

export function explain(input) {
  const text = input.trim();
  if (!text) return null;
  if (text.startsWith('{')) {
    let d; try { d = JSON.parse(text); } catch { return unknown('It looks like a signature request, but part of it is missing.'); }
    if (d.primaryType) { try { return typed(d); } catch (e) { return unknown(e instanceof Unreadable ? e.message : 'The request isn’t put together properly.'); } }
    const data = d.data ?? d.input; if (typeof data === 'string') return explain(data);
    return unknown('I couldn’t find any transaction data in it.');
  }
  const hex = text.replace(/\s+/g, '').replace(/^0x/i, '').toLowerCase();
  if (hex === '') return { level: 'care', title: 'A plain payment', text: 'There are no instructions, so this only sends the network’s own coin, such as ETH. Check the amount and the address in your wallet.', facts: [] };
  if (!/^[0-9a-f]+$/.test(hex)) return unknown('This isn’t transaction data. It should start with 0x, followed by numbers and the letters a to f.');
  if (hex.length === 40) return unknown('That’s an address, not a transaction. Look for “data” or “hex” in your wallet.');
  if (hex.length === 64) return unknown('That looks like a transaction ID. I need the data from before you sign, which wallets show under “data” or “hex”.');
  if (hex.length < 8 || hex.length % 2) return unknown('Part of the data is missing.');
  return call(hex);
}
