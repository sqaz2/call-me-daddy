(() => {
  const base = document.querySelector('link[rel="canonical"]').href;
  const notice = document.querySelector('#notice');
  const dialog = document.querySelector('#manual');
  let timer;
  document.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-copy]');
    if (!button) return;
    const article = button.closest('article');
    const kind = button.dataset.copy;
    let value = '';
    if (kind === 'handoff') {
      value = 'Use this shot list for my Motherfuckin’ Grinch music video. Start with shot 03 as a likeness test. Fetch its direct PNG and use it as the opening frame for its six-second motion prompt. Keep the face, beard and wardrobe consistent. Work through the remaining shots as separate takes. Shot list and image URLs\n' + base + 'grok.txt\nGallery\n' + base;
    } else {
      value = article.querySelector('.frame').href;
      if (kind === 'shot') value += '\n' + article.querySelector('.note p').textContent;
    }
    try {
      await navigator.clipboard.writeText(value);
      notice.textContent = kind === 'handoff' ? 'Grok instructions copied' : kind === 'shot' ? 'Image URL and prompt copied' : 'PNG link copied';
      clearTimeout(timer);
      timer = setTimeout(() => { notice.textContent = ''; }, 2000);
    } catch {
      const field = dialog.querySelector('textarea');
      field.value = value;
      dialog.showModal();
      field.focus();
      field.select();
    }
  });
  document.documentElement.classList.add('ready');
})();
