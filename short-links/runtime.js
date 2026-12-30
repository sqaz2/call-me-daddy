(() => {
  if (window.CMDShortLinks) return;
  const data = /* SONG_LINK_DATA */;
  const ready = new Set();
  const parse = value => { try { return new URL(value, data.origin); } catch { return null; } };
  const pathname = value => parse(value)?.pathname.replace(/index\.html$/, '').replace(/\/$/, '') || '/';
  const pathFor = row => `/${row.number}${row.slot === 1 ? '' : `/${row.slot}`}`;
  const playMe = 'https://playme.here';
  const playMeUrlFor = row => `${playMe}/music${pathFor(row)}`;
  const playMeForTrack = track => {
    const row = rowForTrack(track);
    return row ? playMeUrlFor(row) : '';
  };
  const defaultRow = rows => rows.find(row => row.opener) || rows.find(row => row.version === 'main') || rows.find(row => row.slot === 1) || null;
  const urlFor = row => {
    if (!row) return '';
    const candidates = [row.shareCategory === 'jokes' ? data.domains.jokes : null, data.domains[row.genre], data.domains.other];
    const domain = candidates.find(domain => domain && ready.has(domain));
    return domain ? `https://${domain}${pathFor(row)}` : '';
  };
  function rowForTrack(track) {
    if (!track) return null;
    const oldId = track.songId || String(track.id || '').split(':')[0];
    const redirect=Object.hasOwn(data.redirects||{},oldId)?data.redirects[oldId]:null;
    const songId=redirect?.songId||oldId;
    const audio = track.audio || track.src || track.expectedPath;
    const matches = audio ? data.rows.filter(row => row.audio && pathname(row.audio) === pathname(audio)) : [];
    if (matches.length) return matches.find(row => row.songId === songId) || matches[0];
    // An unrecognized source must never inherit a different recording's short link.
    if (audio) return null;
    const version = redirect?.variantId || track.variantId || track.version || String(track.id || '').split(':')[1];
    const candidates=data.rows.filter(row=>row.songId===songId);
    return version ? candidates.find(row => row.version === version) || null : defaultRow(candidates);
  }
  function rowForUrl(value) {
    const url = parse(value);
    if (url && (url.origin === playMe || Object.values(data.domains).includes(url.hostname))) {
      const match = url.origin === playMe
        ? url.pathname.match(/^\/music\/([1-9]\d*)(?:\/([1-9]\d*))?\/?$/)
        : url.pathname.match(/^\/([1-9]\d*)(?:\/([1-9]\d*))?\/?$/);
      return match ? data.rows.find(row => row.number === Number(match[1]) && row.slot === Number(match[2] || 1)) || null : null;
    }
    if (!url || url.origin !== data.origin && url.origin !== location.origin) return null;
    const songId = url.searchParams.get('song');
    const version = url.searchParams.get('version');
    if (songId) return rowForTrack({ songId, variantId: version });
    // A release can link to the shared player. Its path alone identifies no recording.
    if (pathname(url.href) === '/music') return null;
    const candidates = data.rows.filter(row => row.aliases.some(alias => pathname(alias) === pathname(url.href)));
    if (new Set(candidates.map(row => row.songId)).size !== 1) return null;
    if (!version && candidates[0]?.album) return null;
    if (version) return candidates.find(row => row.version === version) || null;
    // Historical announcements keep the old mix even after the opener changes.
    return candidates.find(row => row.announcements?.some(route => pathname(route) === pathname(url.href))) || defaultRow(candidates);
  }
  const forTrack = track => urlFor(rowForTrack(track));
  const specialRoute = value => { const url = parse(value); return url && (url.searchParams.has('t') || pathname(url.href) === '/winhamp'); };
  const forUrl = value => specialRoute(value) ? value : urlFor(rowForUrl(value)) || value;
  const editorialShare = (input, track) => {
    if (input?.preserveShareText || specialRoute(input?.url)) return input;
    const row = track ? rowForTrack(track) : rowForUrl(input?.url);
    if (!row?.share) return { ...input, preserveShareText: true };
    const url = track ? urlFor(row) || new URL(row.target, location.origin).href : input.url;
    return { ...input, url, title: row.share.title, text: row.share.text, preserveShareText: true };
  };
  const prepareShare = input => {
    const original = input?.url || '';
    const row = original && !specialRoute(original) ? rowForUrl(original) : null;
    // PlayMe is routed by the site itself and uses the same permanent IDs.
    // A blocked cross-origin check only affects the primary genre URL.
    const playMeUrl = row ? playMeUrlFor(row) : '';
    const url = row ? urlFor(row) || (parse(original)?.origin === playMe ? new URL(row.target, data.origin).href : original) : original;
    let text = String(input?.text || input?.title || '').trim();
    if (original && url !== original) text = text.split(original).join(url);
    if (url && !text.includes(url)) text = [text, url].filter(Boolean).join('\n');
    if (playMeUrl && !text.includes(playMeUrl)) text += `\n${playMeUrl}`;
    return { ...input, text, url, playMeUrl };
  };
  // Checks happen before the tap. Native sharing stays synchronous with the user gesture.
  const checking = typeof fetch === 'function' ? Promise.all(Object.values(data.domains).map(async domain => {
    try {
      const response = await fetch(`https://${domain}/.well-known/music-links`, { credentials: 'omit', mode: 'cors', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(4000) });
      if (!response.ok) return;
      const status = await response.json();
      if (status.service === 'musicsubject-song-links' && status.revision === data.revision) ready.add(domain);
    } catch { /* Preserve existing working URLs until this exact registry is deployed. */ }
  })) : Promise.resolve();
  window.CMDShortLinks = { playMeForTrack, forTrack, forUrl, rowForTrack, rowForUrl, editorialShare, prepareShare, ready: checking };
})();
