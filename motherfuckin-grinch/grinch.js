// The site dock is the only audio source. The silent picture follows that
// recording, even when the player lives in another same-origin frame.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const all = selector => [...document.querySelectorAll(selector)];
  const art = byId('releasePlay'), watch = byId('watch'), stage = byId('cinema');
  const film = byId('film'), caption = byId('captions'), cc = byId('cc');
  const line = byId('line'), quote = line.textContent;
  const track = document.querySelector('.tools a[download]').href;
  const cues = all('[data-at]'), toggles = all('.toggle'), sliders = all('.scrub');
  const duration = Number(sliders[0].max);
  const stamp = s => Math.floor(s/60) + ':' + String(Math.floor(s%60)).padStart(2,'0');
  let current, dragging = false, timer, hideTimer, starting = false;
  function dock() {
    try { return window.top.CMDUniversalPlayer || window.CMDUniversalPlayer; }
    catch { return window.CMDUniversalPlayer; }
  }
  function owner() {
    const local = byId('releaseAudio');
    const media = !local.paused && local.src === track ? local : dock()?.getMedia?.();
    return media?.isConnected && media.ownerDocument.defaultView?.document === media.ownerDocument
      && media.src === track ? media : null;
  }
  function setPosition(t) {
    sliders.forEach(slider => {
      slider.value = t;
      slider.setAttribute('aria-valuetext', stamp(t) + ' of 2:41');
    });
    all('.clock').forEach(el => { el.textContent = stamp(t); });
    byId('progress').setAttribute('width', 464 * Math.min(1,t/duration));
  }
  function expanded(on) {
    stage.classList.toggle('expanded', on);
    byId('expand').setAttribute('aria-label', on ? 'Exit fullscreen' : 'Enter fullscreen');
    controls();
  }
  function minimise() {
    if (document.fullscreenElement === stage) document.exitFullscreen().catch(() => {});
    expanded(false);
  }
  function changeMode(on) {
    stage.hidden = !on;
    art.hidden = on;
    document.body.classList.toggle('watching', on);
    watch.querySelector('span').textContent = on ? 'Back to song' : 'Watch video';
    watch.setAttribute('aria-expanded', String(on));
    if (!on) {
      film.pause();
      minimise();
    } else {
      byId('error').hidden = true;
      film.muted = true;
      film.preload = 'auto';
      if (!film.src || film.error) film.src = film.dataset.src;
      controls();
    }
  }
  function failed() {
    if (stage.hidden) return;
    changeMode(false);
    byId('error').hidden = false;
  }
  // Recheck on seeks, stalls, tab changes and the dock's next/previous actions.
  function syncVideo(media) {
    if (stage.hidden) return;
    if (!media || media.ended) { changeMode(false); return; }
    if (film.readyState >= 1 && !film.seeking) {
      // Catch up gently after decoding. Repeated hard seeks can stall a slow phone.
      const lag = media.currentTime - film.currentTime;
      const rate = media.playbackRate;
      if (Math.abs(lag) > (media.paused ? .05 : .2)) {
        film.currentTime = Math.min(media.currentTime, film.duration);
        film.playbackRate = rate;
      } else {
        const offset = Math.abs(lag) < .035 ? 0 : Math.max(-.18, Math.min(.18, lag * 1.8));
        film.playbackRate = Math.max(.25, rate + offset);
      }
    }
    if (media.paused || media.seeking || media.readyState < 3) {
      if (!film.paused) film.pause();
      stage.classList.remove('quiet');
    } else if (film.paused && !starting && !film.ended) {
      starting = true;
      film.play().catch(e => { if (e.name !== 'AbortError') failed(); })
        .finally(() => { starting = false; });
    }
  }
  function render() {
    const media = owner();
    const t = media?.currentTime || 0;
    const playing = Boolean(media && !media.paused && !media.ended);
    const label = playing ? 'Pause' : 'Play song';
    for (const key of toggles) {
      key.setAttribute('aria-pressed', String(playing));
      key.setAttribute('aria-label', label);
    }
    byId('play').querySelector('span').textContent = label;
    const status = byId('releaseStatus');
    status.classList.toggle('sr', /^(Playing|Paused|Tap the artwork|Another song)/.test(status.textContent));
    if (!dragging) setPosition(t);
    const cue = media && !media.ended ? cues.findLast(el => Number(el.dataset.at) <= t) : null;
    if (cue !== current) {
      current?.removeAttribute('aria-current');
      current = cue;
      current?.setAttribute('aria-current','true');
      line.textContent = current?.textContent || quote;
      caption.textContent = current?.textContent || '';
    }
    caption.hidden = !current || cc.getAttribute('aria-pressed') !== 'true';
    syncVideo(media);
  }
  function jump(t, play = true) {
    const media = owner();
    if (!media) art.click();
    else if (play && media.paused) dock().control('play');
    const target = owner();
    if (target && t != null) target.currentTime = Math.min(t,duration - .1);
    render();
  }
  function watchFrom(t) {
    changeMode(true);
    // Scene shortcuts request a new position. Watch only changes the view.
    jump(t, t != null || owner()?.ended);
    byId('listen').scrollIntoView({block:'start'});
  }
  function controls() {
    stage.classList.remove('quiet');
    clearTimeout(hideTimer);
    if (!stage.hidden) hideTimer = setTimeout(() => {
      if (!film.paused && !dragging) stage.classList.add('quiet');
    }, 3000);
  }
  watch.addEventListener('click', () => stage.hidden ? watchFrom() : changeMode(false));
  function watchCurrent() {
    const audio = owner();
    if (location.hash === '#watch' && stage.hidden && audio && !audio.ended) watchFrom();
  }
  window.addEventListener('hashchange', watchCurrent);
  watchCurrent();
  toggles.forEach(button => button.addEventListener('click', () => { art.click(); render(); controls(); }));
  cues.forEach(button => button.addEventListener('click', () => jump(Number(button.dataset.at))));
  all('[data-scene]').forEach(button => button.addEventListener('click', () => watchFrom(Number(button.dataset.scene))));
  for (const slider of sliders) {
    slider.addEventListener('input', () => { dragging = true; setPosition(+slider.value); });
    slider.addEventListener('change', () => { dragging = false; jump(+slider.value, false); controls(); });
    slider.addEventListener('pointercancel', () => { dragging = false; render(); });
    slider.addEventListener('blur', () => { dragging = false; });
  }
  cc.addEventListener('click', () => {
    cc.setAttribute('aria-pressed', String(cc.getAttribute('aria-pressed') !== 'true'));
    render();
  });
  stage.addEventListener('pointermove', controls);
  stage.addEventListener('click', controls);
  byId('screen').addEventListener('click', () => {
    if (!stage.classList.contains('quiet')) { art.click(); render(); }
  });
  byId('expand').addEventListener('click', async () => {
    if (stage.classList.contains('expanded')) return minimise();
    try { await stage.requestFullscreen({navigationUI:'hide'}); }
    catch { expanded(true); } // Fill the viewport on browsers without element fullscreen.
  });
  document.addEventListener('fullscreenchange', () => expanded(document.fullscreenElement === stage));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && stage.classList.contains('expanded')) minimise();
    if (event.code === 'Space' && !stage.hidden && event.target === document.body) {
      event.preventDefault();
      if (!event.repeat) byId('play').click();
    }
  });
  film.addEventListener('error', failed);
  film.addEventListener('loadedmetadata', render);
  function observe() {
    clearInterval(timer);
    if (document.hidden) { film.pause(); return; }
    render();
    timer = setInterval(render, 140);
  }
  window.addEventListener('pagehide', () => { clearInterval(timer); clearTimeout(hideTimer); film.pause(); });
  window.addEventListener('pageshow', observe);
  document.addEventListener('visibilitychange', observe);
  observe();
})();
