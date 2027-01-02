import { giantFootstepsWav } from './giant-footsteps.mjs';
import { handleRequest } from './index.mjs';
import { handleLibrary } from './library.mjs';
import { starMuffSocial } from './starmuff.mjs';
import { resolveSocial, rewriteHead, readHead, SOCIAL_VERSION } from '../song-social.mjs';

export function addAppShell(html) {
  // Refresh already-cached share scripts without rewriting generated releases.
  html = html.replace(/(<script\b[^>]*\bsrc=["']\/share\.js)(?:\?[^"']*)?(["'])/gi, '$1?v=20261229-playme-1$2');
  let head = '';
  if (!/<link\b[^>]*rel=["']manifest["']/i.test(html)) head += '<link rel="manifest" href="/manifest.webmanifest">';
  if (!/<meta\b[^>]*name=["']theme-color["']/i.test(html)) head += '<meta name="theme-color" content="#080808">';
  if (!/<script\b[^>]*src=["']\/app\/install\.js/i.test(html)) head += '<script src="/app/install.js?v=20261014-native-first-1" defer></script>';
  return html.replace(/<\/head>/i, head + '</head>');
}

// The asset binding is deployment-scoped. Never cache failed lookups or mix deployments.
const indexes = new WeakMap();
async function socialIndex(assets, request) {
  if (indexes.has(assets)) return indexes.get(assets);
  const response = await assets.fetch(new Request(new URL('/data/song-social.json', request.url)));
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('Song social index unavailable');
  const data = await response.json();
  if (data.schemaVersion !== 1 || !data.songs || !data.pages) throw new Error('Invalid song social index');
  indexes.set(assets, data);
  return data;
}
export async function decorateSongHTML(request, response, env) {
  if (new URL(request.url).hostname === 'satans.loan') return response;
  if (request.method !== 'GET' || response.status !== 200 || !/\btext\/html\b/i.test(response.headers.get('content-type') || '')) return response;
  let data = null;
  try { data = await socialIndex(env.ASSETS, request); }
  catch (error) { console.error('Song artwork metadata:', error.message); }
  const html = await response.text();
  const selected = starMuffSocial(request.url) || resolveSocial(request.url, data);
  // Dedicated pages still receive artwork icons if a metadata asset is temporarily unavailable.
  const fallback = readHead(html);
  const record = selected || fallback;
  const body = addAppShell(rewriteHead(html, record));
  const headers = new Headers(response.headers);
  for (const name of ['content-length', 'content-encoding', 'etag', 'last-modified', 'content-md5']) headers.delete(name);
  headers.set('cache-control', 'public, max-age=0, must-revalidate');
  headers.set('x-song-social', SOCIAL_VERSION);
  if (data?.revision) headers.set('x-song-social-revision', data.revision);
  return new Response(body, { status: response.status, statusText: response.statusText, headers });
}
export default { async fetch(request, env) {
  const library = await handleLibrary(request, env);
  if (library) return library;
  if (new URL(request.url).pathname.endsWith('/Giant-Footsteps-Session.wav')) {
    const wav = await giantFootstepsWav(request, env);
    if (wav) return wav;
  }
  const response = await handleRequest(request, env);
  // Revalidate playback code and the service worker on subsequent visits.
  if (/^\/(?:continuous-playback\.js|universal-player\.js|song-video\.(?:js|css)|data\/songs\.js|player-lyrics\.js|data\/player-lyrics\.json|persistent-site-browser\.js|share\.js|listener-taste\.js|song-moments\.js|quiet-tip(?:-ui)?\.js|sw\.js|app\/install\.js|my-music\/(?:library|page)\.js|music\/(?:music|listening)\.js)$/.test(new URL(request.url).pathname)) {
    const headers = new Headers(response.headers);
    headers.set('cache-control', 'no-cache');
    return new Response(response.body, {status:response.status, statusText:response.statusText, headers});
  }
  return decorateSongHTML(request, response, env);
} };
