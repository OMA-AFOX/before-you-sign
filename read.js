// Turns transaction data or a signature request into plain English.
// Rule for this file: never call anything safe. If it can't be read in full, say so.
//
// level: 'danger'  someone gets lasting control over your things
//        'care'    something leaves, or a limited permission is given
//        'note'    takes a permission away, or only moves things between your own hands
//        'unknown' can't be read, so treat it as risky

//
// flow: what the picture shows. { kind: send | allow | revoke | swap | control | hold | unknown, to: address }
import { coinOf, lookalike, nameOf, short } from './names.js';

const UNLIMITED = 1n << 128n;
const call_ = (a) => nameOf(a) ?? short(a); // how an address is written in a sentence
const ME = `0x${'0'.repeat(39)}1`, ROUTER = `0x${'0'.repeat(39)}2`; // stand-ins Uniswap's routers use

class Unreadable extends Error {}

/** Reads 32-byte words, refusing anything that isn't what it should be */
function reader(hex, token = null, seen = []) {
  const mark = (i, kind) => { seen[i] ??= kind; };
  const word = (i) => { const w = hex.slice(i * 64, i * 64 + 64); if (w.length !== 64) throw new Unreadable('The data stops short.'); return w; };
  return {
    token, hex,
    uint: (i) => { mark(i, 'number'); return BigInt(`0x${word(i)}`); },
    address: (i) => { mark(i, 'address'); const w = word(i); if (!/^0{24}/.test(w)) throw new Unreadable('One of the addresses isn’t valid.'); return `0x${w.slice(24)}`; },
    bool: (i) => { mark(i, 'yes or no'); const n = BigInt(`0x${word(i)}`); if (n > 1n) throw new Unreadable('One of the values isn’t valid.'); return n === 1n; },
    bytes(i) {
      const at = Number(BigInt(`0x${word(i)}`)) * 2, head = hex.slice(at, at + 64); if (head.length !== 64) throw new Unreadable('The data stops short.');
      const size = Number(BigInt(`0x${head}`)) * 2, data = hex.slice(at + 64, at + 64 + size);
      if (data.length !== size) throw new Unreadable('The data stops short.');
      return data;
    },
    addresses(i) {
      const at = Number(BigInt(`0x${word(i)}`)) / 32, count = Number(BigInt(`0x${word(at)}`));
      if (count < 2 || count > 10) throw new Unreadable('The list of tokens isn’t valid.');
      return Array.from({ length: count }, (_, n) => this.address(at + 1 + n));
    },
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
export function amount(n, token) {
  const coin = coinOf(token);
  if (n >= UNLIMITED) return 'No limit';
  if (coin) return `${scaled(n, coin[1])} ${coin[0]}`;
  if (n < 1000000n) return group(n);
  return `${group(n)} raw units. That’s ${scaled(n, 6)} for a coin like USDC, or ${scaled(n, 18)} for most others`;
}

const allow = (spender, n, how, token) => {
  const all = n >= UNLIMITED, coin = coinOf(token)?.[0], what = coin ? `your ${coin}` : 'this token';
  if (n === 0n) return { level: 'note', title: 'Takes away a permission', text: `Stops ${call_(spender)} from spending ${what} for you.`, facts: [['Who loses access', spender]], flow: { kind: 'revoke', to: spender } };
  return {
    level: all ? 'danger' : 'care',
    title: `Lets someone take ${all ? 'all' : 'some'} of ${what}`,
    text: `${how} ${call_(spender)} ${all ? `could take all of ${what}, now or later, without asking again.` : `could take up to the amount below without asking again.${coin ? '' : ' If it’s an NFT, this is permission to take that one NFT.'}`}`,
    facts: [['Who gets access', spender], ['How much', amount(n, token)]], flow: { kind: 'allow', to: spender, all, coin },
  };
};
const APPROVE = 'You’d be giving a permission, not sending anything yet.';
const send = (to, n, token) => ({ level: 'care', title: `Sends ${coinOf(token)?.[0] ?? 'tokens'} away`, text: `Moves ${coinOf(token)?.[0] ?? 'tokens'} from you to ${call_(to)}. It can’t be undone.`, facts: [['Who receives it', to], ['How much', amount(n, token)]], flow: { kind: 'send', to, coin: coinOf(token)?.[0] } });
const move = (from, to, n, what = 'How much, or which NFT', token) => ({ level: 'care', title: 'Moves tokens or an NFT', text: `Moves something from ${call_(from)} to ${call_(to)}. If the first address is yours, you’re giving it away.`, facts: [['From', from], ['To', to], ...(n == null ? [] : [[what, what === 'Which NFT' || what === 'Which item' ? `#${n}` : amount(n, token)]])], flow: { kind: 'send', to } });
const control = (who, text, title = 'Hands over control of a contract') => ({ level: 'danger', title, text, facts: [['Who or what takes over', who]], flow: { kind: 'control', to: who } });
const collection = (who, yes) => (yes
  ? { level: 'danger', title: 'Lets someone take the whole collection', text: `${call_(who)} could take everything you own in this collection, now or later, without asking again. Marketplaces ask for this, and so do scams.`, facts: [['Who gets access', who]], flow: { kind: 'allow', to: who, all: true } }
  : { level: 'note', title: 'Takes away a permission', text: `Stops ${call_(who)} from moving what you own in this collection.`, facts: [['Who loses access', who]], flow: { kind: 'revoke', to: who } });

function swap({ give, get, paid, least, to, max }) {
  const stays = to === ROUTER, mine = to === ME, names = [give, get].map((a) => coinOf(a)?.[0]);
  return {
    level: 'care', title: names[0] && names[1] ? `Swaps ${names[0]} for ${names[1]}` : 'Swaps one token for another',
    text: `${least === 0n ? 'It doesn’t set a minimum, so you could get almost nothing back. ' : ''}${mine ? 'What you buy comes back to you.' : stays ? 'What you buy is held by the router for the next step.' : `What you buy goes to ${call_(to)}. Check that’s your own address, because it doesn’t have to be.`}`,
    facts: [['You give', give], [max ? 'You pay at most' : 'You pay', amount(paid, give)], ['You get', get], [max ? 'You receive' : 'You receive at least', least === 0n ? 'No minimum' : amount(least, get)], ...(mine || stays ? [] : [['Who receives it', to]])],
    flow: { kind: 'swap', to: mine || stays ? null : to, coin: names[0], back: names[1] },
  };
}
const claim = (what) => ({ level: 'unknown', title: `Says it ${what}`, text: 'That’s only the name of the function. Nothing in the data shows what really happens, and scams use friendly names like this. Check whether your wallet says ETH leaves with it.', facts: [], flow: { kind: 'unknown' } });
const vault = (title, text, facts, to) => ({ level: 'care', title, text, facts, flow: { kind: to ? 'send' : 'hold', to } });
const forWho = (to, does) => `${does} ${call_(to)}. Check that’s your own address.`;

/** What a shared wallet (a Safe) is being asked to do */
function safe(to, value, data, operation, depth) {
  if (operation === 1n) return { ...control(to, `The shared wallet would run code from ${call_(to)} as if it were its own. That code could change the wallet’s owners or empty it. Real apps rarely need this, and it’s how some of the largest thefts were done.`, 'Gives another contract full control of the wallet') };
  if (operation !== 0n) return unknown('One of the values isn’t valid.');
  const steps = [];
  if (value > 0n) steps.push({ ...send(to, value, `0x${'0'.repeat(40)}`), text: `Moves ETH from the shared wallet to ${call_(to)}. It can’t be undone.` });
  if (data) steps.push(call(data, depth + 1, to));
  if (!steps.length) return { level: 'care', title: 'A shared wallet transaction that does nothing', text: 'It sends nothing and has no instructions. People use this to cancel a waiting transaction.', facts: [['Sent to', to]], flow: { kind: 'hold' } };
  return { ...gather(steps), title: steps.length > 1 ? 'A shared wallet does two things' : `Shared wallet: ${steps[0].title[0].toLowerCase()}${steps[0].title.slice(1)}` };
}

// The first four bytes of keccak-256 of each function's name
const CALLS = {
  a9059cbb: ['transfer', (r) => send(r.address(0), r.uint(1), r.token)],
  '23b872dd': ['transferFrom', (r) => move(r.address(0), r.address(1), r.uint(2), undefined, r.token)],
  '42842e0e': ['safeTransferFrom', (r) => move(r.address(0), r.address(1), r.uint(2), 'Which NFT')],
  b88d4fde: ['safeTransferFrom', (r) => move(r.address(0), r.address(1), r.uint(2), 'Which NFT')],
  f242432a: ['safeTransferFrom', (r) => { const m = move(r.address(0), r.address(1), r.uint(2), 'Which item'); m.facts.push(['How many', amount(r.uint(3))]); return m; }],
  '2eb2c2d6': ['safeBatchTransferFrom', (r) => { const m = move(r.address(0), r.address(1)); m.title = 'Moves several items at once'; return m; }],
  '095ea7b3': ['approve', (r) => allow(r.address(0), r.uint(1), APPROVE, r.token)],
  '39509351': ['increaseAllowance', (r) => allow(r.address(0), r.uint(1), 'This adds to a permission.', r.token)],
  a457c2d7: ['decreaseAllowance', (r) => ({ level: 'note', title: 'Shrinks a permission', text: `Lowers how much ${call_(r.address(0))} can take.`, facts: [['Who it affects', r.address(0)], ['Lowered by', amount(r.uint(1), r.token)]], flow: { kind: 'revoke', to: r.address(0) } })],
  '87517c45': ['approve (Permit2)', (r) => { const token = r.address(0), n = r.uint(2), a = allow(r.address(1), n >= (1n << 160n) - 1n ? UNLIMITED : n, APPROVE, token); a.facts.push(['Token', token], ['Permission lasts until', until(r.uint(3))]); return a; }],
  a22cb465: ['setApprovalForAll', (r) => collection(r.address(0), r.bool(1))],
  '558a7297': ['setOperator', (r) => collection(r.address(0), r.bool(1))],
  d505accf: ['permit', (r) => allow(r.address(1), r.uint(2), 'This uses a signature to give a permission.', r.token)],
  '8fcbaf0c': ['permit', (r) => allow(r.address(1), r.bool(4) ? UNLIMITED : 0n, 'This uses a signature to give a permission.', r.token)],
  c04a8a10: ['approveDelegation', (r) => { const who = r.address(0), n = r.uint(1); return n === 0n
    ? { level: 'note', title: 'Takes away a permission to borrow', text: `Stops ${call_(who)} from borrowing in your name.`, facts: [['Who loses access', who]], flow: { kind: 'revoke', to: who } }
    : { level: 'danger', title: 'Lets someone borrow in your name', text: `${call_(who)} could borrow against what you’ve deposited and keep the money. You’d owe it.`, facts: [['Who gets access', who], ['How much', amount(n)]], flow: { kind: 'allow', to: who, all: true } }; }],

  d0e30db0: ['deposit', (r) => vault('Deposits the ETH you attach', `${coinOf(r.token)?.[0] === 'WETH' ? 'This swaps your ETH for the same amount of WETH.' : 'On the official WETH contract this swaps your ETH for the same amount of WETH. On any other contract it could simply keep it.'}`, [])],
  '2e1a7d4d': ['withdraw', (r) => vault('Withdraws from a contract', 'On the official WETH contract this turns WETH back into ETH. Other contracts can use the same name for something else.', [['How much', amount(r.uint(0), r.token)]])],
  '6e553f65': ['deposit', (r) => vault('Puts tokens into a vault', forWho(r.address(1), 'The contract takes your tokens and gives a share of the vault to'), [['How much', amount(r.uint(0))], ['Who gets the share', r.address(1)]])],
  '94bf804d': ['mint', (r) => vault('Buys shares in a vault', forWho(r.address(1), 'The contract takes as many of your tokens as the shares cost, and gives the shares to'), [['How many shares', amount(r.uint(0))], ['Who gets the shares', r.address(1)]])],
  b460af94: ['withdraw', (r) => vault('Takes tokens out of a vault', forWho(r.address(1), 'The tokens go to'), [['How much', amount(r.uint(0))], ['Who receives it', r.address(1)], ['Whose share is used', r.address(2)]], r.address(1))],
  ba087652: ['redeem', (r) => vault('Cashes in shares of a vault', forWho(r.address(1), 'The tokens go to'), [['How many shares', amount(r.uint(0))], ['Who receives it', r.address(1)], ['Whose shares are used', r.address(2)]], r.address(1))],
  '617ba037': ['supply', (r) => vault('Lends tokens to a pool', forWho(r.address(2), 'The pool takes your tokens and credits them to'), [['Token', r.address(0)], ['How much', amount(r.uint(1), r.address(0))], ['Who gets the credit', r.address(2)]])],
  '69328dec': ['withdraw', (r) => vault('Takes tokens out of a pool', forWho(r.address(2), 'The tokens go to'), [['Token', r.address(0)], ['How much', r.uint(1) >= UNLIMITED ? 'All of it' : amount(r.uint(1), r.address(0))], ['Who receives it', r.address(2)]], r.address(2))],
  a415bcad: ['borrow', (r) => ({ ...vault('Borrows from a pool', `This creates a debt for ${call_(r.address(4))}. If the deposit behind it loses too much value, it can be sold off.`, [['Token', r.address(0)], ['How much', amount(r.uint(1), r.address(0))], ['Who owes it', r.address(4)]]) })],
  '573ade81': ['repay', (r) => vault('Pays back a loan', `Your tokens pay off a debt owed by ${call_(r.address(3))}. Check that’s you.`, [['Token', r.address(0)], ['How much', r.uint(1) >= UNLIMITED ? 'All of it' : amount(r.uint(1), r.address(0))], ['Whose debt', r.address(3)]])],

  '38ed1739': ['swapExactTokensForTokens', (r) => { const p = r.addresses(2); return swap({ give: p[0], get: p.at(-1), paid: r.uint(0), least: r.uint(1), to: r.address(3) }); }],
  '18cbafe5': ['swapExactTokensForETH', (r) => { const p = r.addresses(2); return swap({ give: p[0], get: `0x${'0'.repeat(40)}`, paid: r.uint(0), least: r.uint(1), to: r.address(3) }); }],
  '8803dbee': ['swapTokensForExactTokens', (r) => { const p = r.addresses(2); return swap({ give: p[0], get: p.at(-1), paid: r.uint(1), least: r.uint(0), to: r.address(3), max: true }); }],
  '7ff36ab5': ['swapExactETHForTokens', (r) => { const p = r.addresses(1), s = swap({ give: `0x${'0'.repeat(40)}`, get: p.at(-1), paid: 0n, least: r.uint(0), to: r.address(2) }); s.facts[1][1] = 'The ETH you attach'; return s; }],
  '414bf389': ['exactInputSingle', (r) => swap({ give: r.address(0), get: r.address(1), to: r.address(3), paid: r.uint(5), least: r.uint(6) })],
  '04e45aaf': ['exactInputSingle', (r) => swap({ give: r.address(0), get: r.address(1), to: r.address(3), paid: r.uint(4), least: r.uint(5) })],
  '3593564c': ['execute (Universal Router)', (r, depth) => router(r, depth)],
  '24856bc3': ['execute (Universal Router)', (r, depth) => router(r, depth)],

  '1249c58b': ['mint', () => claim('creates a new token or NFT')],
  a0712d68: ['mint', () => claim('creates new tokens or NFTs')],
  '40c10f19': ['mint', () => claim('creates new tokens or NFTs')],
  '4e71d92d': ['claim', () => claim('claims something for you')],
  '42966c68': ['burn', (r) => ({ level: 'care', title: 'Destroys tokens or an NFT', text: 'What you burn is gone for good, and can’t be brought back.', facts: [['How much, or which NFT', amount(r.uint(0), r.token)]], flow: { kind: 'hold' } })],
  '5c19a95c': ['delegate', (r) => ({ level: 'care', title: 'Gives someone your votes', text: `${call_(r.address(0))} could vote with your tokens. The tokens themselves stay with you, as long as this is an ordinary voting token.`, facts: [['Who gets your votes', r.address(0)]], flow: { kind: 'allow', to: r.address(0) } })],

  f2fde38b: ['transferOwnership', (r) => control(r.address(0), `If you own this contract, ${call_(r.address(0))} becomes its owner instead of you.`)],
  '715018a6': ['renounceOwnership', () => ({ level: 'danger', title: 'Gives up a contract for good', text: 'If you own this contract, nobody will own it afterwards, including you. It can’t be undone.', facts: [], flow: { kind: 'hold' } })],
  '2f2ff15d': ['grantRole', (r) => control(r.address(1), `${call_(r.address(1))} gets a role in running this contract. Depending on the role, that could mean creating tokens, moving funds or changing the code.`, 'Gives someone power over a contract')],
  '3659cfe6': ['upgradeTo', (r) => control(r.address(0), 'If you run this contract, its code gets replaced. Everything it holds is then in the hands of the new code.')],
  '4f1ef286': ['upgradeToAndCall', (r) => control(r.address(0), 'If you run this contract, its code gets replaced. Everything it holds is then in the hands of the new code.')],
  '0d582f13': ['addOwnerWithThreshold', (r) => { const c = control(r.address(0), `${call_(r.address(0))} becomes one of the people who can approve this shared wallet’s transactions.`, 'Adds an owner to a shared wallet'); c.facts.push(['Approvals needed afterwards', amount(r.uint(1))]); return c; }],
  '610b5925': ['enableModule', (r) => control(r.address(0), `${call_(r.address(0))} could move everything in this shared wallet without any of its owners approving.`, 'Lets a contract skip a shared wallet’s approvals')],
  '6a761202': ['execTransaction (Safe)', (r, depth) => safe(r.address(0), r.uint(1), r.bytes(2), r.uint(3), depth)],
  ac9650d8: ['multicall', (r, depth) => bundle(r.bytesList(0), depth)],
  '5ae401dc': ['multicall', (r, depth) => bundle(r.bytesList(1), depth)],
};

// ---------- Uniswap's Universal Router: a list of one-byte steps, each with its own data ----------
const ends = (path, out) => { if (path.length < 86) throw new Unreadable('The list of tokens isn’t valid.'); const a = `0x${path.slice(0, 40)}`, b = `0x${path.slice(-40)}`; return out ? { give: b, get: a } : { give: a, get: b }; };
const passes = (token, to, title, facts) => (to === ME || to === ROUTER
  ? { level: 'care', title, text: to === ME ? 'It goes to you.' : 'It’s held by the router for the next step.', facts, flow: { kind: 'hold' } }
  : { level: 'care', title: `${title}, to someone else`, text: `It goes to ${call_(to)}. If that isn’t you or a fee you expect, don’t sign.`, facts: [...facts, ['Who receives it', to]], flow: { kind: 'send', to, coin: coinOf(token)?.[0] } });
const least = (n, token) => ['At least', n === 0n ? 'No minimum' : amount(n, token)], NOTHING = `0x${'0'.repeat(40)}`;
const v2ends = (r) => { const p = r.addresses(3); return { give: p[0], get: p.at(-1) }; };
const STEPS = {
  0x00: (r) => swap({ ...ends(r.bytes(3)), to: r.address(0), paid: r.uint(1), least: r.uint(2) }),
  0x01: (r) => swap({ ...ends(r.bytes(3), true), to: r.address(0), paid: r.uint(2), least: r.uint(1), max: true }),
  0x02: (r) => { const to = r.address(1); return to === ROUTER ? passes(r.address(0), to, 'Takes tokens from you', [['Token', r.address(0)], ['How much', amount(r.uint(2), r.address(0))]]) : send(to, r.uint(2), r.address(0)); },
  0x04: (r) => passes(r.address(0), r.address(1), 'Sends out what’s left', [['Token', r.address(0)], least(r.uint(2), r.address(0))]),
  0x05: (r) => passes(r.address(0), r.address(1), 'Sends tokens', [['Token', r.address(0)], ['How much', amount(r.uint(2), r.address(0))]]),
  0x06: (r) => passes(r.address(0), r.address(1), 'Pays out a share', [['Token', r.address(0)], ['Share', `${Number(r.uint(2)) / 100}%`]]),
  0x08: (r) => swap({ ...v2ends(r), to: r.address(0), paid: r.uint(1), least: r.uint(2) }),
  0x09: (r) => swap({ ...v2ends(r), to: r.address(0), paid: r.uint(2), least: r.uint(1), max: true }),
  0x0a: (r) => { const token = r.address(0), n = r.uint(1), a = allow(r.address(4), n >= (1n << 160n) - 1n ? UNLIMITED : n, 'This uses a signature to give a permission.', token); a.facts.push(['Token', token], ['Permission lasts until', until(r.uint(2))]); return a; },
  0x0b: (r) => passes(NOTHING, r.address(0), 'Turns ETH into WETH', [['How much', r.uint(1) >= UNLIMITED || r.uint(1) === 1n << 255n ? 'All of it' : amount(r.uint(1), NOTHING)]]),
  0x0c: (r) => passes(NOTHING, r.address(0), 'Turns WETH back into ETH', [least(r.uint(1), NOTHING)]),
};
function router(r, depth) {
  const codes = r.bytes(0).match(/../g) ?? [], list = r.bytesList(1);
  if (!codes.length || codes.length !== list.length) throw new Unreadable('The steps don’t match up.');
  return gather(list.map((hex, i) => {
    const code = parseInt(codes[i], 16) & 0x7f, step = STEPS[code];
    if (!step) return { ...unknown(code === 0x10 ? 'It’s a Uniswap v4 step, and I can’t read those yet.' : 'It’s a step I don’t know.'), facts: [['Step code', `0x${code.toString(16).padStart(2, '0')}`]] };
    try { return step(reader(hex)); } catch (e) { if (e instanceof Unreadable || e instanceof RangeError) return unknown('Part of this step doesn’t add up.'); throw e; }
  }));
}

const RANK = ['note', 'care', 'unknown', 'danger'];
function gather(steps) {
  const worst = steps.reduce((a, b) => (RANK.indexOf(b.level) > RANK.indexOf(a.level) ? b : a));
  if (steps.length === 1) return worst;
  return { level: worst.level, title: `Does ${steps.length} things at once`, text: `The one to look at first: ${worst.title[0].toLowerCase()}${worst.title.slice(1)}.`, facts: [], steps, flow: worst.flow };
}
function bundle(list, depth) {
  if (!list.length) return unknown('It’s an empty bundle.');
  return gather(list.map((hex) => call(hex, depth + 1)));
}

const unknown = (why) => ({ level: 'unknown', title: 'I can’t tell what this does', text: `${why} That doesn’t make it a scam, but don’t sign it unless you trust where it came from.`, facts: [], flow: { kind: 'unknown' } });

function call(hex, depth = 0, token = null) {
  if (depth > 3) return unknown('It has bundles inside bundles.');
  const code = hex.slice(0, 8), known = CALLS[code];
  if (!known) return { ...unknown('It uses a function I don’t know.'), facts: [['Function code', `0x${code}`]] };
  const seen = [];
  try { const out = known[1](reader(hex.slice(8), token, seen), depth); return { ...out, name: known[0], ...(depth ? {} : { parts: { code, words: hex.slice(8), seen } }) }; }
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
  let out; const coin = isAddress(d.domain?.verifyingContract) ? d.domain.verifyingContract : null;
  if (type === 'Permit' && 'value' in m) { out = allow(need(m.spender), big(m.value), SIGNED, coin); out.facts.push(['Signature expires', until(m.deadline)]); }
  else if (type === 'Permit' && 'allowed' in m) out = allow(need(m.spender), m.allowed === true || m.allowed === 'true' ? UNLIMITED : 0n, SIGNED, coin);
  else if (type === 'PermitSingle' || type === 'PermitBatch') {
    const list = [].concat(m.details), max = list.map((x) => big(x.amount)).reduce((a, b) => (b > a ? b : a), 0n);
    out = allow(need(m.spender), max >= (1n << 160n) - 1n ? UNLIMITED : max, SIGNED, list.length === 1 ? list[0].token : null);
    list.forEach((x) => out.facts.push(['Token', need(x.token)], ['Permission lasts until', until(x.expiration)]));
  } else if (type === 'PermitTransferFrom' || type === 'PermitBatchTransferFrom') {
    const list = [].concat(m.permitted);
    out = { level: 'care', title: 'Lets someone take tokens once', text: `${SIGNED} ${short(need(m.spender))} could take the tokens below, one time.`, facts: [['Who gets access', need(m.spender)], ...list.flatMap((x) => [['Token', need(x.token)], ['How much', amount(big(x.amount), x.token)]]), ['Expires', until(m.deadline)]], flow: { kind: 'allow', to: need(m.spender) } };
  } else if (type === 'SafeTx') {
    out = safe(need(m.to), big(m.value ?? 0), String(m.data ?? '').replace(/^0x/i, '').toLowerCase(), big(m.operation ?? 0), 0);
  } else if (type === 'OrderComponents' && Array.isArray(m.offer) && Array.isArray(m.consideration)) {
    const mine = m.consideration.filter((c) => String(c.recipient).toLowerCase() === String(m.offerer).toLowerCase());
    out = { level: mine.length ? 'care' : 'danger', title: mine.length ? 'Lists your items for sale' : 'Gives your items away for nothing',
      text: mine.length ? 'Anyone who meets the price can take the items below. Check that what you get back is what you expect.' : 'It’s written like a marketplace listing, but nothing in it is paid to you. This is a common scam.',
      facts: [...m.offer.map((o) => ['You give', `${amount(big(o.startAmount))} from ${o.token}`]), ...mine.map((c) => ['You get', coinOf(c.token) ? amount(big(c.startAmount), c.token) : `${amount(big(c.startAmount))} of ${c.token}`])],
      flow: { kind: mine.length ? 'swap' : 'send', to: null, coin: 'NFT', back: mine.length ? coinOf(mine[0].token)?.[0] : null } };
  } else out = { ...unknown(`It’s a “${String(type).slice(0, 40)}” request, which I don’t know.`) };
  out.facts.push(...where);
  return { name: `${String(type).slice(0, 40)} signature`, ...out };
}

/** An address made to look like a well-known one is the clearest warning there is */
function checkAddresses(r, to) {
  if (!r) return r;
  const all = (x) => [...x.facts.map(([, v]) => v), ...(x.steps ?? []).flatMap(all)];
  for (const v of [...all(r), to]) {
    const real = lookalike(v);
    if (real) return { ...r, level: 'danger', title: 'This address is pretending to be another one', text: `${short(v)} starts and ends like ${real}, but the middle is different. That’s a well-known trick. Don’t sign this.` };
  }
  return r;
}
export const explain = (input, to) => checkAddresses(read(input, to), to);

function read(input, to = null) {
  const text = input.trim();
  if (!text) return null;
  if (text.startsWith('{')) {
    let d; try { d = JSON.parse(text); } catch { return unknown('It looks like a signature request, but part of it is missing.'); }
    if (d.primaryType) { try { return typed(d); } catch (e) { return unknown(e instanceof Unreadable ? e.message : 'The request isn’t put together properly.'); } }
    const data = d.data ?? d.input; if (typeof data === 'string') return read(data, isAddress(d.to) ? d.to : to);
    return unknown('I couldn’t find any transaction data in it.');
  }
  const hex = text.replace(/\s+/g, '').replace(/^0x/i, '').toLowerCase();
  if (hex === '') return { level: 'care', title: 'A plain payment', text: 'There are no instructions, so this only sends the network’s own coin, such as ETH. Check the amount and the address in your wallet.', facts: [], flow: { kind: 'send', to, coin: 'ETH' } };
  if (!/^[0-9a-f]+$/.test(hex)) return unknown('This isn’t transaction data. It should start with 0x, followed by numbers and the letters a to f.');
  if (hex.length === 40) return unknown('That’s an address, not a transaction. Look for “data” or “hex” in your wallet.');
  if (hex.length === 64) return unknown('That looks like a transaction ID. I need the data from before you sign, which wallets show under “data” or “hex”.');
  if (hex.length < 8 || hex.length % 2) return unknown('Part of the data is missing.');
  return call(hex, 0, to);
}
