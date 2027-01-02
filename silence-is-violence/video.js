// The release player owns the soundtrack, queue and lyric clock. The muted
// picture follows that same source even when an earlier page owns the dock.
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const stage = el('cinema'), film = el('film'), watch = el('watch');
  const play = el('filmPlay'), seek = el('filmSeek'), cc = el('cc');
  const track = document.querySelector('.actions a[download$=".mp3"]').href;
  let timer, idle, dragging = false, starting = false;

  function owner() {
    let player = window.CMDUniversalPlayer;
    try { player = window.top.CMDUniversalPlayer || player; } catch {}
    const local = el('releaseAudio');
    const audio = !local.paused && local.src === track ? local : player?.getMedia?.();
    return audio?.isConnected && audio.ownerDocument.defaultView?.document === audio.ownerDocument
      && audio.src === track ? audio : null;
  }

  function controls() {
    clearTimeout(idle);
    stage.classList.remove('quiet');
    if (stage.hidden) return;
    idle = setTimeout(() => {
      if (!film.paused && !dragging) stage.classList.add('quiet');
    }, 2600);
  }

  function expanded(on) {
    stage.classList.toggle('expanded', on);
    el('expand').setAttribute('aria-label', on ? 'Exit fullscreen' : 'Enter fullscreen');
    if (on) stage.focus({preventScroll:true});
    controls();
  }

  async function fullscreen() {
    if (document.fullscreenElement === stage) return document.exitFullscreen();
    if (stage.classList.contains('expanded')) return expanded(false);
    try { await stage.requestFullscreen({navigationUI:'hide'}); }
    catch { expanded(true); } // Inline fallback for browsers without element fullscreen.
  }

  function audioOnly() {
    clearInterval(timer);
    if (document.fullscreenElement === stage) document.exitFullscreen().catch(() => {});
    stage.hidden = true;
    expanded(false);
    film.pause();
    dragging = false;
    el('listen').classList.remove('watching');
    watch.focus({preventScroll:true});
  }

  function failed() {
    if (stage.hidden) return;
    audioOnly();
    el('filmError').hidden = false;
  }

  function position(t) {
    seek.value = t;
    const stamp = Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
    el('filmTime').textContent = stamp;
    seek.setAttribute('aria-valuetext', stamp + ' of ' + el('releaseDuration').textContent);
  }

  function sync() {
    if (stage.hidden || document.hidden) return;
    const audio = owner();
    if (!audio || audio.ended) return audioOnly();
    if (!dragging) position(audio.currentTime);
    play.setAttribute('aria-pressed', String(!audio.paused));
    play.setAttribute('aria-label', audio.paused ? 'Play' : 'Pause');
    const caption = cc.getAttribute('aria-pressed') === 'true'
      ? document.querySelector('#releaseLyrics [aria-current="true"]')?.textContent : '';
    el('captions').hidden = !caption;
    if (caption && el('captions').textContent !== caption) el('captions').textContent = caption;

    // Snap on jumps. Ease small clock drift without repeated decoder seeks.
    if (film.readyState >= 1 && !film.seeking) {
      const lag = audio.currentTime - film.currentTime;
      const jump = Math.abs(lag) > (audio.paused ? .045 : .22);
      if (jump) film.currentTime = Math.min(audio.currentTime, film.duration);
      const offset = jump || Math.abs(lag) < .035 ? 0 : Math.max(-.24, Math.min(.24, lag * 2.5));
      film.playbackRate = Math.max(.25, audio.playbackRate + offset);
    }
    if (audio.paused || audio.seeking || audio.readyState < 3) {
      film.pause();
      stage.classList.remove('quiet');
    } else if (film.paused && !starting && !film.ended) {
      starting = true;
      film.play().catch(error => { if (error.name !== 'AbortError') failed(); })
        .finally(() => { starting = false; });
    }
  }

  function observe() {
    clearInterval(timer);
    if (document.hidden || stage.hidden) return film.pause();
    timer = setInterval(sync, 100);
    sync();
    controls();
  }

  watch.hidden = false;
  watch.addEventListener('click', () => {
    el('filmError').hidden = true;
    // Reveal first so the shared dock recognizes the current release on a version link.
    stage.hidden = false;
    el('listen').classList.add('watching');
    film.muted = true;
    film.preload = 'auto';
    if (!film.src || film.error) film.src = film.dataset.src;
    const audio = owner();
    if (!audio || audio.ended) el('releasePlay').click();
    stage.focus({preventScroll:true});
    stage.scrollIntoView({block:'nearest', behavior:'instant'});
    observe();
  });
  function watchCurrent() {
    const audio = owner();
    if (location.hash === '#watch' && stage.hidden && audio && !audio.ended) watch.click();
  }
  window.addEventListener('hashchange', watchCurrent);
  watchCurrent();

  function toggle() {
    el('releasePlay').click();
    sync();
    controls();
  }
  el('audioOnly').addEventListener('click', audioOnly);
  // The jump buttons already seek the shared recording. Bring the matching
  // scene back into view only if the visitor is watching the film.
  document.querySelectorAll('[data-cue]').forEach(button => button.addEventListener('click', () => {
    if (stage.hidden) return;
    sync();
    stage.focus({preventScroll:true});
    stage.scrollIntoView({block:'nearest', behavior:'instant'});
  }));
  play.addEventListener('click', toggle);
  film.addEventListener('click', () => {
    if (stage.classList.contains('quiet') && matchMedia('(pointer:coarse)').matches) controls();
    else toggle();
  });
  seek.addEventListener('input', () => { dragging = true; position(+seek.value); });
  seek.addEventListener('change', () => {
    dragging = false;
    const audio = owner();
    if (audio) audio.currentTime = Math.min(+seek.value, +seek.max - .1);
    sync();
    controls();
  });
  for (const name of ['pointercancel','blur']) seek.addEventListener(name, () => { dragging = false; });
  cc.addEventListener('click', () => {
    cc.setAttribute('aria-pressed', String(cc.getAttribute('aria-pressed') !== 'true'));
    sync();
  });
  el('expand').addEventListener('click', fullscreen);
  document.addEventListener('fullscreenchange', () => expanded(document.fullscreenElement === stage));
  stage.addEventListener('keydown', event => {
    controls();
    if (event.code === 'Space' && !event.target.closest('button,input')) {
      event.preventDefault();
      if (!event.repeat) toggle();
    } else if (event.key === 'Escape' && stage.classList.contains('expanded')) {
      expanded(false);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const audio = owner();
      if (audio) audio.currentTime = Math.max(0, Math.min(+seek.max - .1, audio.currentTime + (event.key === 'ArrowLeft' ? -5 : 5)));
      sync();
    }
  });
  for (const name of ['pointermove','focusin','click']) stage.addEventListener(name, controls);
  film.addEventListener('error', failed);
  film.addEventListener('loadedmetadata', sync);
  film.addEventListener('playing', controls);
  window.addEventListener('pagehide', () => { clearInterval(timer); clearTimeout(idle); film.pause(); });
  window.addEventListener('pageshow', observe);
  document.addEventListener('visibilitychange', observe);
})();
