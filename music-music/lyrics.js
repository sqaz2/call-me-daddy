(() => {
  const id = document.body.dataset.songId;
  const panel = document.getElementById('lyrics');
  const text = window.CMDSongLyrics?.lyrics(id) || '';
  const button = document.getElementById('copySong');
  document.getElementById('songWords').textContent = text;
  if (text && window.CMDPlayerLyrics?.bindCopy) {
    window.CMDPlayerLyrics.bindCopy(button, () => text.split('\n'),
      document.getElementById('copyStatus'), document.getElementById('copyFallback'));
    button.hidden = false;
  }
  document.getElementById('showWords').addEventListener('click', () => { panel.open = true; });
  if (location.hash === '#lyrics') panel.open = true;
})();
