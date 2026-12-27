// Turns resume.js entries into HTML. Used by the live panel and, at build time,
// by vite.config.js to bake the plain-text version into index.html.
import { me, stops } from './resume.js';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const list = (items) => `<ul>${items.map((i) => (Array.isArray(i)
  ? `<li><strong>${esc(i[0])}</strong> ${esc(i[1])}</li>` : `<li>${esc(i)}</li>`)).join('')}</ul>`;
const chips = (tags) => `<p class="tags">${tags.map((t) => `<span>${esc(t)}</span>`).join(' ')}</p>`;

export function stopBody(s) {
  return [
    s.lead && `<p class="lead">${esc(s.lead)}</p>`,
    s.stats && `<dl class="stats">${s.stats.map(([n, l]) => `<div><dt>${esc(l)}</dt><dd>${esc(n)}</dd></div>`).join('')}</dl>`,
    s.groups && s.groups.map(([h, t]) => `<h3>${esc(h)}</h3>${chips(t)}`).join(''),
    s.points && list(s.points),
    s.tags && chips(s.tags),
    s.note && `<p class="note">${esc(s.note)}</p>`,
    (s.links || s.contact) && `<p class="links">${s.contact
      ? `<a class="gel" data-mail>${esc(me.email[0])} at ${esc(me.email[1])}</a>` : ''}${(s.links || []).map(([t, u]) =>
      `<a class="gel" href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join('')}</p>`,
  ].filter(Boolean).join('');
}

export const textVersion = () => `<header><h1>${me.name}</h1><p>${me.tagline} ${me.place}</p></header>${stops.map((s) =>
  `<section><h2>${esc(s.title)}</h2><p class="meta">${esc(s.meta)}</p>${stopBody(s)}</section>`).join('')}`;

/** Fill in real mailto links once we're running in a browser. */
export function wireMail(root) {
  for (const a of root.querySelectorAll('[data-mail]')) {
    const addr = me.email.join('@');
    a.href = `mailto:${addr}`;
    a.textContent = addr;
  }
}
