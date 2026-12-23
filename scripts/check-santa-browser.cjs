const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { song } = require('../content/releases/2026-12-23-im-santa-baby.json');
const base = process.env.BASE_URL || 'http://127.0.0.1:8765';
const url = path => new URL(path, base).href;

(async () => {
  const browser = await chromium.launch({ headless:true });
  try {
    const page = await browser.newPage({ viewport:{width:390,height:836}, isMobile:true, hasTouch:true });
    const errors = [];
    page.setDefaultTimeout(process.env.BASE_URL ? 45000 : 20000);
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin
      ? route.continue() : route.abort());
    await page.goto(url(song.shareUrl));
    assert.equal(await page.locator('.stills button').count(), 7);
    assert.equal(await page.locator('#record').getAttribute('href'), 'https://generative.download/mix?sing=im-santa-baby');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && !lesson.src && !film.src));
    await page.tap('.stills button');
    for (let i=1; i<=7; i++) {
      await page.waitForFunction(n => large.complete && large.naturalWidth > 0 && large.src.endsWith('/photo-' + n + '.webp'), i);
      assert.equal(await page.locator('#count').textContent(), 'Photo ' + i + ' of 7');
      await page.tap('#next');
    }
    await page.tap('#photos [data-close]');
    await page.tap('[data-watch]');
    await page.waitForFunction(src => window.CMDUniversalPlayer?.getMedia()?.currentSrc === src &&
      film.muted && !film.paused && film.currentTime > .2, url(song.audio));
    console.log('All seven photos and first-tap video passed');

    await page.goto(url('/music/?song=' + song.id + '&version=main'));
    await page.tap('#listenPlay');
    await page.waitForFunction(src => window.CMDUniversalPlayer?.getMedia()?.currentSrc === src &&
      window.CMDUniversalPlayer.getMedia().currentTime > .15, url(song.audio));
    await page.evaluate(() => { window.master = window.CMDUniversalPlayer.getMedia(); master.currentTime=28; });
    await page.waitForFunction(() => !master.seeking && master.currentTime > 28.2);
    await page.evaluate(() => { window.pauses = 0; master.addEventListener('pause', () => pauses++); });
    await page.tap('#listenStory');
    await page.waitForFunction(() => window.CMDPersistentSite.viewingDocument()?.body?.dataset.songId === 'im-santa-baby');
    const view = page.frames().find(f => f !== page.mainFrame() && f.url().includes(song.experience));
    await view.tap('[data-watch]');
    await view.waitForFunction(() => film.muted && !film.paused && !film.seeking &&
      !cinema.classList.contains('syncing') && Math.abs(film.currentTime - top.master.currentTime) < .12);
    assert.ok(await page.evaluate(() => master === window.CMDUniversalPlayer.getMedia() && !pauses));
    console.log('Opening Watch from the main player preserved the song and position');

    for (const kind of ['karaoke','guide']) {
      await view.tap('[data-film=' + kind + ']');
      await view.waitForFunction(() => sing.open && lesson.currentTime > .2 && !lesson.paused && top.master.paused);
      assert.equal(await view.evaluate(() => lesson.videoWidth), 900);
      assert.equal(await view.evaluate(() => lesson.videoHeight), 1600);
      if (kind === 'karaoke') assert.equal(await view.evaluate(() => lesson.duration), 140);
      await view.tap('#sing [data-close]');
      await view.waitForFunction(() => !sing.open && !lesson.hasAttribute('src') && lesson.paused);
      assert.ok(await page.evaluate(() => master === window.CMDUniversalPlayer.getMedia() && master.paused));
      console.log(kind + ' played alone and returned control to the song');
    }
    await view.tap('#releasePlay');
    await page.waitForFunction(() => master === window.CMDUniversalPlayer.getMedia() && !master.paused && master.currentTime>28);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
