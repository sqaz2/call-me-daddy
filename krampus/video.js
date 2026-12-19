// The site's Buddy Mix remains the only sound source. The video follows
// the live audio element, including when the site dock owns it in a parent.
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const stage = el('cinema'), film = el('film'), watch = el('watch');
  const play = el('filmPlay'), seek = el('filmSeek'), cc = el('cc');
  const track = document.querySelector('.actions a[download]').href;
  let timer, idle, starting = false, dragging = false;

  function owner() {
    let player = window.CMDUniversalPlayer;
    try { player = window.top.CMDUniversalPlayer || player; } catch {}
    const local = el('releaseAudio');
    const audio = !local.paused && local.src === track ? local : player?.getMedia?.() || local;
    return audio?.isConnected && audio.src === track ? audio : null;
  }
  function controls() {
    stage.classList.remove('quiet');
    clearTimeout(idle);
    idle = setTimeout(() => {
      if (!film.paused && !dragging) stage.classList.add('quiet');
    }, 2800);
  }
  function expanded(on) {
    stage.classList.toggle('expanded', on);
    el('expand').setAttribute('aria-label', on ? 'Exit fullscreen' : 'Enter fullscreen');
    controls();
  }
  function minimise() {
    if (document.fullscreenElement === stage) document.exitFullscreen().catch(() => {});
    expanded(false);
  }
  function close() {
    clearInterval(timer);
    film.pause();
    minimise();
    clearTimeout(idle);
    stage.hidden = true;
    el('cover').hidden = false;
    el('listen').classList.remove('watching');
    watch.focus({preventScroll:true});
  }
  function failed() {
    if (stage.hidden) return;
    close();
    el('filmError').hidden = false;
  }
  function position(t) {
    seek.value = t;
    const stamp = Math.floor(t/60) + ':' + String(Math.floor(t%60)).padStart(2, '0');
    el('filmTime').textContent = stamp;
    seek.setAttribute('aria-valuetext', stamp + ' of ' + el('releaseDuration').textContent);
  }
  function sync() {
    if (stage.hidden || document.hidden) return;
    const audio = owner();
    if (!audio || audio.ended) return close();
    if (!dragging) position(audio.currentTime);
    play.setAttribute('aria-pressed', String(!audio.paused));
    play.setAttribute('aria-label', audio.paused ? 'Play' : 'Pause');
    const lyric = document.querySelector('#releaseLyrics [aria-current="true"]');
    el('captions').hidden = !lyric || cc.getAttribute('aria-pressed') !== 'true';
    if (lyric) el('captions').textContent = lyric.textContent;

    // Seek on jumps. Correct small decoder drift without constantly seeking.
    if (film.readyState >= 1 && !film.seeking) {
      const lag = audio.currentTime - film.currentTime;
      const rate = audio.playbackRate;
      if (Math.abs(lag) > (audio.paused ? .044 : .24)) {
        film.currentTime = Math.min(audio.currentTime, film.duration);
        film.playbackRate = rate;
      } else {
        const offset = Math.abs(lag) < .035 ? 0 : Math.max(-.30, Math.min(.30, lag * 2.8));
        film.playbackRate = Math.max(.25, rate + offset);
      }
    }
    if (audio.paused || (audio.readyState < 3 && film.readyState >= 2)) {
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
  function open() {
    el('filmError').hidden = true;
    el('cover').hidden = true;
    el('listen').classList.add('watching');
    stage.hidden = false;
    film.muted = true;
    if (!film.src || film.error) film.src = film.dataset.src;
    stage.focus({preventScroll:true});
    stage.scrollIntoView({block:'nearest', behavior:'instant'});
    observe();
  }
  function toggle() {
    el('releasePlay').click();
    sync();
    controls();
  }
  // This release has one version. On shared URLs the dock would otherwise
  // open /krampus/ in a fresh frame over the video as soon as audio starts.
  document.addEventListener('click', event => {
    if (!event.target.closest('#watch,[data-cue]')) return;
    try {
      const host = window.top;
      if (host.location.pathname === '/krampus/' && host.location.search) {
        host.history.replaceState(host.history.state, '', '/krampus/' + host.location.hash);
      }
    } catch {} // An external embedding page controls its own URL.
  }, true);
  watch.hidden = false;
  watch.addEventListener('click', () => {
    if (owner()?.paused !== false) el('releasePlay').click();
    open();
  });
  // lives.js has already attached the three lyric jumps to the shared player.
  document.querySelectorAll('[data-cue]').forEach(button => button.addEventListener('click', open));
  el('audioOnly').addEventListener('click', close);
  play.addEventListener('click', toggle);
  film.addEventListener('click', () => {
    if (!stage.classList.contains('quiet')) toggle();
    controls();
  });
  seek.addEventListener('input', () => { dragging = true; position(+seek.value); });
  seek.addEventListener('change', () => {
    dragging = false;
    const audio = owner();
    if (audio) audio.currentTime = Math.min(+seek.value, +seek.max - .1);
    sync();
    controls();
  });
  seek.addEventListener('pointercancel', () => { dragging = false; });
  seek.addEventListener('blur', () => { dragging = false; });
  cc.addEventListener('click', () => {
    cc.setAttribute('aria-pressed', String(cc.getAttribute('aria-pressed') !== 'true'));
    sync();
  });
  el('expand').addEventListener('click', async () => {
    if (stage.classList.contains('expanded')) return minimise();
    try { await stage.requestFullscreen({navigationUI:'hide'}); }
    catch { expanded(true); }
  });
  document.addEventListener('fullscreenchange', () => expanded(document.fullscreenElement === stage));
  stage.addEventListener('keydown', event => {
    controls();
    if (event.key === 'Escape' && stage.classList.contains('expanded')) minimise();
    if (event.code === 'Space' && event.target !== seek) {
      event.preventDefault();
      if (!event.repeat) toggle();
    }
  });
  for (const name of ['pointermove','focusin','click']) stage.addEventListener(name, controls);
  film.addEventListener('error', failed);
  film.addEventListener('loadedmetadata', sync);
  window.addEventListener('pagehide', () => { clearInterval(timer); clearTimeout(idle); film.pause(); });
  window.addEventListener('pageshow', observe);
  document.addEventListener('visibilitychange', observe);
})();
