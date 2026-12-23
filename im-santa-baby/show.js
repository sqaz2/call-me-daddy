(() => {
  'use strict';
  // This release has one recording. Keep a numbered arrival on its own page.
  if (location.search === '?version=main') {
    history.replaceState(history.state, '', location.pathname + location.hash);
  }
  const el = id => document.getElementById(id);
  const photos = el('photos'), large = el('large');
  const shots = [...document.querySelectorAll('.stills button')];
  let current = 0, start;
  function showPhoto(index) {
    current = (index + shots.length) % shots.length;
    const image = shots[current].querySelector('img');
    large.alt = image.alt;
    large.src = image.src;
    el('count').textContent = 'Photo ' + (current + 1) + ' of ' + shots.length;
    el('savePhoto').href = image.src;
    el('savePhoto').download = 'Santa-Baby-' + (current + 1) + '.webp';
  }
  shots.forEach((button, index) => button.addEventListener('click', () => {
    showPhoto(index);
    photos.showModal();
  }));
  el('prev').onclick = () => showPhoto(current - 1);
  el('next').onclick = () => showPhoto(current + 1);
  photos.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') showPhoto(current + 1);
    if (e.key === 'ArrowLeft') showPhoto(current - 1);
  });
  large.addEventListener('touchstart', e => {
    start = e.touches.length === 1 ? e.touches[0] : null;
  }, { passive:true });
  large.addEventListener('touchend', e => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > Math.max(38, Math.abs(dy) * 1.5)) showPhoto(current + (dx < 0 ? 1 : -1));
    start = null;
  }, { passive:true });

  const sing = el('sing'), video = el('lesson');
  let preview, previous;
  const dock = () => {
    try { return window.top.CMDUniversalPlayer || window.CMDUniversalPlayer; }
    catch { return window.CMDUniversalPlayer; }
  };
  const clips = {
    karaoke: ['Sing karaoke', 'Im-Santa-Baby-Karaoke.mp4'],
    guide: ['Record in G.D.', 'How-to-Record-Santa.mp4']
  };
  function stopSong() {
    if (!el('cinema').hidden) el('closeFilm').click();
    const player = dock();
    const playing = player?.getMedia?.();
    if (playing && playing !== video && !playing.paused) player.control('pause');
    if (!el('releaseAudio').paused) el('releaseAudio').pause();
  }
  for (const button of document.querySelectorAll('[data-film]')) {
    button.addEventListener('click', () => {
      previous = dock()?.getActive();
      stopSong();
      const [title, file] = clips[button.dataset.film];
      el('videoTitle').textContent = title;
      video.setAttribute('aria-label', title);
      el('direct').href = video.src = '/media/songs/2026/12/im-santa-baby/' + file;
      // These clips are separate from the performance and never enter radio.
      preview = window.CMDUniversalPlayer?.connect({
        id: 'santa-' + button.dataset.film, media: video, followPages: false,
        track: { title: button.dataset.film === 'karaoke' ? 'I’m Santa, Baby · Karaoke' : 'How to record I’m Santa, Baby',
          artist: 'Call Me Daddy', audio: video.src, cover: shots[0].querySelector('img').src,
          experience: '/im-santa-baby/#karaoke', shareUrl: '/im-santa-baby/#karaoke' }
      });
      sing.showModal();
      video.play().catch(() => { /* Native controls remain available. */ });
    });
  }
  video.addEventListener('play', stopSong);
  sing.addEventListener('close', () => {
    const player = dock();
    const owned = player?.getMedia() === video;
    video.pause();
    preview?.destroy();
    preview = null;
    video.removeAttribute('src');
    video.load();
    // An embedded player can still be displayed by the parent after its
    // dialog closes. Return the controls to the paused song without a seek.
    if (owned && previous) previous.activate();
    if (owned && player.getMedia() === video) player.dismiss();
    previous = null;
  });
  el('direct').addEventListener('click', () => video.pause());
  for (const link of document.querySelectorAll('[data-solo]')) {
    link.addEventListener('click', () => { stopSong(); video.pause(); });
  }
  for (const dialog of [photos, sing]) {
    dialog.querySelector('[data-close]').onclick = () => dialog.close();
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  }
  window.addEventListener('pagehide', () => { if (sing.open) sing.close(); });
})();
