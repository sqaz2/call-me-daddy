(() => {
  'use strict';
  const id = document.body.dataset.songId;
  const song = window.CMD_SONGS?.find(s => s.id === id);
  const api = window.CMDPlayerLyrics;
  const el = key => document.getElementById(key);
  const panel = el('sheet'), follow = el('follow'), copy = el('copy'), hint = el('cueHint');
  if (!api || !song?.variants?.length) {
    hint.textContent = 'Refresh to load lyrics.';
    return;
  }
  const recordings = song.variants.map(v => ({...v, src: new URL(v.audio, location.href).href}));
  const local = el('releaseAudio');
  let index = {}, version, cues = [], sections = [], buttons = [], current = -1, following = true, timer;
  const resetCopy = api.bindCopy(copy, () => cues, el('copyStatus'), el('copyField'));
  function player() {
    try { return window.top.CMDUniversalPlayer || window.CMDUniversalPlayer; }
    catch { return window.CMDUniversalPlayer; }
  }
  function owner() {
    const media = player()?.getMedia?.();
    if (media?.isConnected) return media;
    return local;
  }
  function selected() {
    const media = owner();
    const active = recordings.find(v => v.src === media.src);
    const choice = document.querySelector('[data-cut][aria-pressed="true"]')?.dataset.cut;
    return {media: active ? media : null, cut: active || recordings.find(v => v.id === choice) || recordings[0]};
  }
  const videos = {
    lyra: ['lyra-lyrics.mp4', 'Lyra'],
    'barbershop-wobble-edit': ['wobble-lyrics.mp4', 'Barbershop-Wobble-Edit'],
    'may-2026-remix': ['lyrics.mp4', 'May-2026-Remix']
  };
  function showVideo(cut) {
    const link = el('lyricVideo'), video = videos[cut.id];
    link.hidden = !video;
    if (!video) {
      link.removeAttribute('href');
      link.removeAttribute('download');
      return;
    }
    link.href = new URL(video[0], cut.src).href;
    link.download = 'Numbness-as-a-Trap-' + video[1] + '-Lyrics.mp4';
    link.querySelector('small').textContent = cut.label + ' · MP4';
  }
  // Vocal pickups, repeats and instrumental pauses vary by recording.
  // Mark the sections at their first words so an extra cue cannot shift them.
  function sectionLabels(rows) {
    const starts = [
      [/^my mind won/i, 'Verse 1'], [/^i don.t want to feel nothing/i, 'Pre-chorus'],
      [/^ketamine,? take me/i, 'Chorus'], [/^everyone thinks/i, 'Verse 2'],
      [/^if i.m honest/i, 'Bridge'], [/^ketamine,? i don.t want your mercy/i, 'Final chorus']
    ];
    let section = '';
    const last = rows.findLastIndex(([, line]) => line);
    return rows.map(([, line], i) => {
      if (!line) return i > last ? 'Outro' : section ? 'Break' : 'Intro';
      section = starts.find(([pattern]) => pattern.test(line))?.[1] || section || 'Vocal';
      return section;
    });
  }
  function center(instant = false) {
    const row = buttons[current];
    if (!following || !row) return;
    const top = row.offsetTop - (panel.clientHeight - row.offsetHeight) / 2;
    panel.scrollTo({top, behavior: instant || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
  }
  function setFollow(on) {
    following = on;
    follow.textContent = on ? 'Following' : 'Follow song';
    follow.setAttribute('aria-pressed', String(on));
    if (on) center();
  }
  function jump(cut, seconds) {
    if (selected().cut.id !== cut.id) return;
    let media = selected().media;
    if (!media) {
      el('releasePlay').click();
      media = selected().media || local;
    } else if (media.paused || media.ended) {
      player()?.control('play');
    }
    if (media.src !== cut.src) return;
    media.currentTime = seconds;
    setFollow(true);
    update();
  }
  function show(cut) {
    resetCopy();
    version = cut.id;
    showVideo(cut);
    const sheet = index[new URL(cut.src).pathname];
    // Never apply another mix's timings.
    const words = window.CMDSongLyrics?.lyrics(id) || '';
    cues = sheet?.version === cut.id && sheet.cues || api.plainLyrics(words.split('\n')).split('\n').filter(Boolean).map(line => [null, line]);
    sections = sectionLabels(cues);
    copy.disabled = !cues.length;
    follow.disabled = sheet?.version !== cut.id || !sheet.cues;
    el('stage').hidden = follow.disabled;
    hint.textContent = !cues.length ? 'Refresh to load lyrics.' :
      !follow.disabled ? cut.label + ' · Tap a line to play from there.' : 'Lyrics only · Timing unavailable.';
    panel.replaceChildren();
    panel.scrollTop = 0;
    current = -1;
    buttons = cues.map(([at, line]) => {
      if (!line) return null;
      const row = document.createElement(at === null ? 'p' : 'button');
      row.textContent = line;
      if (at !== null) {
        row.type = 'button';
        row.addEventListener('click', () => jump(cut, at));
      }
      panel.append(row);
      return row;
    });
    setFollow(!follow.disabled);
  }
  function stamp(t) {
    const tenths = Math.round(t * 10);
    return Math.floor(tenths / 600) + ':' + String(Math.floor(tenths / 10) % 60).padStart(2,'0') + '.' + tenths % 10;
  }
  function renderStage(i, media, cut, changed) {
    if (follow.disabled) return;
    const time = media && !media.ended ? media.currentTime : 0;
    const line = cues[i]?.[1];
    const upcoming = cues.find(([at, text], n) => n > i && text);
    const isPlaying = media && !media.ended && (time > 0 || !media.paused);
    el('clock').textContent = stamp(time);
    el('elapsed').style.transform = 'scaleX(' + Math.min(time / cut.duration, 1) + ')';
    if (!line) {
      const delay = Math.max(0, (upcoming?.[0] ?? cut.duration) - time).toFixed(1);
      el('lead').textContent = !isPlaying ? 'Numbness as a Trap' :
        !upcoming ? 'Outro · ' + delay + ' s' : (i < 0 || sections[i] === 'Intro' ? 'Vocal starts in ' : 'Vocal returns in ') + delay + ' s';
    }
    if (!changed && i === current) return;
    el('stage').classList.toggle('rest', !line);
    el('part').textContent = line ? 'Lead' : upcoming ? 'Rest' : 'End';
    el('section').textContent = sections[i] || 'Intro';
    if (line) el('lead').textContent = line;
    el('nextTime').textContent = upcoming ? 'Next   ' + stamp(upcoming[0]) : 'Call Me Daddy';
    el('nextLine').textContent = upcoming ? upcoming[1] : 'Numbness as a Trap';
    el('upcoming').disabled = !upcoming;
    el('upcoming').onclick = upcoming ? () => jump(cut, upcoming[0]) : null;
  }
  function update() {
    const {media, cut} = selected();
    const changed = version !== cut.id;
    if (changed) show(cut);
    const next = !media || media.ended ? -1 : cues.findLastIndex(([at]) => at !== null && at <= media.currentTime);
    renderStage(next, media, cut, changed);
    if (next === current) return;
    buttons[current]?.removeAttribute('aria-current');
    current = next;
    buttons[current]?.setAttribute('aria-current', 'true');
    if (current === -1 && following) panel.scrollTop = 0;
    center(changed);
  }
  follow.addEventListener('click', () => setFollow(!following));
  for (const event of ['wheel', 'touchmove']) panel.addEventListener(event, () => setFollow(false), {passive:true});
  panel.addEventListener('keydown', event => {
    if (/^(Arrow|Page|End|Home)/.test(event.key)) setFollow(false);
  });
  function observe() {
    clearInterval(timer);
    if (document.hidden) return;
    update();
    // The persistent site browser may keep the playing element in another frame.
    timer = setInterval(update, 125);
  }
  showVideo(selected().cut);
  fetch('/data/player-lyrics.json?v=20261231-lyra4', {cache:'no-cache'})
    .then(response => response.ok ? response.json() : {}).catch(() => ({})).then(data => {
      index = data;
      for (const evt of ['play', 'seeking', 'loadedmetadata', 'ended']) local.addEventListener(evt, update);
      window.addEventListener('pageshow', observe);
      window.addEventListener('pagehide', () => clearInterval(timer));
      document.addEventListener('visibilitychange', observe);
      window.addEventListener('resize', () => center(true));
      observe();
    });
})();

// The dock keeps the original recording, queue and position. Only the picture follows.
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const film = el('lyraFilm'), panel = el('filmPanel'), watch = el('watchFilm');
  const play = el('filmPlay'), expand = el('filmExpand'), status = el('filmStatus');
  const cut = document.querySelector('[data-cut="lyra"]');
  const recording = window.CMD_SONGS?.find(s => s.id === document.body.dataset.songId)?.variants?.find(v => v.id === 'lyra');
  if (!recording || !cut || !film) return;
  const src = new URL(recording.audio, location.href).href;
  function media() {
    let dock = window.CMDUniversalPlayer;
    try { dock = window.top.CMDUniversalPlayer || dock; } catch {}
    const audio = dock?.getMedia();
    return audio?.isConnected && audio.ownerDocument.defaultView?.document === audio.ownerDocument &&
      (audio.src || audio.currentSrc) === src ? audio : null;
  }

  let source, bindings, joining = false, timer;
  function follow(audio) {
    bindings?.abort();
    source = audio;
    if (!audio) return;
    bindings = new AbortController();
    for (const type of ['playing','pause','waiting','seeking','seeked','timeupdate','ratechange','ended','emptied']) {
      audio.addEventListener(type, sync, {signal:bindings.signal});
    }
  }
  function setView(open) {
    panel.hidden = !open;
    watch.setAttribute('aria-expanded', String(open));
    status.hidden = true;
    if (!open) {
      film.pause();
      follow(null);
      if (document.fullscreenElement === panel) document.exitFullscreen().catch(() => {});
    } else if (!film.src) {
      film.defaultMuted = film.muted = true;
      film.src = el('filmFile').href;
    }
    sync();
  }
  function failed() {
    if (panel.hidden) return;
    setView(false);
    film.removeAttribute('src');
    film.load();
    status.hidden = false;
    status.textContent = 'Video unavailable. Tap Watch video to retry.';
  }
  function sync() {
    const audio = media();
    const available = audio || cut.getAttribute('aria-pressed') === 'true';
    watch.hidden = !panel.hidden || !available;
    if (panel.hidden || document.hidden) return film.pause();
    if (!available || (source && !audio) || audio?.ended) return setView(false);
    try {
      const front = window.top.CMDPersistentSite?.viewingDocument?.();
      if (front && front !== document) return film.pause();
    } catch {}
    if (source !== audio) follow(audio);
    const active = !!audio && !audio.paused;
    play.setAttribute('aria-pressed', String(active));
    play.setAttribute('aria-label', (active ? 'Pause' : 'Play') + ' Lyra music video');
    const running = active && !audio.seeking && audio.readyState >= 3;
    if (!running) film.pause();
    if (!audio || audio.seeking || film.seeking) return;
    if (film.readyState >= 1) {
      const delta = audio.currentTime - film.currentTime;
      if (Math.abs(delta) > (running ? .16 : .04)) {
        film.currentTime = Math.min(audio.currentTime, film.duration);
      } else {
        const nudge = running && Math.abs(delta) > .025 ? Math.max(-.08, Math.min(.08, delta)) : 0;
        film.playbackRate = Math.max(.25, audio.playbackRate + nudge);
      }
    }
    if (running && film.paused && !film.ended && !joining) {
      joining = true;
      film.play().catch(e => { if (e.name !== 'AbortError') failed(); }).finally(() => { joining = false; });
    }
  }

  watch.addEventListener('click', () => {
    if (!media()) cut.click();
    setView(true);
    play.focus({preventScroll:true});
    panel.scrollIntoView({block:'nearest', behavior:'instant'});
  });
  play.addEventListener('click', () => cut.click());
  el('filmBack').addEventListener('click', () => { setView(false); watch.focus(); });
  expand.hidden = !document.fullscreenEnabled;
  expand.addEventListener('click', () => {
    if (document.fullscreenElement === panel) document.exitFullscreen().catch(() => {});
    else panel.requestFullscreen().catch(() => {});
  });
  document.addEventListener('fullscreenchange', () => {
    expand.textContent = document.fullscreenElement === panel ? 'Exit full screen' : 'Full screen';
  });
  for (const event of ['loadedmetadata','seeked','canplay','playing']) film.addEventListener(event, sync);
  film.addEventListener('error', failed);
  function observe() {
    clearInterval(timer);
    sync();
    if (!document.hidden) timer = setInterval(sync, 250);
  }
  window.addEventListener('pagehide', () => { clearInterval(timer); film.pause(); follow(null); });
  window.addEventListener('pageshow', observe);
  document.addEventListener('visibilitychange', observe);
  const params = new URLSearchParams(location.search);
  if (params.get('watch') === '1' && (!params.has('version') || params.get('version') === 'lyra')) {
    setView(true);
    requestAnimationFrame(() => panel.scrollIntoView({block:'nearest', behavior:'instant'}));
  }
  observe();
})();
