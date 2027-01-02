(() => {
  if (window.CMDSongVideo) return;
  const absolute = path => path && new URL(path, location.origin).href;
  function variants(song) {
    const cuts = song.variants || [];
    return song.audio && !cuts.some(v => v.audio === song.audio)
      ? [...cuts, {id:'main', audio:song.audio}] : cuts;
  }

  // Playback belongs to a recording. A song ID alone can point at another
  // edit, a guide vocal, or even another track on an album.
  function recording(songs, source) {
    if (!source) return null;
    for (const song of songs || []) {
      if (!song.video && !song.variants?.some(v => v.video)) continue;
      for (const cut of variants(song)) {
        if (absolute(cut.audio) !== source) continue;
        const owner = cut.video ? cut : absolute(song.audio) === source ? song : null;
        if (!owner?.video || owner.catalogVideo || owner.videoRole === 'background' ||
            /\/background[^/]*\.mp4(?:$|\?)/i.test(owner.video)) continue;
        return {songId:song.id, version:cut.id || 'main', video:owner.video, source,
          title:cut.title || song.title, cover:cut.cover || song.cover};
      }
    }
    return null;
  }
  function audioSource(media) {
    if (media?.tagName !== 'AUDIO' || !media.isConnected ||
        media.ownerDocument.defaultView?.document !== media.ownerDocument) return '';
    const src = media.getAttribute('src') || media.currentSrc;
    return src ? new URL(src, media.ownerDocument.baseURI).href : '';
  }
  const player = () => window.CMDUniversalPlayer;
  const front = () => window.CMDPersistentSite?.viewingDocument?.() || document;
  let root, bar, status, toSong, toVideo, active, audio, stage, observer, session, pending;
  function styles() {
    if (document.getElementById('cmd-song-video-css')) return;
    const link = document.createElement('link');
    link.id = 'cmd-song-video-css';
    link.rel = 'stylesheet';
    link.href = '/song-video.css?v=20270102-1';
    document.head.appendChild(link);
  }

  // Reuse the release's own stage when it is in front. This keeps captions,
  // chapter links and full-screen controls, including in a retained frame.
  function nativeStage(doc, item) {
    if (!item || doc.body?.dataset.songId !== item.songId) return null;
    const get = id => doc.getElementById(id);
    if (get('showVideo') && get('showSong') && get('film')) {
      return {panel:get('film'), open:get('showVideo'), back:get('showSong')};
    }
    if (get('watchFilm') && absolute(get('filmFile')?.href) === absolute(item.video)) {
      return {panel:get('filmPanel'), open:get('watchFilm'), back:get('filmBack')};
    }
    const panel = get('cinema');
    if (!panel) return null;
    const open = [...doc.querySelectorAll('button[data-watch]')].find(b => b.dataset.watch === item.version)
      || doc.querySelector('button#watch');
    return open && {panel, open, back:get('closeFilm') || get('audioOnly') || open};
  }
  function reflect() {
    const native = stage && !stage.panel.hidden;
    if (native && session) detach();
    const video = !!(native || session);
    toSong.setAttribute('aria-pressed', String(!video));
    toVideo.setAttribute('aria-pressed', String(video));
  }
  function watchStage() {
    const next = nativeStage(front(), active);
    if (stage?.panel === next?.panel && stage?.open === next?.open) return;
    observer?.disconnect();
    stage = next;
    if (stage) {
      observer = new MutationObserver(reflect);
      observer.observe(stage.panel, {attributes:true, attributeFilter:['hidden']});
    }
    reflect();
  }
  function detach() {
    if (!session) return;
    const {film, controller, timer} = session;
    session = null;
    controller.abort();
    clearInterval(timer);
    film.pause();
    film.remove();
    film.removeAttribute('src');
    film.load();
  }
  function close() {
    pending = null;
    detach();
    if (!bar) return;
    if (stage && !stage.panel.hidden) stage.back.click();
    status.hidden = true;
    reflect();
  }
  function attach() {
    const film = document.createElement('video');
    film.className = 'cmd-picture';
    film.setAttribute('aria-label', active.title + ' music video');
    film.setAttribute('data-no-swipe', '');
    film.defaultMuted = film.muted = film.playsInline = true;
    film.disablePictureInPicture = film.disableRemotePlayback = true;
    if (active.cover) film.poster = active.cover;
    const controller = new AbortController();
    const opts = {signal:controller.signal};
    let joining = false;
    function failed() {
      if (session?.film !== film) return;
      detach();
      reflect();
      status.hidden = false;
    }
    function sync() {
      if (session?.film !== film) return;
      if (root.hidden || audio !== player().getMedia() || audioSource(audio) !== active.source || audio.ended) {
        detach();
        reflect();
        return;
      }
      const running = !document.hidden && !audio.paused && !audio.seeking && audio.readyState >= 3;
      if (!running) film.pause();
      if (document.hidden || audio.seeking || film.seeking || film.readyState < 1) return;
      // Correct only the silent picture, even when the network is slow.
      const target = Math.min(audio.currentTime, film.duration);
      const delta = target - film.currentTime;
      if (Math.abs(delta) > (running ? .16 : .04)) {
        film.currentTime = target;
        return;
      }
      const nudge = running && Math.abs(delta) > .025 ? Math.max(-.08, Math.min(.08, delta)) : 0;
      film.playbackRate = Math.max(.25, audio.playbackRate + nudge);
      if (running && film.paused && !film.ended && !joining) {
        joining = true;
        film.play().catch(error => { if (error.name !== 'AbortError') failed(); })
          .finally(() => { joining = false; });
      }
    }
    session = {film, controller, timer:setInterval(sync, 200)};
    for (const name of ['pause','playing','waiting','seeking','seeked','ended','ratechange','emptied']) {
      audio.addEventListener(name, sync, opts);
    }
    for (const name of ['loadedmetadata','seeked','canplay','playing']) film.addEventListener(name, sync, opts);
    document.addEventListener('visibilitychange', sync, opts);
    window.addEventListener('pagehide', () => { detach(); reflect(); }, opts);
    film.addEventListener('error', failed, opts);
    film.addEventListener('click', () => player().control('toggle'), opts);
    root.prepend(film);
    film.preload = 'auto';
    film.src = /\/(gimme-a-minute|im-santa-baby|time-after-time)\//.test(active.video)
      ? active.video.replace(/\.mp4$/, '.picture.mp4') : active.video;
  }
  function show() {
    if (!active || root.hidden || audioSource(audio) !== active.source || session) return;
    watchStage();
    player().closePanels();
    status.hidden = true;
    if (stage) {
      if (stage.panel.hidden) stage.open.click();
      stage.panel.scrollIntoView({block:'nearest'});
    } else {
      attach();
    }
    reflect();
  }
  function mount(dock) {
    root = dock;
    styles();
    bar = document.createElement('div');
    bar.className = 'cmd-view-switch';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Playback view');
    bar.setAttribute('data-no-swipe', '');
    bar.innerHTML = '<button type="button" class="cmd-to-song" aria-pressed="true">Song</button>' +
      '<button type="button" class="cmd-to-video" aria-pressed="false">Video</button>';
    toSong = bar.firstElementChild;
    toVideo = bar.lastElementChild;
    toSong.addEventListener('click', close);
    toVideo.addEventListener('click', show);
    status = document.createElement('div');
    status.className = 'cmd-picture-error';
    status.setAttribute('role', 'status');
    status.textContent = 'Video unavailable. Tap Video to retry.';
    status.hidden = true;
    root.prepend(status, bar);
  }
  function update(dock, media) {
    const source = audioSource(media);
    if (active?.source !== source || audio !== media) {
      const match = recording(window.CMD_SONGS, source)
        || (media?.ownerDocument !== document && recording(media?.ownerDocument?.defaultView?.CMD_SONGS, source));
      if (!match && !active) return;
      detach();
      active = match;
      audio = match ? media : null;
      if (!bar) mount(dock);
      root.classList.toggle('has-song-video', !!match);
      bar.hidden = !match;
      status.hidden = true;
      reflect();
    }
    watchStage();
    if (pending && pending.source === source && !dock.hidden) {
      const request = pending;
      pending = null;
      if (Date.now() < request.expiry) show();
    }
  }

  // A cold Watch tap uses the same play button/queue as the artwork. If
  // that recording is already loaded (even paused), leave it untouched.
  function request(item, start) {
    if (audioSource(player().getMedia()) === item.source && root && !root.hidden) {
      show();
      return;
    }
    pending = {source:item.source, expiry:Date.now() + 8000};
    start();
    player().refresh();
  }
  function watch(item, start) {
    let host;
    try { host = window.top.CMDSongVideo; } catch {}
    (host || window.CMDSongVideo).request(item, start);
  }
  function watchButton(after, resolve, start) {
    styles();
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cmd-watch-recording';
    button.textContent = 'Watch video';
    button.addEventListener('click', () => {
      const item = resolve();
      if (item) watch(item, () => start(item));
    });
    after.after(button);
    const paint = () => { button.hidden = !resolve(); };
    paint();
    return paint;
  }
  function setupPage() {
    const songs = window.CMD_SONGS || [];
    const find = src => recording(songs, absolute(src));
    const play = document.getElementById('listenPlay');
    if (play) {
      const paint = watchButton(play, () => find(play.dataset.recording), () => play.click());
      new MutationObserver(paint).observe(play, {attributes:true, attributeFilter:['data-recording']});
    }
    for (const card of document.querySelectorAll('.song-card[data-song]')) {
      const song = songs.find(s => s.id === card.dataset.song);
      const share = card.querySelector('.song-share-action');
      if (!share || !song || song.albumMode === 'random') continue;
      const first = find(variants(song)[0]?.audio);
      if (!first) continue;
      watchButton(share, () => {
        const live = find(audioSource(window.top.CMDUniversalPlayer?.getMedia()));
        return live?.songId === first.songId ? live : first;
      }, item => window.CMDMusicCatalog.playRecording(item.songId, item.version));
    }
    const song = songs.find(s => s.id === document.body.dataset.songId);
    if (!song) return;
    const cuts = variants(song);
    const items = cuts.map(c => find(c.audio)).filter(Boolean);
    if (!items.length) return;
    const cover = document.querySelector('#releasePlay, [data-ss-play]');
    const poster = document.querySelector('[data-cmd-watch]');
    if (poster && cover) {
      const item = items.find(v => v.version === poster.dataset.cmdWatch);
      if (item) poster.addEventListener('click', () => watch(item, () => cover.click()));
      return;
    }
    if (!cover || items.every(v => nativeStage(document, v))) return;
    const buttons = [...document.querySelectorAll('button[data-cut]')];
    const selected = () => {
      const version = buttons.find(b => b.getAttribute('aria-pressed') === 'true')?.dataset.cut
        || document.body.dataset.defaultVersion || cuts[0].id;
      const item = items.find(v => v.version === version);
      return item && !nativeStage(document, item) ? item : null;
    };
    const paint = watchButton(document.getElementById('watchFilm') || cover, selected, item => {
      (buttons.find(b => b.dataset.cut === item.version) || cover).click();
    });
    const changes = new MutationObserver(paint);
    for (const button of buttons) changes.observe(button, {attributes:true, attributeFilter:['aria-pressed']});
  }
  window.CMDSongVideo = {recording, update, request, close};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setupPage, {once:true});
  else setupPage();
})();
