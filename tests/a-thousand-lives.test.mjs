import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const read = path => readFileSync(new URL('../'+path,import.meta.url));
const {song,lyrics} = JSON.parse(read('content/releases/2026-12-15-a-thousand-lives.json'));
const html = read('a-thousand-lives/index.html').toString();

test('A Thousand Lives gives the player, download, artwork and dubstep link one recording', () => {
  const [take] = song.variants;
  const link = JSON.parse(read('data/song-links.json')).rows.find(item => item.songId === song.id);
  assert.equal(link.audio, take.audio);
  assert.equal(link.target, song.experience);
  assert.equal(link.genre, 'dubstep');
  assert.ok(html.includes('href="'+take.audio+'" download='));
  assert.ok(html.includes('src="'+take.cover+'"'));
  assert.ok(html.includes('/release-page/player.js'));
  const file = read(take.audio.slice(1));
  assert.equal(createHash('sha256').update(file).digest('hex'), take.analysis.sourceSha256);
  assert.ok(file.includes(read(take.cover.slice(1))));
  for (const field of [song.title,song.artist,lyrics.text]) assert.ok(file.includes(Buffer.from(field,'utf16le')));
});

test('Every sung line has a cue in lyric sheet order, including the repeated build', () => {
  const cues = [...html.matchAll(/data-at="([\d.]+)">([^<]+)<\/button>/g)];
  assert.deepEqual(cues.map(cue=>cue[2]),lyrics.text.split('\n').filter(line=>line && !line.startsWith('[')));
  assert.ok(cues.every((cue,i)=>+cue[1] > +(cues[i-1]?.[1] || 0) && +cue[1] < song.variants[0].duration));
});
