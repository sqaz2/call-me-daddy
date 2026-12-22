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

test('The V2 film is seekable, opt-in and uses the shared soundtrack', () => {
  const web = Buffer.concat(['00','01','02'].map(part => read('content/video/silence-is-violence/video.part' + part)));
  assert.equal(createHash('sha256').update(web).digest('hex'), 'e8633bcfbeb54536d9c1aed0eedb64a533ace89d688fbe43cb8f14462e0894c9');
  assert.ok(web.length < 25 * 1024 * 1024);
  assert.ok(web.indexOf('moov') > 0 && web.indexOf('moov') < web.indexOf('mdat'));
  assert.equal(song.video, '/media/songs/2026/12/silence-is-violence/video.mp4');
  assert.match(page, /<video id="film" muted playsinline preload="none"/);
  assert.ok(page.includes('data-src="' + song.video + '"'));
  assert.ok(page.includes('href="' + song.video + '" download="Silence-Is-Violence.mp4"'));
  assert.ok(page.includes('src="/silence-is-violence/video.js'));
  assert.match(page, /id="watch" type="button" aria-controls="cinema"/);
  assert.ok(read('silence-is-violence/poster.jpg').length > 1000);
});
