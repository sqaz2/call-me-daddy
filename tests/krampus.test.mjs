import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { handleShortLink } from '../worker/short-links.mjs';
import { AUDIO_FACTS } from '../library/audio-facts.mjs';
const data = file => readFileSync(new URL('../' + file, import.meta.url));
const { song, lyrics } = JSON.parse(data('content/releases/2026-12-18-krampus.json'));
const page = data('krampus/index.html').toString();
test('Krampus uses one Buddy master for sharing, playback, download and cover art', () => {
  const entry = JSON.parse(data('data/song-links.json')).rows.find(row => row.songId === song.id);
  assert.equal(entry.shareCategory, 'jokes');
  assert.equal(entry.audio, song.audio);
  assert.equal(entry.target, '/krampus/');
  assert.equal(handleShortLink(new Request('https://jokes.win/' + entry.number)).headers.get('location'), 'https://callmedaddy.musicsubject.com/krampus/');
  const [version] = song.variants;
  const mp3 = data(song.audio.slice(1));
  assert.equal(mp3.length, AUDIO_FACTS[version.audio].bytes);
  assert.equal(createHash('sha256').update(mp3).digest('hex'), version.analysis.sourceSha256);
  assert.ok(mp3.includes(data(song.cover.slice(1))));
  for (const text of [song.artist, song.title, version.label, lyrics.text.replaceAll('\n','\r\n')]) {
    assert.ok(mp3.includes(Buffer.from(text, 'utf16le')));
  }
  assert.ok(page.includes('href="' + version.audio + '" download'));
  assert.equal(page.match(/<audio /g).length, 1);
  assert.match(page, /src="\/release-page\/player.js/);
});
test('Krampus cues follow the words in the Buddy performance', () => {
  const cues = [...page.matchAll(/data-at="([\d.]+)">([^<]+)<\/button>/g)];
  assert.deepEqual(cues.map(row => row[2]), lyrics.text.split('\n').filter(Boolean));
  assert.ok(cues.every((row, i) => +row[1] > +(cues[i-1]?.[1] || 0) && +row[1] < song.variants[0].duration));
  assert.match(page, /id="buddy" data-at="87.22">Wrong fucking list, buddy!/);
  for (const [,id] of page.matchAll(/data-cue="([a-z]+)"/g)) assert.ok(page.includes('id="' + id + '" data-at='));
});

test('Krampus streams the verified fast-start video alongside the original player', () => {
  const video = Buffer.concat(['00','01','02'].map(n => data('content/video/krampus/video.part' + n)));
  assert.equal(createHash('sha256').update(video).digest('hex'), '825e330e31a0561034efc5766d95bcc780298f20be0e99f31c0d7ae10a01904a');
  assert.ok(video.length < 25 * 1024 * 1024);
  assert.ok(video.indexOf('moov') > 0 && video.indexOf('moov') < video.indexOf('mdat'));
  assert.match(page, /<video id="film" muted playsinline preload="none"/);
  assert.ok(page.includes('data-src="' + song.video + '"'));
  assert.ok(page.includes('href="' + song.video + '" download'));
  assert.match(page, /src="\/krampus\/video.js/);
});
