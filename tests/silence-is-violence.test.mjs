import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { buildPlayerLyrics } from '../scripts/build-player-lyrics.mjs';
import { handleShortLink } from '../worker/short-links.mjs';

const read = name => readFileSync(new URL('../' + name, import.meta.url));
const { song } = JSON.parse(read('content/releases/2026-12-21-silence-is-violence.json'));
const page = read('silence-is-violence/index.html').toString();
const [mix] = song.variants;

test('Silence Is Violence plays, shares and downloads the approved recording and sleeve', () => {
  const bytes = read(mix.audio.slice(1));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), mix.analysis.sourceSha256);
  assert.ok(bytes.includes(read(mix.cover.slice(1))));
  assert.equal(song.audio, mix.audio);
  assert.ok(page.includes('href="' + mix.audio + '" download='));
  assert.ok(page.includes('src="' + mix.cover + '"'));
  assert.equal(page.match(/<audio\b/g).length, 1);
  assert.ok(page.includes('/release-page/player.js'));
  assert.equal(handleShortLink(new Request('https://dubstep.bid/87')).headers.get('location'),
    'https://callmedaddy.musicsubject.com/silence-is-violence/');
});

test('Each chapter selects a sung line in the same timed transcript used by the dock', () => {
  const { cues, version } = buildPlayerLyrics(false)[mix.audio];
  assert.equal(version, mix.id);
  assert.ok(cues.every(([t], i) => t >= 0 && t < mix.duration && (!i || t > cues[i-1][0])));
  const ids = [...page.matchAll(/data-cue="([^"]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, 5);
  const times = ids.map(id => Number(page.split('id="' + id + '" data-at="')[1].split('"')[0]));
  assert.deepEqual(times, [6.48, 87.04, 153.98, 234.43, 265.87]);
  for (const t of times) assert.ok(cues.some(([at, text]) => at === t && text));
  assert.deepEqual(cues.at(-2), [292.28, 'Is keep in silence']);
});
