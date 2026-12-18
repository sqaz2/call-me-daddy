import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { handleShortLink } from '../worker/short-links.mjs';
import { AUDIO_FACTS } from '../library/audio-facts.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const {song, lyrics} = JSON.parse(read('content/releases/2026-12-18-motherfuckin-grinch.json'));
const page = read('motherfuckin-grinch/index.html').toString();
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

test('The comedy link lands on the single canonical player and keeps the final audio identity', () => {
  const link = JSON.parse(read('data/song-links.json')).rows.find(r => r.songId === song.id);
  assert.equal(link.shareCategory, 'jokes');
  assert.equal(link.audio, song.audio);
  assert.equal(link.target, song.experience);
  assert.equal(song.variants[0].experience, song.experience);
  const response = handleShortLink(new Request('https://jokes.win/' + link.number));
  assert.equal(response.headers.get('location'), 'https://callmedaddy.musicsubject.com' + song.experience);
  const mp3 = read(song.audio.slice(1));
  assert.equal(hash(mp3), song.variants[0].analysis.sourceSha256);
  assert.equal(mp3.length, AUDIO_FACTS[song.audio].bytes);
  assert.ok(mp3.includes(read(song.cover.slice(1))));
  for (const field of [song.title,song.artist,lyrics.text]) assert.ok(mp3.includes(Buffer.from(field,'utf16le')));
  assert.ok(page.includes('href="' + song.audio + '" download'));
  assert.ok(page.includes('src="/release-page/player.js'));
  assert.match(page, /<video id="film" muted playsinline preload="none"/);
  assert.equal(page.match(/<audio /g).length, 1);
});

test('Every lyric, including the final countdown, has an ordered cue within the master', () => {
  const cues = [...page.matchAll(/data-at="([\d.]+)">([^<]+)<\/button>/g)];
  assert.deepEqual(cues.map(c => c[2]), lyrics.text.split('\n').filter(line => line && !line.startsWith('[')));
  assert.ok(cues.every((c,i) => +c[1] > +(cues[i-1]?.[1] || 0) && +c[1] < song.variants[0].duration));
  assert.deepEqual(cues.slice(-4).map(c => +c[1]), [153.19,154.81,156.35,159.10]);
  for (const [,time] of page.matchAll(/data-scene="([\d.]+)"/g)) assert.ok(cues.some(c => +c[1] === +time));
});

test('The source parts reproduce the complete uploaded music video', () => {
  const movie = Buffer.concat(['00','01'].map(n => read('content/video/motherfuckin-grinch/video.part'+n)));
  assert.equal(hash(movie), '7d43b7c0893ed3906d3f5d8088305574c52729beef61605fc38b7a0a33c8b9dc');
  assert.ok(movie.indexOf('moov') < movie.indexOf('mdat'));
  assert.ok(page.includes('data-src="' + song.video + '"'));
});
