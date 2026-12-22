// The existing player owns the only soundtrack. Attach a silent picture to
// that exact recording, including when the dock lives in the parent frame.
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const album = window.CMD_SONGS?.find(song => song.id === document.body.dataset.songId);
  const stage = el('cinema'), film = el('film'), seek = el('filmSeek');
  const controls = el('toggleFilm'), expand = el('expand');
  const buttons = [...document.querySelectorAll('[data-watch]')];
  const songButtons = [...document.querySelectorAll('[data-cut]')];
  let watching, trigger, timer, dragging = false, starting = false;
  const absolute = path => new URL(path, location.origin).href;

  function soundtrack() {
    let player = window.CMDUniversalPlayer;
    try { player = window.top.CMDUniversalPlayer || player; } catch {}
    const local = el('releaseAudio');
    return [player?.getMedia?.(), local].find(a => a?.isConnected && a.src === absolute(watching.audio));
  }

  function close() {
    clearInterval(timer);
    if (document.fullscreenElement === stage) document.exitFullscreen().catch(() => {});
    stage.classList.remove('expanded');
    stage.hidden = true;
    el('filmTitle').textContent = '';
    dragging = false;
    film.pause();
    film.removeAttribute('src');
    film.load();
    if (stage.contains(document.activeElement)) trigger?.focus({ preventScroll:true });
    watching = null;
  }

  function error() {
    if (!watching) return;
    close();
    el('filmError').hidden = false;
  }

  function display(t) {
    seek.value = t;
    el('filmTime').textContent = Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  }

  function sync() {
    if (!watching || document.hidden) return;
    const a = soundtrack();
    if (!a || a.ended) return close();
    if (!dragging) display(a.currentTime);
    controls.textContent = a.paused ? '▶︎' : '❚❚';
    controls.setAttribute('aria-label', a.paused ? 'Play video' : 'Pause video');
    if (film.readyState >= 1 && !film.seeking) {
      const lag = a.currentTime - film.currentTime;
      // Seek on a jump. Correct small drift without repeated decoder resets.
      const jump = Math.abs(lag) > (a.paused ? .045 : .23);
      if (jump) film.currentTime = Math.min(a.currentTime, film.duration);
      const correction = jump || Math.abs(lag) < .035 ? 0 : Math.max(-.2, Math.min(.2, lag * 2));
      film.playbackRate = Math.max(.25, a.playbackRate + correction);
    }
    if (a.paused || (a.readyState < 3 && film.readyState >= 2)) film.pause();
    else if (film.paused && !starting && !film.ended) {
      starting = true;
      film.play().catch(e => { if (e.name !== 'AbortError') error(); })
        .finally(() => { starting = false; });
    }
  }

  function observe() {
    clearInterval(timer);
    if (!watching || document.hidden) return film.pause();
    timer = setInterval(sync, 100);
    sync();
  }

  for (const button of buttons) {
    const track = album?.variants.find(v => v.id === button.dataset.watch);
    const play = songButtons.find(b => b.dataset.cut === track?.id);
    if (!play || !track?.video) { button.disabled = true; continue; }
    button.addEventListener('click', () => {
      watching = track;
      trigger = button;
      el('filmError').hidden = true;
      el('filmTitle').textContent = track.label;
      stage.hidden = false;
      film.muted = true;
      film.poster = track.poster;
      film.setAttribute('aria-label', track.label + ' music video');
      if (film.src !== absolute(track.video) || film.error) film.src = track.video;
      seek.max = track.duration;
      if (soundtrack()?.paused !== false) play.click();
      stage.focus({ preventScroll:true });
      stage.scrollIntoView({ block:'nearest', behavior:'instant' });
      observe();
    });
  }

  function toggle() {
    if (!watching) return;
    songButtons.find(button => button.dataset.cut === watching.id)?.click();
    sync();
  }
  controls.addEventListener('click', toggle);
  film.addEventListener('click', toggle);
  film.addEventListener('error', error);
  film.addEventListener('loadedmetadata', sync);
  el('closeFilm').addEventListener('click', close);
  seek.addEventListener('input', () => { dragging = true; display(+seek.value); });
  seek.addEventListener('change', () => {
    dragging = false;
    const a = soundtrack();
    if (a) a.currentTime = Math.min(+seek.value, +seek.max - .1);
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
