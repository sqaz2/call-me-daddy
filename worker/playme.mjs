// These aliases map public media IDs onto two first-party catalogs. No caller
// can supply a destination host, change the recording, or pass a private query.
const home = 'https://movies.loan';
const hosts = new Set(['playme.here', 'music.playme.here', 'movies.playme.here']);
const slug = /^[a-z0-9][a-z0-9_-]{0,159}$/i;

function movieTarget(path) {
  if (path === '/') return home + '/';
  const parts = path.slice(1).replace(/\/$/, '').split('/');
  const [kind, id, episode] = parts;
  if (parts.length > 3 || parts.some(part => !slug.test(part))) {
    if (parts.length === 2 && kind === 'tv' && /^[a-z0-9][a-z0-9._-]{0,159}$/i.test(id))
      return home + '/tv.html#channel=' + id;
    return null;
  }
  if (kind === 'shows') {
    if (!id) return home + '/shows/';
    if (id === 'gimme-a-minute') return home + '/gimme-a-minute/' + (episode ? episode+'/' : '');
    if (['vikings','trailer-park-boys'].includes(id)) return home+'/'+id+'/' + (episode ? '#watch/'+episode : '');
    return null;
  }
  if (episode) return null;
  if (kind === 'watch' && id) return home + '/#watch/' + id;
  if (kind === 'tv') return home + '/tv.html' + (id ? '#channel='+id : '');
  if (kind === 'movies' || kind === 'movie') return home + '/movie/' + (id ? id+'/' : '');
  if (['actor','genre','collection','books'].includes(kind)) return home+'/'+kind+'/' + (id ? id+'/' : '');
  return null;
}

export function playMeLink(request, links) {
  const url = new URL(request.url);
  if (!hosts.has(url.hostname)) return null;
  const headers = {'cache-control':'public, max-age=60','x-content-type-options':'nosniff'};
  if (!['GET','HEAD'].includes(request.method)) {
    return new Response(null, {status:405, headers:{...headers, allow:'GET, HEAD'}});
  }
  const path = url.pathname;
  const music = url.hostname === 'music.playme.here';
  let location;
  if (path === '/.well-known/music-links') {
    return new Response(request.method === 'HEAD' ? null : JSON.stringify({service:'musicsubject-song-links', revision:links.revision}),
      {headers:{...headers,'content-type':'application/json','access-control-allow-origin':'*'}});
  }
  if (/^\/music\/?$/.test(path) || (music && path === '/')) {
    location = links.origin + '/';
  } else if (music || path.startsWith('/music/')) {
    const match = /^\/(?:music\/)?([1-9]\d*)(?:\/([1-9]\d*))?\/?$/.exec(path);
    const row = match && links.rows.find(row => row.number === Number(match[1]) && row.slot === Number(match[2] || 1));
    if (row) {
      const moment = url.searchParams.get('t');
      const target = new URL(row.target, links.origin);
      if (/^\d{1,7}$/.test(moment)) {
        target.pathname='/music/';
        target.search=new URLSearchParams({song:row.songId,version:row.version,t:moment,share:'1'}).toString();
        target.hash='';
      }
      if (target.origin === links.origin) location = target.href;
    }
  } else {
    location = movieTarget(path);
  }
  if (location) return new Response(null,{status:302,headers:{...headers,location}});
  return new Response(request.method === 'HEAD' ? null : 'Link not found. Visit movies.loan or callmedaddy.musicsubject.com.',
    {status:404,headers:{...headers,'content-type':'text/plain; charset=utf-8'}});
}
