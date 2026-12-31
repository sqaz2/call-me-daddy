// The shared release player binds these controls when it loads.
(() => {
  const {songId, defaultVersion} = document.body.dataset;
  const song = window.CMD_SONGS?.find(item => item.id === songId);
  const versions = song?.variants?.filter(v => v.audio && v.collection !== 'hip-hop-beats') || [];
  if (versions.length < 2) return;

  const choices = document.getElementById('mixChoices');
  const words = document.getElementById('releaseLyrics');
  const labels = {};
  for (const version of versions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.cut = version.id;
    button.textContent = version.label;
    choices.append(button);
    labels[version.id] = version.id === defaultVersion ? words.textContent : version.lyricText || '';
  }
  const data = document.createElement('script');
  data.type = 'application/json';
  data.id = 'releaseLyricsData';
  data.textContent = JSON.stringify(labels);
  document.body.append(data);
  choices.hidden = false;
  const download = document.getElementById('saveMixCover');
  const moonCue = document.getElementById('moonCue');
  const updateDetails = () => {
    const selected = versions.find(v => v.id === words.dataset.version);
    if (!selected) return;
    const full = selected.id === 'full-mix';
    document.body.classList.toggle('full-mix', full);
    moonCue.textContent = full ? '4:34' : '4:27';
    download.href = selected.cover || song.cover;
    download.download = 'Is-It-Real-x-Check-Your-Bag-' + selected.id + '.jpg';
    words.closest('details').hidden = !words.textContent.trim();
  };
  new MutationObserver(updateDetails).observe(words, {attributes: true, attributeFilter: ['data-version']});
  updateDetails();
})();
