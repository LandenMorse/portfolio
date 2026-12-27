import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { me, stops } from '../src/resume.js';
import { textVersion } from '../src/render-content.js';

const exhibits = readFileSync('src/exhibits.js', 'utf8');

test('every resume entry has a unique id and a 3D exhibit', () => {
  assert.equal(new Set(stops.map((s) => s.id)).size, stops.length);
  for (const { id } of stops) assert.match(exhibits, new RegExp(`^  '?${id}'?\\(scene`, 'm'), id);
});

test('text version covers every entry without exposing the raw email or a phone number', () => {
  const html = textVersion();
  for (const s of stops) assert.ok(html.includes(s.title.replace(/&/g, '&amp;')), s.title);
  assert.ok(!html.includes(me.email.join('@')));
  assert.doesNotMatch(html, /\(?\d{3}\)?[ -]\d{3}-\d{4}/);
});

test('links are https', () => {
  for (const s of stops) for (const [, url] of s.links ?? []) assert.match(url, /^https:\/\//);
});
