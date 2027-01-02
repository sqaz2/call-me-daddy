// The song can live in another frame. Watch attaches only a picture to the
// exact media element already playing. Only the transport controls change it.
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const album = window.CMD_SONGS?.find(song => song.id === document.body.dataset.songId);
  const stage = el('cinema'), film = el('film'), seek = el('filmSeek');
  const controls = el('toggleFilm'), expand = el('expand');
  const songButtons = [...document.querySelectorAll('[data-cut]')];
  let session, timer, dragging = false;

  function dock() {
    try { return window.top.CMDUniversalPlayer || window.CMDUniversalPlayer; }
    catch { return window.CMDUniversalPlayer; }
  }

  function matches(media, track) {
    if (!media?.isConnected || media.ownerDocument.defaultView?.document !== media.ownerDocument) return false;
    const src = media.getAttribute('src') || media.currentSrc;
    if (!src) return false;
    const url = new URL(src, media.ownerDocument.baseURI);
    return url.origin === location.origin && url.pathname === track.audio;
  }

  function detach() {
    clearInterval(timer);
    session?.events.abort();
    if (session?.frame != null) film.cancelVideoFrameCallback(session.frame);
    session = null;
    dragging = false;
    film.pause();
  }

  function close() {
    const button = session?.button;
    detach();
    if (document.fullscreenElement === stage) document.exitFullscreen().catch(() => {});
    stage.classList.remove('expanded', 'syncing');
    stage.hidden = true;
    el('filmTitle').textContent = '';
    film.removeAttribute('src');
    film.load();
    if (stage.contains(document.activeElement)) button?.focus({ preventScroll:true });
  }

  function error() {
    if (!session) return;
    close();
    el('filmError').hidden = false;
  }

  function display(t) {
    seek.value = t;
    el('filmTime').textContent = Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  }

  // A seek completes asynchronously. A decoder can display its *old* target
  // long after the MP3 has moved on. Wait for a matching presented frame.
  function joining() {
    const s = session;
    if (!s) return;
    stage.classList.add('syncing');
    if (!film.requestVideoFrameCallback || s.frame != null) return;
    function checkFrame(now, frame) {
      if (session !== s) return;
      s.frame = null;
      if (!s.audio.seeking && !film.seeking && Math.abs(frame.mediaTime - s.audio.currentTime) < .09) {
        stage.classList.remove('syncing');
      } else {
        s.frame = film.requestVideoFrameCallback(checkFrame);
      }
    }
    s.frame = film.requestVideoFrameCallback(checkFrame);
  }

  function sync() {
    const s = session;
    if (!s || document.hidden) return;
    const a = s.audio;
    if (!matches(a, s.track) || a.ended) return close();
    const active = dock()?.getMedia?.();
    if (active && active !== a && a.paused) return close();
    if (!dragging) display(a.currentTime);
    controls.textContent = a.paused ? '▶︎' : '❚❚';
    controls.setAttribute('aria-label', a.paused ? 'Play video' : 'Pause video');

    if (a.paused || a.seeking || a.readyState < 3) film.pause();
    if (a.seeking) { joining(); return; }
    if (film.readyState >= 2 && !film.seeking) {
      const lag = a.currentTime - film.currentTime;
      // Resample the live clock after buffering. Never seek the song to
      // catch the picture or keep issuing seeks while a range is in flight.
      if (Math.abs(lag) > (a.paused ? .05 : .19)) {
        joining();
        film.currentTime = Math.min(a.currentTime, film.duration);
        film.playbackRate = a.playbackRate;
      } else {
        const correction = Math.abs(lag) < .025 ? 0 : Math.max(-.25, Math.min(.25, lag * 3));
        film.playbackRate = Math.max(.25, a.playbackRate + correction);
        if ((!film.requestVideoFrameCallback || a.paused) && Math.abs(lag) < .075) {
          stage.classList.remove('syncing');
        }
      }
    }
    if (!a.paused && a.readyState >= 3 && film.paused && !s.starting && !film.ended) {
      s.starting = true;
      film.play().catch(e => { if (session === s && e.name !== 'AbortError') error(); })
        .finally(() => { s.starting = false; });
    }
  }

  function observe() {
    clearInterval(timer);
    if (!session || document.hidden) return film.pause();
    timer = setInterval(sync, 100);
    sync();
  }

  const watchButtons = [...document.querySelectorAll('[data-watch]')];
  for (const button of watchButtons) {
    const track = album?.variants.find(v => v.id === button.dataset.watch);
    const play = songButtons.find(b => b.dataset.cut === track?.id);
    if (!play || !track?.video) { button.disabled = true; continue; }
    button.addEventListener('click', () => {
      const player = dock();
      let audio = player?.getMedia?.();
      // A view switch never changes transport, including a paused recording.
      if (!matches(audio, track) || audio.ended) {
        play.click();
        audio = el('releaseAudio');
        if (matches(player?.getMedia?.(), track)) audio = player.getMedia();
        if (!matches(audio, track)) return;
      }
      el('filmError').hidden = true;
      if (session?.audio !== audio || session.track !== track || film.error) {
        detach();
        const events = new AbortController();
        session = { track, audio, button, events };
        for (const type of ['playing','pause','seeking','seeked','ratechange','ended','emptied']) {
          audio.addEventListener(type, sync, { signal:events.signal });
        }
        el('filmTitle').textContent = track.label;
        stage.hidden = false;
        stage.style.setProperty('--still', 'url("' + track.poster + '")');
        film.defaultMuted = film.muted = true;
        film.setAttribute('aria-label', track.label + ' music video');
        seek.max = track.duration;
        film.preload = 'auto';
        film.src = track.video.replace(/\.mp4$/, '.picture.mp4');
        film.currentTime = audio.currentTime;
        joining();
        observe();
      }
      stage.focus({ preventScroll:true });
      stage.scrollIntoView({ block:'nearest', behavior:'instant' });
    });
  }

  // A catalog link may arrive while a different frame holds the song. Resolve
  // the actual recording first so a link cannot start or replace the soundtrack.
  function watchCurrent() {
    if (location.hash !== '#watch' || !stage.hidden) return;
    const audio = dock()?.getMedia?.();
    if (!audio || audio.ended) return;
    const version = new URLSearchParams(location.search).get('version');
    const current = album?.variants.find(v => v.video && matches(audio, v));
    if (current && (!version || version === current.id)) {
      watchButtons.find(button => button.dataset.watch === current.id)?.click();
    }
  }
  window.addEventListener('hashchange', watchCurrent);
  watchCurrent();

  function toggle() {
    if (!session || dock()?.getMedia?.() !== session.audio) return;
    dock().control('toggle');
    sync();
  }
  controls.addEventListener('click', toggle);
  film.addEventListener('click', toggle);
  film.addEventListener('error', () => { if (film.error) error(); });
  film.addEventListener('waiting', joining);
  for (const type of ['loadedmetadata','canplay','seeked','playing']) film.addEventListener(type, sync);
  el('closeFilm').addEventListener('click', close);
  seek.addEventListener('input', () => { dragging = true; display(+seek.value); });
  seek.addEventListener('change', () => {
    dragging = false;
    if (session && dock()?.getMedia?.() === session.audio) {
      dock().control('seek', Math.min(+seek.value, +seek.max - .1));
    }
    sync();
  });
  for (const event of ['blur','pointercancel']) seek.addEventListener(event, () => { dragging = false; });
  expand.addEventListener('click', async () => {
    if (document.fullscreenElement === stage) return document.exitFullscreen();
    if (stage.classList.contains('expanded')) return stage.classList.remove('expanded');
    try { await stage.requestFullscreen({ navigationUI:'hide' }); }
    catch { stage.classList.add('expanded'); }
  });
  stage.addEventListener('keydown', event => {
    if (event.code === 'Escape') stage.classList.remove('expanded');
    if (event.code === 'Space' && !event.target.closest('button')) {
      event.preventDefault();
      if (!event.repeat) toggle();
    }
  });
  document.addEventListener('visibilitychange', observe);
  window.addEventListener('pagehide', () => { clearInterval(timer); film.pause(); });
  window.addEventListener('pageshow', observe);
})();
