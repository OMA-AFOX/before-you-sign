import { EXAMPLES } from './examples.js';
import { explain } from './read.js';

const $ = (id) => document.getElementById(id);
const el = (tag, className, text) => { const n = document.createElement(tag); if (className) n.className = className; if (text != null) n.textContent = text; return n; };
const LABEL = { danger: 'High risk', care: 'Check carefully', note: 'Lower risk', unknown: 'Not sure' };

function looksSecret(text) {
  const words = text.trim().split(/\s+/);
  return [12, 15, 18, 21, 24].includes(words.length) && words.every((w) => /^[a-z]{3,8}$/i.test(w));
}

function card(r, small) {
  const box = el(small ? 'li' : 'div', `card ${r.level}`);
  box.append(el('span', 'tag', LABEL[r.level]), el(small ? 'h3' : 'h2', '', r.title), el('p', '', r.text));
  if (r.facts.length) {
    const dl = el('dl');
    for (const [k, v] of r.facts) { const row = el('div'); row.append(el('dt', '', k), el('dd', '', v)); dl.append(row); }
    box.append(dl);
  }
  if (r.steps) { const ol = el('ol'); r.steps.forEach((s) => ol.append(card(s, true))); box.append(ol); }
  if (r.name && !small) box.append(el('p', 'fn', `Technical name: ${r.name}`));
  return box;
}

function show() {
  const text = $('data').value, out = $('result');
  if (looksSecret(text)) {
    $('data').value = '';
    out.replaceChildren(card({ level: 'danger', title: 'That looked like a recovery phrase', text: 'I’ve cleared it, and this page can’t send it anywhere. Never paste it into a website, because anyone who has it can take everything in your wallet.', facts: [] }));
    return;
  }
  const r = explain(text);
  out.replaceChildren(...(r ? [card(r)] : []));
}

$('data').addEventListener('input', show);
$('examples').append(...EXAMPLES.map(([name, data]) => { const b = el('button', '', name); b.type = 'button'; b.addEventListener('click', () => { $('data').value = data; show(); $('result').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }); return b; }));
