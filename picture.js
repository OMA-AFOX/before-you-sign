// The picture at the top of an answer: you, them, and what passes between you.
import { nameOf, short } from './names.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, at = {}, ...kids) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) n.setAttribute(k, v); n.append(...kids); return n; };
const text = (x, y, value, cls = '') => s('text', { x, y, class: cls, 'text-anchor': 'middle' }, value);

/** A small pattern made from the address, so two addresses that look alike in text look different here */
export function badge(address, x, y, size) {
  const g = s('g', { transform: `translate(${x} ${y})` });
  let h = 2166136261; for (const c of address.toLowerCase()) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const next = () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
  for (let i = 0; i < 4; i++) next();
  const hue = Math.floor(next() * 360), n = 6, u = size / n;
  g.append(s('rect', { width: size, height: size, fill: `hsl(${hue} 45% 92%)` }));
  for (let r = 0; r < n; r++) for (let c = 0; c < n / 2; c++) { const v = next(); if (v < .48) continue; const fill = v > .82 ? `hsl(${(hue + 150) % 360} 70% 45%)` : `hsl(${hue} 60% 32%)`; for (const cc of [c, n - 1 - c]) g.append(s('rect', { x: cc * u, y: r * u, width: u + .3, height: u + .3, fill })); }
  return g;
}

const wallet = (x, y) => s('g', { transform: `translate(${x} ${y})` },
  s('path', { d: 'M8 18 L84 2 Q92 0 92 9 V24 H8Z', class: 'fill2' }), s('rect', { y: 16, width: 104, height: 76, rx: 9, class: 'ink' }), s('path', { d: 'M104 42 H80 a13 13 0 0 0 0 26 H104Z', class: 'panel' }), s('circle', { cx: 82, cy: 55, r: 4.5, class: 'ink' }));
const coin = (label) => s('g', {}, s('circle', { r: 25, class: 'coin' }), s('circle', { r: 19.5, class: 'rim' }), text(0, label && label.length > 4 ? 4 : 5, label ?? '', 'coinText'));
const key = () => s('g', {}, s('path', { d: 'M-34 0 a15 15 0 1 1 28.5 -5 H34 V13 H25 V5 H16 V11 H8 V5 H-5.5 A15 15 0 0 1 -34 0Z M-20 -5.5 a5.5 5.5 0 1 0 .01 0Z', 'fill-rule': 'evenodd', class: 'coin' }));
const moving = (what, from, to, cls) => { const g = s('g', { class: `go ${cls}` }, what); g.style.setProperty('--from', from); g.style.setProperty('--to', to); return g; };

export function picture(flow) {
  const { kind, to, coin: name, back, all } = flow, W = 640, H = 176, A = 44, B = 492, mid = 82;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H + 24}`, role: 'img', class: 'scene' });
  const line = (y, dash) => s('path', { d: `M172 ${y} H468`, class: `line${dash ? ' dash' : ''}` }), head = (y, back_) => s('path', { d: back_ ? `M184 ${y - 9} L170 ${y} L184 ${y + 9}` : `M456 ${y - 9} L470 ${y} L456 ${y + 9}`, class: 'line' });
  svg.append(wallet(A, 34), text(A + 52, 158, 'You', 'who'));
  const them = to && kind !== 'swap' ? badge(to, B, 32, 100) : kind === 'unknown' ? s('g', {}, s('rect', { x: B, y: 32, width: 100, height: 100, class: 'empty' }), text(B + 50, 102, '?', 'huge')) : s('g', {}, s('rect', { x: B, y: 32, width: 100, height: 100, class: 'ink' }), ...[0, 1, 2, 3].map((i) => s('rect', { x: B + 18, y: 52 + i * 17, width: [64, 44, 56, 30][i], height: 6, class: 'panel' })));
  svg.append(them, text(B + 50, 158, name === 'NFT' ? 'Anyone' : kind === 'swap' ? 'The swap' : to ? nameOf(to)?.split(',')[0] ?? short(to) : kind === 'unknown' ? 'Who knows' : 'The contract', 'who'));

  let says;
  if (kind === 'swap') { svg.append(line(56), head(56), line(108), head(108, true), moving(coin(name), '205px 56px', '425px 56px', ''), moving(coin(back), '425px 108px', '205px 108px', '')); if (to) svg.append(text(320, 158, `if ${short(to)} is you`, 'note')); says = 'Something goes out and something comes back'; }
  else if (kind === 'allow') { svg.append(line(mid, true), head(mid, true), moving(key(), '215px 82px', '420px 82px', 'once')); svg.append(text(320, 34, all ? 'can come back for all of it' : 'can come and take it later', 'note')); says = 'You hand over a key'; }
  else if (kind === 'revoke') { svg.append(s('path', { d: `M172 ${mid} H282 M358 ${mid} H468`, class: 'line dash' }), s('path', { d: `M300 ${mid - 20} L340 ${mid + 20} M340 ${mid - 20} L300 ${mid + 20}`, class: 'cross' })); says = 'The link between you is cut'; }
  else if (kind === 'control') { svg.append(line(mid), head(mid), moving(key(), '215px 82px', '420px 82px', 'once'), text(320, 34, 'takes charge', 'note')); says = 'Someone else takes charge'; }
  else if (kind === 'unknown') { svg.append(line(mid, true), text(320, 60, 'can’t be read', 'note')); says = 'It can’t be read'; }
  else { svg.append(line(mid), head(mid), moving(coin(name), '205px 82px', '425px 82px', '')); says = 'Something leaves you'; }
  svg.setAttribute('aria-label', says);
  return svg;
}
