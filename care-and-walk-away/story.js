(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const words = byId('songWords'), lyrics = byId('lyricsToggle');
  words.textContent = window.CMDSongLyrics?.lyrics(document.body.dataset.songId) || '';
  lyrics.hidden = !words.textContent;
  lyrics.addEventListener('click', () => {
    words.hidden = !words.hidden;
    lyrics.setAttribute('aria-expanded', String(!words.hidden));
  });

  const dialog = byId('setupDialog'), clip = byId('setupVideo'), link = byId('clipLink');
  const dock = () => {
    try { return window.top.CMDUniversalPlayer || window.CMDUniversalPlayer; }
    catch { return window.CMDUniversalPlayer; }
  };
  // Warm the same element that the shared controller will own. Never play
  // automatically, fetch the video, or compete with a retained song.
  const audio = byId('releaseAudio');
  const song = window.CMD_SONGS?.find(s => s.id === document.body.dataset.songId);
  if (song?.audio && !navigator.connection?.saveData && !dock()?.getMedia() && !audio.src) {
    audio.preload = 'metadata';
    audio.src = song.audio;
  }
  let preview, prior, original, resume = false;
  const pauseSong = () => {
    const player = dock(), media = player?.getMedia();
    if (media && media !== clip && !media.paused) player.control('pause');
    if (!byId('releaseAudio').paused) byId('releaseAudio').pause();
  };
  byId('watchSetup').addEventListener('click', () => {
    if (dialog.open) return;
    const player = dock();
    prior = player?.getActive();
    original = player?.getMedia();
    resume = !!original && !original.paused && !original.ended;
    pauseSong();
    clip.src = link.href;
    // The phone clip is separate from both the track and the radio queue.
    preview = window.CMDUniversalPlayer?.connect({
      id:'care-studio', media:clip, followPages:false,
      track:{title:'My studio setup',artist:'Call Me Daddy',audio:clip.src,cover:clip.poster,
        experience:'/care-and-walk-away/#studio',shareUrl:'/care-and-walk-away/#studio'}
    });
    dialog.showModal();
    clip.play().catch(() => { /* Playback can still start from the native controls. */ });
  });
  clip.addEventListener('play',pauseSong);
  const finish = () => {
    const player = dock(), active = player?.getMedia();
    const stillOurs = active === clip || active === original;
    clip.pause();
    preview?.destroy();
    preview = null;
    clip.removeAttribute('src');
    clip.load();
    if (stillOurs && prior && original?.isConnected && original.ownerDocument.defaultView) {
      prior.activate();
      if (resume && player.getMedia() === original) player.control('play');
    }
    if (player?.getMedia() === clip) player.dismiss();
    prior = original = null;
    resume = false;
  };
  dialog.addEventListener('close',finish);
  byId('closeSetup').addEventListener('click',() => dialog.close());
  dialog.addEventListener('click',event => { if (event.target === dialog) dialog.close(); });
  link.addEventListener('click',() => { resume = false; clip.pause(); });
  window.addEventListener('pagehide',() => {
    resume = false;
    if (dialog.open) { clip.pause(); dialog.close(); }
  });
})();
