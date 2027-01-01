import { parseByteRange } from './index.mjs';

const directory = '/media/songs/2027/01/giant-footsteps/';
const filename = 'Giant-Footsteps-Session.wav';
const size = 52959536;
const partSize = 8000000;
const etag = '"a7cbe948e8fd345ed7775712ee5d7604cd40c1df688c0c75a95bc14f75c96f75"';

// Read only the parts that overlap the request. Some asset bindings ignore
// Range, so trim their response as it streams instead of buffering the master.
async function* wavBytes(url, assets, start, end) {
  for (let index = Math.floor(start / partSize); index * partSize <= end; index++) {
    const offset = index * partSize;
    const length = Math.min(partSize, size - offset);
    const first = Math.max(0, start - offset);
    const last = Math.min(length - 1, end - offset);
    const part = new URL(directory + 'master.part' + String(index).padStart(2, '0'), url);
    const headers = first || last < length - 1 ? { range: `bytes=${first}-${last}` } : {};
    const response = await assets.fetch(new Request(part, { headers }));
    const partial = response.status === 206;
    if (!response.body || (partial
      ? response.headers.get('content-range') !== `bytes ${first}-${last}/${length}`
      : response.status !== 200)) {
      await response.body?.cancel();
      throw new Error('WAV part unavailable');
    }
    let skip = partial ? 0 : first;
    let remaining = last - first + 1;
    const reader = response.body.getReader();
    try {
      while (remaining > 0) {
        const { done, value } = await reader.read();
        if (done) throw new Error('Truncated WAV part');
        if (skip >= value.byteLength) { skip -= value.byteLength; continue; }
        const chunk = value.subarray(skip, skip + remaining);
        skip = 0;
        remaining -= chunk.byteLength;
        yield chunk;
      }
    } finally {
      await reader.cancel();
    }
  }
}

export async function giantFootstepsWav(request, env) {
  if (new URL(request.url).pathname !== directory + filename) return null;
  if (!['GET', 'HEAD'].includes(request.method)) {
    return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
  }
  const validator = request.headers.get('if-range');
  const partial = request.method === 'GET' && request.headers.has('range') && (!validator || validator === etag);
  const range = partial ? parseByteRange(request.headers.get('range'), size)
    : { ok: true, start: 0, end: size - 1, length: size };
  const headers = new Headers({ 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff', etag });
  if (!range.ok) {
    headers.set('content-range', `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set('content-type', 'audio/wav');
  headers.set('content-disposition', `attachment; filename="${filename}"`);
  headers.set('content-length', String(range.length));
  if (partial) headers.set('content-range', `bytes ${range.start}-${range.end}/${size}`);
  if (request.method === 'HEAD') return new Response(null, { headers });

  const bytes = wavBytes(request.url, env.ASSETS, range.start, range.end);
  let first;
  try { first = await bytes.next(); }
  catch { return new Response('Master temporarily unavailable', { status: 502 }); }
  let body = new ReadableStream({
    start(controller) { controller.enqueue(first.value); first = null; },
    async pull(controller) {
      const next = await bytes.next();
      if (next.done) controller.close();
      else controller.enqueue(next.value);
    },
    cancel() { return bytes.return(); }
  });
  if (typeof FixedLengthStream !== 'undefined') {
    const fixed = new FixedLengthStream(range.length);
    body.pipeTo(fixed.writable).catch(() => {});
    body = fixed.readable;
  }
  return new Response(body, { status: partial ? 206 : 200, headers });
}
