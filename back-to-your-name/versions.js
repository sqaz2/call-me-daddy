// The shared player owns playback, also when this page is a guest in the site browser.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const audio = byId('releaseAudio');
  const play = byId('releasePlay');
  const playKey = byId('toggleSong');
  playKey.addEventListener('click', () => play.click());
  const variants = window.CMD_SONGS.find(s => s.id === 'back-to-your-name').variants;
  const download = byId('versionDownload');
  let trackUrl = download.href, activeId = null;
  const seek = byId('seek');
  const quote = byId('line');
  const opening = quote.innerHTML;
  const status = byId('releaseStatus');
  const title = byId('title').textContent.trim();
  const breaks = (byId('releaseLyrics').dataset.breaks || '45.82 120.65 163.115').split(' ').map(Number);
  const times = [...document.querySelectorAll('#releaseLyrics [data-at]')].map(button =>
    ({at: Number(button.dataset.at), button, text: button.textContent})
  );
  // Return to the dedication between sung sections.
  for (const at of breaks) times.push({at});
  times.sort((a, b) => a.at - b.at);
  function player() {
    try {
      return window.top.CMDUniversalPlayer || window.CMDUniversalPlayer;
    } catch {
      return window.CMDUniversalPlayer;
    }
  }
  function owner() {
    const media = player()?.getMedia?.();
    if (media?.isConnected && media.src === trackUrl) return media;
    return audio.src === trackUrl && !media ? audio : null;
  }
  const stamp = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
  let current, timer, dragging = false;
  function showPosition(seconds) {
    seek.value = seconds;
    seek.setAttribute('aria-valuetext', stamp(seconds) + ' of ' + byId('releaseDuration').textContent);
    byId('elapsed').textContent = stamp(seconds);
    byId('progress').setAttribute('width', Math.min(384, 384 * seconds / Number(seek.max)));
  }
  function render() {
    const selected = document.querySelector('[data-cut][aria-pressed="true"]')?.dataset.cut || document.body.dataset.defaultVersion;
    const variant = variants.find(v => v.id === selected) || variants[0];
    if (activeId !== variant.id) {
      activeId = variant.id;
      download.href = variant.audio;
      download.download = variant.audio.split('/').pop();
      trackUrl = download.href;
      seek.max = variant.duration;
      byId('releaseDuration').textContent = stamp(Math.round(variant.duration));
      byId('originalStory').hidden = activeId !== 'main';
      byId('lyraStory').hidden = activeId !== 'lyra';
      byId('wordsHelp').textContent = activeId === 'main' ? 'Tap a line to hear it in the original recording.' : 'These are the original lyrics. Choose MusicSubject vocals to jump to a line.';
      times.forEach(cue => { if(cue.button) cue.button.disabled = activeId !== 'main'; });
      current?.button?.removeAttribute('aria-current');
      current = undefined;
      quote.innerHTML = opening;
      const share = byId('releaseShare');
      if (share) share.dataset.shareUrl = new URL(variant.shareUrl, location.origin).href;
    }
    const media = owner();
    const seconds = media?.currentTime || 0;
    const playing = media && !media.paused && !media.ended;
    playKey.setAttribute('aria-pressed', String(Boolean(playing)));
    playKey.setAttribute('aria-label', (playing ? 'Pause' : 'Play') + ' ' + title);
    status.classList.toggle('sr', /^(Tap the artwork|Playing|Paused)/.test(status.textContent));
    if (!dragging) showPosition(seconds);
    const cue = activeId === 'main' && media && !media.ended ? times.findLast(row => row.at <= seconds) : undefined;
    if (current === cue) return;
    current?.button?.removeAttribute('aria-current');
    current = cue;
    cue?.button?.setAttribute('aria-current', 'true');
    if (cue?.button) quote.textContent = cue.text;
    else quote.innerHTML = opening;
  }
  // Request a cue on the existing source. For a cold start use the same tap to play.
  function jump(seconds, start) {
    let media = owner();
    if (!media) {
      play.click();
      media = owner() || audio;
    } else if (start && media.paused) {
      player().control('play');
    }
    if (media.src !== trackUrl) return;
    media.currentTime = Math.min(seconds, Number(seek.max) - .1);
    render();
  }
  times.forEach(cue => cue.button?.addEventListener('click', () => jump(cue.at, true)));
  document.querySelectorAll('[data-cue]').forEach(button => {
    const target = byId(button.dataset.cue);
    button.addEventListener('click', () => { if(activeId === 'main') target.click(); });
  });
  seek.addEventListener('input', () => { dragging = true; showPosition(+seek.value); });
  seek.addEventListener('change', () => { dragging = false; jump(+seek.value, false); });
  seek.addEventListener('pointercancel', () => { dragging = false; render(); });
  seek.addEventListener('blur', () => { dragging = false; });
  function observe() {
    window.clearInterval(timer);
    if (!document.hidden) {
      render();
      timer = window.setInterval(render, 160);
    }
  }
  window.addEventListener('pagehide', () => window.clearInterval(timer));
  window.addEventListener('pageshow', observe);
  document.addEventListener('visibilitychange', observe);
  observe();
})();
