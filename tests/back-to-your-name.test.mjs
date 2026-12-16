import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const manifest = name => JSON.parse(read('content/releases/2026-12-15-' + name + '.json'));
const {song, lyrics} = manifest('back-to-your-name');
const original = manifest('a-thousand-lives').song;
const html = read('back-to-your-name/index.html').toString();
const links = JSON.parse(read('data/song-links.json')).rows;

test('The two songs have independent audio, artwork and numbered links to their own pages', () => {
  const row = links.find(r => r.songId === song.id);
  const first = links.find(r => r.songId === original.id);
  assert.notEqual(row.number, first.number);
  assert.notEqual(row.audio, first.audio);
  assert.notEqual(song.cover, original.cover);
  assert.notEqual(row.target, first.target);
  assert.equal(row.target, song.experience);
  assert.equal(row.audio, song.audio);
  assert.equal(row.genre, 'dubstep');
  assert.ok(html.includes('href="' + original.shareUrl + '"'));
  assert.ok(read('a-thousand-lives/index.html').includes('href="' + song.shareUrl + '"'));
  assert.ok(html.includes('href="' + row.audio + '" download='));
  assert.ok(html.includes('src="' + song.cover + '"'));
  assert.ok(html.includes('data-song-id="' + song.id + '"'));
  assert.ok(html.includes('/release-page/player.js'));
  const file = read(song.audio.slice(1));
  assert.equal(createHash('sha256').update(file).digest('hex'), song.variants[0].analysis.sourceSha256);
  assert.ok(file.includes(read(song.cover.slice(1))));
  for (const field of [song.title, song.artist]) assert.ok(file.includes(Buffer.from(field, 'utf16le')));
  assert.ok(file.includes(Buffer.from(lyrics.text, 'utf16le')));
});

test('MusicSubject’s vocal gets its own lyric timing, with a direct jump to favorite', () => {
  const cues = [...html.matchAll(/data-at="([\d.]+)">([^<]+)<\/button>/g)];
  assert.deepEqual(cues.map(c => c[2]), lyrics.text.split('\n').filter(line => line && !line.startsWith('[')));
  assert.ok(cues.every((c,i) => +c[1] > +(cues[i-1]?.[1] || 0) && +c[1] < song.variants[0].duration));
  assert.ok(+cues.at(-1)[1] > original.variants[0].duration);
  assert.ok(html.includes('max="' + song.variants[0].duration + '"'));
  assert.match(html, /data-cue="favorite"/);
  assert.match(html, /id="favorite" data-at="120\.\d+">Your mind would still be my favorite/);
});
