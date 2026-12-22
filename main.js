import { EXAMPLES } from './examples.js';
import { nameOf } from './names.js';
import { badge, picture } from './picture.js';
import { explain } from './read.js';

const $ = (id) => document.getElementById(id);
const el = (tag, className, ...kids) => { const n = document.createElement(tag); if (className) n.className = className; n.append(...kids.filter((k) => k != null)); return n; };
const LABEL = { danger: 'High risk', care: 'Check carefully', note: 'Lower risk', unknown: 'Not sure' };

function looksSecret(text) {
  const words = text.trim().split(/\s+/);
  return [12, 15, 18, 21, 24].includes(words.length) && words.every((w) => /^[a-z]{3,8}$/i.test(w));
}

const isAddress = (v) => /^0x[0-9a-f]{40}$/i.test(v);
function value(v) {
  if (!isAddress(v)) return el('dd', '', v);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 30 30'); svg.setAttribute('aria-hidden', 'true'); svg.append(badge(v, 0, 0, 30));
  const name = nameOf(v);
  return el('dd', 'address', svg, el('span', '', name ? el('b', '', name) : null, el('code', '', v)));
}
const facts = (list) => (list.length ? el('dl', '', ...list.map(([k, v]) => el('div', '', el('dt', '', k), value(v)))) : null);

function step(r, i) {
  return el('li', r.level, el('span', 'num', String(i + 1)), el('div', '', el('h3', '', r.title, el('span', 'tag', LABEL[r.level])), el('p', '', r.text), facts(r.facts), r.steps ? el('ol', '', ...r.steps.map(step)) : null));
}

/** The raw data, split up and marked with what each piece was read as */
function parts({ code, words, seen }) {
  const pre = el('pre', '', el('mark', 'fn', `0x${code}`), '\n'), n = Math.ceil(words.length / 64), max = 24;
  for (let i = 0; i < Math.min(n, max); i++) {
    const w = words.slice(i * 64, i * 64 + 64), kind = seen[i];
    if (kind === 'address') pre.append(w.slice(0, 24), el('mark', 'address', w.slice(24)), '\n');
    else if (kind) { const z = Math.min(63, w.match(/^0*/)[0].length); pre.append(w.slice(0, z), el('mark', 'number', w.slice(z)), '\n'); }
    else pre.append(`${w}\n`);
  }
  if (n > max) pre.append(`and ${n - max} more lines`);
  return el('details', 'raw', el('summary', '', 'See how I read the data'), el('p', 'key', el('mark', 'fn', 'what to do'), el('mark', 'address', 'an address'), el('mark', 'number', 'a number'), el('span', '', 'Anything unmarked is padding, or is explained in the steps above.')), pre);
}

function show() {
  const text = $('data').value, to = $('to').value.trim(), out = $('result');
  let r;
  if (looksSecret(text) || looksSecret(to)) {
    $('data').value = ''; $('to').value = '';
    r = { level: 'danger', title: 'That looked like a recovery phrase', text: 'I’ve cleared it, and this page can’t send it anywhere. Never paste it into a website, because anyone who has it can take everything in your wallet.', facts: [] };
  } else r = explain(text, isAddress(to) ? to : null);
  document.body.dataset.level = r?.level ?? '';
  if (!r) return out.replaceChildren();
  out.replaceChildren(el('div', 'inner',
    r.flow ? picture(r.flow) : null,
    el('div', 'says', el('span', 'tag', LABEL[r.level]), el('h2', '', r.title), el('p', '', r.text)),
    el('div', 'sheet', facts(r.facts), r.steps ? el('ol', '', ...r.steps.map(step)) : null, r.parts ? parts(r.parts) : null, r.name ? el('p', 'tech', `Technical name: ${r.name}`) : null)));
}

$('data').addEventListener('input', show); $('to').addEventListener('input', show);
$('examples').append(...EXAMPLES.map(([name, data]) => { const b = el('button', '', name); b.type = 'button'; b.addEventListener('click', () => { $('data').value = data; $('to').value = ''; show(); $('result').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }); return b; }));
