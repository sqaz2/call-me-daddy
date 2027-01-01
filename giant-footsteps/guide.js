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
  let previous, previousAudio;
  const pauseMusic = () => {
    const player = dock(), audio = player?.getMedia();
    if (!audio || audio === guide) return;
    previous = player.getActive();
    previousAudio = audio;
    if (!audio.paused) {
      if (ours(audio) && !audio.ended) guide.currentTime = audio.currentTime;
      player.control('pause');
    }
  };
  byId('showGuide').addEventListener('click', () => {
    pauseMusic();
    guide.play().catch(() => guide.focus());
  });
  // Register the guide without activating it. Otherwise the generic video
  // handler takes over as an unknown song before the old position can be read.
  guide.addEventListener('play', () => {
    pauseMusic();
    byId('releaseStatus').hidden = true;
    byId('guideStatus').hidden = false;
  });
  guide.addEventListener('pause', () => {
    byId('releaseStatus').hidden = false;
    byId('guideStatus').hidden = true;
  });
  if (song) window.CMDUniversalPlayer?.connect({
    id:'giant-footsteps-guide', media:guide, followPages:false,
    track:{title:song.title, artist:song.artist, cover:song.cover, audio:guide.src,
      variantLabel:'Record-along video', experience:'/giant-footsteps/#watch',
      shareUrl:'/giant-footsteps/#watch'}
  });
  byId('releasePlay').addEventListener('click', () => {
    if (guide.paused && dock()?.getMedia() !== guide) return;
    const position = guide.ended ? 0 : guide.currentTime;
    guide.pause();
    if (previousAudio?.isConnected && ours(previousAudio)) previous?.activate();
    previous = previousAudio = null;
    if (ours(dock()?.getMedia())) {
      dock().control('seek', position);
    } else {
      const audio = byId('releaseAudio');
      audio.addEventListener('playing', () => {
        if (ours(audio)) audio.currentTime = position;
      }, {once:true});
    }
  }, true);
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
