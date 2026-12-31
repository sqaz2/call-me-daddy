import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {handleShortLink} from '../worker/short-links.mjs';
import {AUDIO_FACTS} from '../library/audio-facts.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const manifest = name => JSON.parse(read('content/releases/2026-12-15-' + name + '.json'));
const {song, lyrics, update, previousUpdates} = manifest('back-to-your-name');
const main = song.variants.find(cut => cut.id === 'main');
const lyra = song.variants.find(cut => cut.id === 'lyra');
const original = manifest('a-thousand-lives').song;
const html = read('back-to-your-name/index.html').toString();
const links = JSON.parse(read('data/song-links.json')).rows;

test('The two songs have independent audio, artwork and numbered links to their own pages', () => {
  const row = links.find(r => r.songId === song.id && r.version === 'main');
  const first = links.find(r => r.songId === original.id);
  assert.notEqual(row.number, first.number);
  assert.notEqual(row.audio, first.audio);
  assert.notEqual(song.cover, original.cover);
  assert.notEqual(row.target, first.target);
  assert.equal(row.target, main.shareUrl);
  assert.equal(row.target, song.experience + '?version=main');
  assert.equal(row.audio, main.audio);
  assert.equal(row.genre, 'dubstep');
  assert.ok(html.includes('href="' + original.shareUrl + '"'));
  assert.ok(read('a-thousand-lives/index.html').includes('href="' + main.shareUrl + '"'));
  assert.ok(html.includes('src="' + song.cover + '"'));
  assert.ok(html.includes('data-song-id="' + song.id + '"'));
  assert.ok(html.includes('/release-page/player.js'));
  const file = read(main.audio.slice(1));
  assert.equal(createHash('sha256').update(file).digest('hex'), main.analysis.sourceSha256);
  assert.ok(file.includes(read(song.cover.slice(1))));
  for (const field of [song.title, song.artist]) assert.ok(file.includes(Buffer.from(field, 'utf16le')));
  assert.ok(file.includes(Buffer.from(lyrics.text, 'utf16le')));
});

test('Lyra is first on the page, in the catalog and on radio unless an exact cut was selected', () => {
  assert.equal(song.variants[0].id, 'lyra');
  assert.equal(song.audio, lyra.audio);
  assert.equal(song.shareUrl, lyra.shareUrl);
  assert.equal(update.href, lyra.shareUrl);
  assert.equal(previousUpdates[0].href, main.shareUrl);
  assert.match(html, /data-default-version="lyra"/);
  assert.deepEqual([...html.matchAll(/data-cut="(.*?)" aria-pressed="(.*?)"/g)].map(m => m.slice(1)), [['lyra', 'true'], ['main', 'false']]);
  assert.ok(html.includes('href="' + lyra.audio + '" download='));
  assert.ok(html.includes('max="' + lyra.duration + '"'));
  assert.ok(html.includes('id="releaseDuration">3:30'));
  const context = {window:{CMD_SONGS:[song]}, location:{origin:'https://callmedaddy.musicsubject.com'}};
  runInNewContext(read('catalog-cycle.js').toString(), context);
  const cycle = context.window.CMDCatalogCycle;
  for (const cycleNumber of [1, 2, 3]) {
    assert.equal(cycle.selectVariant(song, {cycleNumber}).audio, lyra.audio);
  }
  assert.equal(cycle.selectVariant(song, {forcedVariantId:'main'}).audio, main.audio);
});

test('Both #84 recording slots keep their own short links, measured files and durations', () => {
  for (const [id, suffix, seconds] of [['main', '', 223], ['lyra', '/2', 210]]) {
    const cut = song.variants.find(v => v.id === id);
    const expected = '/back-to-your-name/?version=' + id;
    const row = links.find(r => r.songId === song.id && r.version === id);
    assert.equal(row.audio, cut.audio);
    assert.equal(row.target, expected);
    assert.equal(cut.shareUrl, expected);
    for (const base of ['https://playme.here/music/84', 'https://dubstep.bid/84']) {
      const response = handleShortLink(new Request(base + suffix));
      assert.equal(response.headers.get('location'), 'https://callmedaddy.musicsubject.com' + expected);
    }
    assert.equal(Math.round(AUDIO_FACTS[cut.audio].seconds), seconds);
    assert.equal(Math.round(cut.duration), seconds);
    assert.equal(createHash('sha256').update(read(cut.audio.slice(1))).digest('hex'), cut.analysis.sourceSha256);
  }
});

test('MusicSubject’s vocal gets its own lyric timing, with a direct jump to favorite', () => {
  const cues = [...html.matchAll(/data-at="([\d.]+)">([^<]+)<\/button>/g)];
  assert.deepEqual(cues.map(c => c[2]), lyrics.text.split('\n').filter(line => line && !line.startsWith('[')));
  assert.ok(cues.every((c,i) => +c[1] > +(cues[i-1]?.[1] || 0) && +c[1] < main.duration));
  assert.ok(+cues.at(-1)[1] > original.variants[0].duration);
  assert.ok(html.includes('id="releaseLyrics" data-version="main" data-lyrics-version="main"'));
  assert.match(html, /data-cue="favorite"/);
  assert.match(html, /id="favorite" data-at="120\.\d+">Your mind would still be my favorite/);
});
