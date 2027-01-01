import {SONG_REDIRECTS} from '../data/song-identities.mjs';
import { handleShortLink } from './short-links.mjs';
import { handleStarMuffMedia } from './starmuff.mjs';

const renamedReleasePaths = new Map([
  ['/come-sit-here', '/roast-me-gentle/'],
  ['/come-sit-here/', '/roast-me-gentle/'],
  ['/come-sit-here/index.html', '/roast-me-gentle/'],
  ['/updates/release-come-sit-here', '/updates/release-roast-me-gentle/'],
  ['/updates/release-come-sit-here/', '/updates/release-roast-me-gentle/'],
  ['/updates/release-come-sit-here/index.html', '/updates/release-roast-me-gentle/'],
  ['/come%20sit%20here.mp3', '/Roast%20Me%20Gentle.mp3'],
  ['/media/songs/2026/12/come-sit-here/audio.mp3', '/media/songs/2026/12/roast-me-gentle/roast-me-gentle.mp3'],
  ['/media/songs/2026/12/come-sit-here/cover.jpg', '/media/songs/2026/12/roast-me-gentle/cover.jpg'],
  ['/media/songs/2026/12/come-sit-here/artwork-square.jpg', '/media/songs/2026/12/roast-me-gentle/artwork-square.jpg'],
  ['/media/songs/2026/12/come-sit-here/promo-artwork.jpg', '/media/songs/2026/12/roast-me-gentle/promo-artwork.jpg'],
]);

const RANGEABLE_MEDIA = /\.(?:aac|flac|m4a|mp3|mp4|ogg|wav|webm)$/i;

const withStreamingHeaders = response => {
  const headers = new Headers(response.headers);
  headers.set('accept-ranges', 'bytes');
  headers.set('x-content-type-options', 'nosniff');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
};

const rangeNotSatisfiable = size => new Response(null, {
  status: 416,
  headers: {
    'accept-ranges': 'bytes',
    'content-range': `bytes */${size}`,
    'x-content-type-options': 'nosniff'
  }
});

export function parseByteRange(value, size) {
  if (!Number.isSafeInteger(size) || size < 0) return { ok: false };
  const match = /^bytes=(\d*)-(\d*)$/i.exec(String(value || '').trim());
  if (!match || (!match[1] && !match[2]) || size === 0) return { ok: false };

  let start;
  let end;

  if (!match[1]) {
    const suffix = Number(match[2]);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return { ok: false };
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Number(match[2]) : size - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return { ok: false };
    if (start >= size || end < start) return { ok: false };
    end = Math.min(end, size - 1);
  }

  return { ok: true, start, end, length: end - start + 1 };
}

function ifRangeMatches(request, headers) {
  const validator = request.headers.get('if-range');
  if (!validator) return true;
  const etag = headers.get('etag');
  const modified = headers.get('last-modified');
  return validator === etag || validator === modified;
}

function r2Headers(object) {
  const headers = new Headers();
  object.writeHttpMetadata?.(headers);
  if (object.httpEtag) headers.set('etag', object.httpEtag);
  if (object.uploaded instanceof Date) headers.set('last-modified', object.uploaded.toUTCString());
  if (!headers.has('cache-control')) headers.set('cache-control', 'public, max-age=0, must-revalidate');
  headers.set('accept-ranges', 'bytes');
  headers.set('x-content-type-options', 'nosniff');
  return headers;
}

async function fromR2(request, bucket, key) {
  if (!bucket) return null;
  const rangeHeader = request.headers.get('range');

  try {
    if (request.method === 'HEAD') {
      const object = await bucket.head(key);
      if (!object) return null;
      const headers = r2Headers(object);
      headers.set('content-length', String(object.size));
      return new Response(null, { status: 200, headers });
    }

    if (!rangeHeader) {
      const object = await bucket.get(key);
      if (!object) return null;
      const headers = r2Headers(object);
      headers.set('content-length', String(object.size));
      return new Response(object.body || null, {
        status: object.body ? 200 : 412,
        headers
      });
    }

    const metadata = await bucket.head(key);
    if (!metadata) return null;
    const metadataHeaders = r2Headers(metadata);
    if (!ifRangeMatches(request, metadataHeaders)) {
      const object = await bucket.get(key);
      if (!object) return null;
      const headers = r2Headers(object);
      headers.set('content-length', String(object.size));
      return new Response(object.body || null, {
        status: object.body ? 200 : 412,
        headers
      });
    }

    const range = parseByteRange(rangeHeader, metadata.size);
    if (!range.ok) return rangeNotSatisfiable(metadata.size);
    const object = await bucket.get(key, {
      range: { offset: range.start, length: range.length }
    });
    if (!object) return null;
    const headers = r2Headers(object);
    headers.set('content-length', String(range.length));
    headers.set('content-range', `bytes ${range.start}-${range.end}/${metadata.size}`);
    return new Response(object.body || null, {
      status: object.body ? 206 : 412,
      headers
    });
  } catch (error) {
    console.error('R2 media lookup failed; using the bundled asset fallback.', error);
    return null;
  }
}

// Opt in only bundled recordings whose published lengths we also verify in CI.
// The asset binding does not always include a size with its full-file response.
export const streamingLengths = new Map([
  ['/media/songs/2027/01/giant-footsteps/Giant-Footsteps-Session.mp3', 8008200],
  ['/media/songs/2027/01/giant-footsteps/Giant-Footsteps-Record-Along.mp4', 7504430],
  ['/media/songs/2026/12/time-after-time/video-mix.m4a', 1176070],
  ['/media/songs/2026/12/time-after-time/video.mp4', 24883853],
  ['/media/songs/2026/12/time-after-time/video.picture.mp4', 24883853],
  ['/media/songs/2026/12/care-and-walk-away/remaster.mp3', 5915188],
  ['/media/songs/2026/12/care-and-walk-away/mic-test.mp4', 7865924]
]);

function streamSlice(body, range, size) {
  if (range.start === 0 && range.length === size) return body;
  const reader = body.getReader();
  let skip = range.start, left = range.length;
  return new ReadableStream({
    async pull(controller) {
      while (left > 0) {
        const {done, value} = await reader.read();
        if (done) throw new Error('Bundled media ended before the requested range');
        if (skip >= value.byteLength) { skip -= value.byteLength; continue; }
        const chunk = value.subarray(skip, skip + left);
        skip = 0;
        left -= chunk.byteLength;
        controller.enqueue(chunk);
        if (!left) {
          controller.close();
          reader.cancel().catch(() => {});
        }
        return;
      }
    },
    cancel(reason) { return reader.cancel(reason); }
  });
}

function partialStream(upstream, range, size) {
  const headers = new Headers(upstream.headers);
  headers.set('accept-ranges', 'bytes');
  headers.set('content-length', String(range.length));
  headers.set('content-range', `bytes ${range.start}-${range.end}/${size}`);
  headers.set('x-content-type-options', 'nosniff');
  let body = streamSlice(upstream.body, range, size);
  // Workers derive Content-Length from the body, even when the header is set.
  if (typeof FixedLengthStream !== 'undefined') {
    const fixed = new FixedLengthStream(range.length);
    body.pipeTo(fixed.writable).catch(() => {}); // Client seek or cancellation.
    body = fixed.readable;
  }
  return new Response(body, { status: 206, headers });
}

async function fromAssets(request, assets) {
  const rangeHeader = request.headers.get('range');
  const upstream = await assets.fetch(request);
  if (!upstream.ok || request.method === 'HEAD' || !rangeHeader) {
    return withStreamingHeaders(upstream);
  }

  // Preserve native partial responses when the asset platform supports them.
  // The manual slice below is only a compatibility fallback for platforms that
  // ignore Range and return the complete file with a 200 response.
  if (upstream.status === 206) return withStreamingHeaders(upstream);

  const declaredHeader = upstream.headers.get('content-length');
  const declaredSize = declaredHeader === null ? Number.NaN : Number(declaredHeader);
  let range = Number.isSafeInteger(declaredSize)
    ? parseByteRange(rangeHeader, declaredSize)
    : null;

  if (Number.isSafeInteger(declaredSize) && !range.ok) {
    return rangeNotSatisfiable(declaredSize);
  }
  if (!ifRangeMatches(request, upstream.headers)) return withStreamingHeaders(upstream);

  const expected = streamingLengths.get(new URL(request.url).pathname);
  if (expected && upstream.status === 200 && upstream.body &&
      !upstream.headers.has('content-encoding') &&
      /^(audio|video)\//i.test(upstream.headers.get('content-type') || '') &&
      (declaredHeader === null || declaredSize === expected)) {
    const selection = range || parseByteRange(rangeHeader, expected);
    if (!selection.ok) return rangeNotSatisfiable(expected);
    return partialStream(upstream, selection, expected);
  }

  const bytes = await upstream.arrayBuffer();
  const size = bytes.byteLength;
  if (!range || size !== declaredSize) range = parseByteRange(rangeHeader, size);
  if (!range.ok) return rangeNotSatisfiable(size);

  const headers = new Headers(upstream.headers);
  headers.set('accept-ranges', 'bytes');
  headers.set('content-length', String(range.length));
  headers.set('content-range', `bytes ${range.start}-${range.end}/${size}`);
  headers.set('x-content-type-options', 'nosniff');
  headers.delete('content-encoding');

  return new Response(bytes.slice(range.start, range.end + 1), {
    status: 206,
    headers
  });
}

export async function handleRequest(request, env) {
  const shortLink = handleShortLink(request);
  if (shortLink) return shortLink;
  const url = new URL(request.url);
  // The /music* route also matches /musical. Leave those unrelated paths at
  // their existing origin instead of serving this site's assets on satans.loan.
  if (url.hostname === 'satans.loan') return fetch(request);
  const renamedPath = renamedReleasePaths.get(url.pathname);
  if (renamedPath && ['GET', 'HEAD'].includes(request.method)) {
    url.pathname = renamedPath;
    return Response.redirect(url.href, 301);
  }
  const oldId=url.searchParams.get('song'),redirect=Object.hasOwn(SONG_REDIRECTS,oldId)?SONG_REDIRECTS[oldId]:null;
  if(redirect&&['GET','HEAD'].includes(request.method)){url.searchParams.set('song',redirect.songId);url.searchParams.set('version',redirect.variantId);return Response.redirect(url.href,302);}
  const starMuff = await handleStarMuffMedia(request, env);
  if (starMuff) return starMuff;
  if (/^\/music\/?$/.test(url.pathname) && ['GET','HEAD'].includes(request.method) &&
      !['song','intent','seed'].some(key => url.searchParams.has(key))) {
    const home = new URL('/', url);
    if (url.searchParams.has('q')) home.searchParams.set('q', url.searchParams.get('q'));
    home.hash = 'homeSearchForm';
    return Response.redirect(home.href, 302);
  }
  const rangeable = RANGEABLE_MEDIA.test(url.pathname);
  const method = request.method.toUpperCase();

  if (!rangeable || (method !== 'GET' && method !== 'HEAD')) {
    return env.ASSETS.fetch(request);
  }

  const key = url.pathname.replace(/^\/+/, '');
  const stored = await fromR2(request, env.MEDIA_BUCKET, key);
  if (stored) return stored;
  return fromAssets(request, env.ASSETS);
}

export default { fetch: handleRequest };
