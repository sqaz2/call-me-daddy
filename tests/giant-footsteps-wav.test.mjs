import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadStream, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import worker from '../worker/site.mjs';
import { giantFootstepsWav } from '../worker/giant-footsteps.mjs';

const url = 'https://callmedaddy.musicsubject.com/media/songs/2027/01/giant-footsteps/Giant-Footsteps-Session.wav';
const digest = 'a7cbe948e8fd345ed7775712ee5d7604cd40c1df688c0c75a95bc14f75c96f75';

function environment(nativeRanges = false) {
  const calls = [];
  return {
    calls,
    ASSETS: { fetch(request) {
      const { pathname } = new URL(request.url);
      const file = new URL('..' + pathname, import.meta.url);
      calls.push(pathname.split('.part').at(-1));
      const match = nativeRanges && request.headers.get('range')?.match(/^bytes=(\d+)-(\d+)$/);
      const slice = match ? { start: Number(match[1]), end: Number(match[2]) } : {};
      const body = Readable.toWeb(createReadStream(file, slice));
      return new Response(body, match ? {
        status: 206, headers: { 'content-range': `bytes ${slice.start}-${slice.end}/${statSync(file).size}` }
      } : {});
    } }
  };
}

test('the complete download matches the original 24-bit master byte for byte', async () => {
  const env = environment();
  const response = await worker.fetch(new Request(url), env);
  assert.equal(response.status, 200);
  const hash = createHash('sha256');
  for await (const bytes of response.body) hash.update(bytes);
  assert.equal(hash.digest('hex'), digest);
  assert.deepEqual(env.calls, ['00', '01', '02', '03', '04', '05', '06']);
});

for (const native of [false, true]) {
  test(`WAV byte ranges work when the asset binding ${native ? 'honors' : 'ignores'} ranges`, async () => {
    for (const [range, start, hex, parts] of [
      ['0-11', 0, '524946462819280357415645', ['00']],
      ['7999995-8000006', 7999995, '0e015b4d02171e01821b0240', ['00', '01']],
      ['47999995-48000006', 47999995, 'cfa8c5c953a9d063e9ca5a09', ['05', '06']],
      ['52959524-', 52959524, '000000000000000000000000', ['06']],
      ['-12', 52959524, '000000000000000000000000', ['06']]
    ]) {
      const env = environment(native);
      const response = await giantFootstepsWav(new Request(url, { headers: { range: 'bytes=' + range } }), env);
      assert.equal(response.status, 206);
      assert.equal(response.headers.get('content-range'), `bytes ${start}-${start + 11}/52959536`);
      assert.equal(response.headers.get('content-length'), '12');
      assert.equal(Buffer.from(await response.arrayBuffer()).toString('hex'), hex);
      assert.deepEqual(env.calls, parts);
    }
  });
}

test('other paths, HEAD, unsupported methods and invalid ranges never read any part', async () => {
  const env = environment();
  assert.equal(await giantFootstepsWav(new Request(url + '.bak'), env), null);
  const head = await giantFootstepsWav(new Request(url, { method: 'HEAD' }), env);
  assert.equal(head.status, 200);
  assert.equal(head.body, null);
  assert.equal(head.headers.get('content-length'), '52959536');
  assert.equal(head.headers.get('content-disposition'), 'attachment; filename="Giant-Footsteps-Session.wav"');
  assert.equal(head.headers.get('content-type'), 'audio/wav');
  assert.equal(head.headers.get('accept-ranges'), 'bytes');
  assert.equal(head.headers.get('etag'), '"' + digest + '"');
  assert.equal((await giantFootstepsWav(new Request(url, { method: 'POST' }), env)).status, 405);
  for (const range of ['bytes=52959536-', 'bytes=0-1,3-4']) {
    const result = await giantFootstepsWav(new Request(url, { headers: { range } }), env);
    assert.equal(result.status, 416);
    assert.equal(result.headers.get('content-range'), 'bytes */52959536');
  }
  assert.deepEqual(env.calls, []);
});
