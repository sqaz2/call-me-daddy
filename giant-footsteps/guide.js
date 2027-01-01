(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const songId = document.body.dataset.songId;
  const song = window.CMD_SONGS?.find(item => item.id === songId);
  const words = byId('songWords'), copy = byId('copySong');
  words.textContent = window.CMDSongLyrics?.lyrics(songId) || song?.variants?.[0].lyricText || '';
  copy.hidden = !words.textContent;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(words.textContent);
      copy.textContent = 'Lyrics copied';
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(words);
      copy.textContent = 'Select Copy on your device';
    }
    setTimeout(() => { copy.textContent = 'Copy lyrics'; }, 2500);
  });
  byId('showWords').addEventListener('click', () => { byId('lyrics').open = true; });
  if (location.hash === '#lyrics') byId('lyrics').open = true;

  // The guide and session share a timeline, but the guide has its own quieter vocal.
  const guide = byId('guide');
  const dock = () => {
    try { return window.top.CMDUniversalPlayer || window.CMDUniversalPlayer; }
    catch { return window.CMDUniversalPlayer; }
  };
  const ours = media => song && media && (media.currentSrc || media.src) === new URL(song.audio, location.href).href;
  const pauseMusic = () => {
    const player = dock(), audio = player?.getMedia();
    if (!audio || audio === guide || audio.paused) return;
    if (ours(audio) && !audio.ended) guide.currentTime = audio.currentTime;
    player.control('pause');
  };
  const handBack = () => {
    guide.pause();
    const player = dock();
    if (ours(player?.getMedia())) player.control('seek', guide.ended ? 0 : guide.currentTime);
  };
  byId('showGuide').addEventListener('click', () => {
    pauseMusic();
    guide.play().catch(() => guide.focus());
  });
  guide.addEventListener('play', pauseMusic);
  byId('releasePlay').addEventListener('click', () => {
    if (!guide.paused) handBack();
  }, true);
  guide.addEventListener('pause', () => {
    const player = dock(), audio = player?.getMedia();
    if (audio?.paused && ours(audio) && !guide.ended) player.control('seek', guide.currentTime);
  });
  // A retained dock may live in the parent document.
  const stopGuide = event => { if (event.target !== guide && !guide.paused) guide.pause(); };
  document.addEventListener('play', stopGuide, true);
  let parentDoc;
  try { if (window.top !== window) parentDoc = window.top.document; } catch {}
  const attach = () => parentDoc?.addEventListener('play', stopGuide, true);
  attach();
  window.addEventListener('pageshow', attach);
  window.addEventListener('pagehide', () => {
    guide.pause();
    parentDoc?.removeEventListener('play', stopGuide, true);
  });
})();
