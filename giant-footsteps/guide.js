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

  const guide = byId('guide'), film = byId('film'), cover = byId('releasePlay');
  const showSong = byId('showSong'), showVideo = byId('showVideo');
  const practice = byId('showGuide'), back = byId('returnToMix');
  const dock = () => {
    try { return window.top.CMDUniversalPlayer || window.CMDUniversalPlayer; }
    catch { return window.CMDUniversalPlayer; }
  };
  const ours = media => media?.isConnected && media.ownerDocument.defaultView?.document === media.ownerDocument
    && song && (media.src || media.currentSrc) === new URL(song.audio, location.href).href;
  const session = () => {
    const media = dock()?.getMedia();
    return ours(media) ? media : null;
  };
  function status(text = '') {
    byId('filmStatus').textContent = text;
    byId('filmStatus').hidden = !text;
    byId('guideStatus').hidden = !practice.hidden;
    byId('releaseStatus').hidden = !!text || practice.hidden;
  }

  // The dock owns transport, even when the song lives in a different frame.
  // This picture has no controls or dock adapter. Only its clock can be moved.
  let source = null, events, joining = false;
  function follow(audio) {
    events?.abort();
    source = audio;
    if (!audio) return;
    events = new AbortController();
    for (const type of ['playing','pause','seeking','seeked','waiting','ratechange','timeupdate','ended','emptied']) {
      audio.addEventListener(type, sync, {signal:events.signal});
    }
  }
  function sync() {
    if (film.hidden || document.hidden) return film.pause();
    const audio = session();
    if (!audio || audio.ended) {
      if (source) setView(false);
      return;
    }
    if (audio !== source) follow(audio);
    if (!film.src) {
      film.defaultMuted = film.muted = true;
      film.preload = 'auto';
      film.src = guide.src;
      film.currentTime = audio.currentTime;
    }
    const running = !audio.paused && !audio.seeking && audio.readyState >= 3;
    if (!running && !film.paused) film.pause();
    if (audio.seeking || film.seeking) return;
    if (film.readyState >= 1) {
      const delta = audio.currentTime - film.currentTime;
      if (Math.abs(delta) > (running ? .18 : .04)) {
        film.currentTime = Math.min(audio.currentTime, film.duration);
      } else {
        const nudge = running && Math.abs(delta) > .025 ? Math.max(-.08, Math.min(.08, delta)) : 0;
        film.playbackRate = Math.max(.25, audio.playbackRate + nudge);
      }
    }
    if (running && film.paused && !film.ended && !joining) {
      joining = true;
      film.play().catch(error => {
        if (!film.hidden && error.name !== 'AbortError') pictureError();
      }).finally(() => { joining = false; });
    }
  }
  function setView(video) {
    showSong.setAttribute('aria-pressed', String(!video));
    showVideo.setAttribute('aria-pressed', String(video));
    byId('releaseCover').hidden = video;
    film.hidden = !video;
    if (!video) {
      film.pause();
      follow(null);
    }
    status(video && !session() ? 'Tap the video to play the full mix.' : '');
    if (video) sync();
  }
  function pictureError() {
    if (film.hidden) return;
    setView(false);
    film.removeAttribute('src');
    film.load();
    status('Video unavailable. Tap Video to try again.');
  }
  for (const type of ['loadedmetadata','canplay','seeked','playing']) film.addEventListener(type, sync);
  film.addEventListener('error', pictureError);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', () => { follow(null); film.pause(); });
  window.addEventListener('pageshow', sync);
  showSong.addEventListener('click', () => {
    setView(false);
    if (practice.hidden) cover.click();
  });
  showVideo.addEventListener('click', () => {
    if (!session()) cover.click();
    setView(true);
  });

  // Catalog Watch links can arrive while a parent owns a paused song.
  // A fresh link previews the video without starting or interrupting audio.
  function route() {
    if (location.hash === '#watch') setView(true);
  }
  window.addEventListener('hashchange', route);
  route();

  // Only an explicit Sing along request uses the quieter soundtrack.
  let previous, previousAudio;
  function showPractice(on) {
    practice.hidden = on;
    guide.hidden = back.hidden = !on;
    status();
  }
  practice.addEventListener('click', () => {
    const player = dock();
    previousAudio = session();
    previous = previousAudio && player.getActive();
    const position = previousAudio && !previousAudio.ended ? previousAudio.currentTime : 0;
    setView(false);
    if (player?.getMedia()) player.control('pause');
    showPractice(true);
    guide.currentTime = position;
    guide.play().catch(() => guide.focus());
  });
  if (song) window.CMDUniversalPlayer?.connect({
    id:'giant-footsteps-guide', media:guide, followPages:false,
    track:{title:song.title, artist:song.artist, cover:song.cover, audio:guide.src,
      variantLabel:'Sing along · Quieter vocals', experience:'/giant-footsteps/#practice',
      shareUrl:'/giant-footsteps/#practice'}
  });
  cover.addEventListener('click', () => {
    if (!practice.hidden) return;
    const position = guide.ended ? 0 : guide.currentTime;
    guide.pause();
    showPractice(false);
    if (ours(previousAudio)) previous?.activate();
    previous = previousAudio = null;
    if (session()) dock().control('seek', position);
    else byId('releaseAudio').addEventListener('playing', event => {
      if (ours(event.target)) event.target.currentTime = position;
    }, {once:true});
  }, true);
  back.addEventListener('click', () => {
    cover.click();
    byId('watch').scrollIntoView({block:'nearest'});
  });
  function onPlay(event) {
    if (event.target === guide || event.target.muted) return;
    if (practice.hidden) {
      guide.pause();
      showPractice(false);
      previous = previousAudio = null;
    }
    if (!film.hidden && ours(event.target)) {
      status();
      sync();
    } else if (source && event.target !== source) setView(false);
  }
  document.addEventListener('playing', onPlay, true);
  let parentDoc;
  try { if (window.top !== window) parentDoc = window.top.document; } catch {}
  const attach = () => parentDoc?.addEventListener('playing', onPlay, true);
  attach();
  window.addEventListener('pageshow', attach);
  window.addEventListener('pagehide', () => {
    guide.pause();
    parentDoc?.removeEventListener('playing', onPlay, true);
  });
})();
