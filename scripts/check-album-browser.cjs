const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { song } = require('../content/releases/2026-12-22-gimme-a-minute.json');
const base = process.env.BASE_URL || 'http://127.0.0.1:8765';
const url = path => new URL(path, base).href;

// Watch and Close are view changes. Even a quick pause/play, reload or
// corrective seek on the song would be audible and must fail this check.
async function monitor(page, seconds) {
  await page.evaluate(t => { window.CMDUniversalPlayer.getMedia().currentTime = t; }, seconds);
  await page.waitForFunction(t => {
    const a = window.CMDUniversalPlayer.getMedia();
    return !a.paused && !a.seeking && a.currentTime > t + .2;
  }, seconds);
  await page.evaluate(() => {
    const a = window.CMDUniversalPlayer.getMedia();
    const events = [], controller = new AbortController();
    window.probe = { a, src:a.src, start:a.currentTime, events, controller };
    for (const type of ['pause','play','seeking','emptied','loadstart','ended']) {
      a.addEventListener(type, () => events.push(type), { signal:controller.signal });
    }
  });
}
async function checkAudio(page, stop = true) {
  const result = await page.evaluate(stop => {
    const { a, src, start, events, controller } = window.probe;
    if (stop) controller.abort();
    return { same:a === window.CMDUniversalPlayer.getMedia() && a.src === src,
      advancing:!a.paused && a.currentTime > start, events };
  }, stop);
  assert.deepEqual(result, { same:true, advancing:true, events:[] });
}
async function synced(view, variant) {
  await view.waitForFunction(src => {
    const a = window.top.CMDUniversalPlayer.getMedia();
    return !cinema.hidden && !cinema.classList.contains('syncing') && film.src === src &&
      film.muted && !film.paused && !film.seeking && film.currentTime > .1 &&
      Math.abs(film.currentTime - a.currentTime) < .12;
  }, url(variant.video.replace(/\.mp4$/, '.picture.mp4')));
}

(async () => {
  const browser = await chromium.launch({ headless:true });
  try {
    const errors = [];
    const open = async (path, mobile = true) => {
      const p = await browser.newPage(mobile ? { viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true } : {});
      p.setDefaultTimeout(process.env.BASE_URL ? 30000 : 12000);
      await p.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin
        ? route.continue() : route.abort());
      p.on('pageerror', e => errors.push(e.message));
      await p.goto(url(path));
      return p;
    };
    const p = await open(song.experience);
    assert.equal(await p.locator('[data-watch]').count(), song.variants.length);
    assert.equal(await p.locator('[data-cut]').count(), song.variants.length);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && !film.src && !releaseAudio.src), true);
    for (const v of song.variants) {
      await p.locator('[data-cut="' + v.id + '"]').click();
      await p.waitForFunction(src => {
        const a = window.CMDUniversalPlayer.getMedia();
        return a?.src === src && !a.paused && a.currentTime > .12;
      }, url(v.audio));
      await monitor(p, 45);
      await p.locator('[data-watch="' + v.id + '"]').click();
      await synced(p, v);
      await checkAudio(p, v === song.variants[0]);
      assert.equal(await p.locator('#filmError').isVisible(), false);
      assert.equal(await p.locator('[data-cut][aria-pressed=true]').getAttribute('data-cut'), v.id);
      assert.equal(await p.evaluate(() => window.CMDUniversalPlayer.getTrack().variantId), v.id);
      if (v === song.variants[0]) {
        await p.click('#toggleFilm');
        await p.waitForFunction(() => window.CMDUniversalPlayer.getMedia().paused && film.paused);
        await p.evaluate(() => {
          filmSeek.value = '31';
          filmSeek.dispatchEvent(new Event('input'));
          filmSeek.dispatchEvent(new Event('change'));
        });
        await p.click('#toggleFilm');
        await p.waitForFunction(() => film.currentTime > 31 && !film.paused);
        await synced(p, v);
        await monitor(p, 47);
        await synced(p, v);
      }
      await p.click('#closeFilm');
      await p.waitForFunction(() => cinema.hidden && !window.CMDUniversalPlayer.getMedia().paused);
      await checkAudio(p);
      console.log('Audio, video and handoff passed', v.id);
    }
    await p.close();
    const direct = await open(song.variants[4].experience, false);
    await direct.click('[data-watch="' + song.variants[4].id + '"]');
    await direct.waitForFunction(src => window.CMDUniversalPlayer.getMedia()?.src === src && !window.CMDUniversalPlayer.getMedia().paused, url(song.variants[4].audio));
    await synced(direct, song.variants[4]);
    await direct.close();

    // Recreate the main player → Open song story → Watch path. Hold the
    // first video request until the song has progressed past the tap time.
    const target = song.variants[4];
    const story = await open('/music/?song=' + song.id + '&version=' + target.id);
    await story.tap('#listenPlay');
    await story.waitForFunction(() => window.CMDUniversalPlayer.getMedia()?.currentTime > .25);
    await monitor(story, 61);
    await story.tap('#listenStory');
    await story.waitForFunction(() => window.CMDPersistentSite.viewingDocument()?.body?.dataset.songId === 'gimme-a-minute');
    const album = story.frames().find(f => f !== story.mainFrame() && f.url().includes('/gimme-a-minute/'));
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await story.route('**/*.picture.mp4', async route => { await gate; await route.fallback(); }, { times:1 });
    try {
      await album.tap('[data-watch="' + target.id + '"]');
      await album.waitForSelector('#cinema.syncing #filmSync');
      await story.waitForFunction(() => {
        const t = window.probe.a.currentTime;
        window.atTap ??= t;
        return t > window.atTap + .65;
      });
      await checkAudio(story, false);
    } finally { release(); }
    await synced(album, target);
    await album.click('#closeFilm');
    await checkAudio(story);
    console.log('Song story, delayed video, and uninterrupted return to listening passed', target.id);
    await story.close();
    const home = await open('/');
    assert.equal(await home.locator('[data-home-song="gimme-a-minute"]').count(), 1);
    assert.equal(await home.locator('[data-home-song="gimme-a-minute"] a').getAttribute('href'), song.experience);
    await home.click('#latestRadioPlay');
    // Newer releases precede the album. Check their source before advancing.
    const queue = await home.evaluate(() => window.CMDLatestReleases.build({
      songs: window.CMD_SONGS, entries: window.CMD_BRIEFING.entries
    }).tracks.map(track => ({ id:track.songId, audio:track.audio })));
    assert.equal(queue.filter(t => t.id === song.id).length, 1);
    for (const t of queue) {
      if (t.id === song.id) break;
      await home.waitForFunction(src => {
        const media = window.CMDUniversalPlayer.getMedia();
        return media?.currentSrc === src && !media.paused && media.currentTime > .15;
      }, url(t.audio));
      await home.evaluate(() => window.CMDUniversalPlayer.control('next'));
    }
    await home.waitForFunction(() => window.CMDUniversalPlayer.getTrack()?.songId === 'gimme-a-minute' && window.CMDUniversalPlayer.getMedia()?.currentTime > .25);
    const playing = await home.evaluate(() => {
      const player = window.CMDUniversalPlayer;
      const media = player.getMedia();
      window.originalAudio = media;
      return { id:player.getTrack().variantId, src:media.src };
    });
    assert.equal(playing.src, url(song.variants.find(v => v.id === playing.id).audio));
    await home.waitForFunction(() => window.CMDPersistentSite.viewingDocument().body.dataset.songId === 'gimme-a-minute');
    await monitor(home, 65);
    await home.evaluate(() => window.CMDPersistentSite.open('/updates/'));
    await home.waitForFunction(() => window.CMDPersistentSite.viewingDocument()?.location.pathname === '/updates/');
    await home.tap('.cmd-listening-options summary');
    let finishLoading;
    const ready = new Promise(resolve => { finishLoading = resolve; });
    await home.route('**/gimme-a-minute/album.js*', async route => {
      await ready;
      await route.fallback();
    }, { times:1 });
    await home.tap('.cmd-universal-story');
    await home.waitForFunction(() => window.CMDPersistentSite.viewingDocument()?.body?.dataset.songId === 'gimme-a-minute');
    assert.equal(await home.locator('.cmd-listening-options').evaluate(el => el.open), false);
    const view = home.frameLocator('iframe:visible[src*="/gimme-a-minute/"]');
    const watch = view.locator('[data-watch="' + playing.id + '"]');
    try {
      await watch.tap();
      assert.equal(await watch.getAttribute('aria-busy'), 'true');
      await checkAudio(home, false);
    } finally { finishLoading(); }
    const albumFrame = await (await view.locator('#film').elementHandle()).ownerFrame();
    await synced(albumFrame, song.variants.find(v => v.id === playing.id));
    assert.equal(await watch.getAttribute('aria-busy'), null);
    assert.equal(await home.evaluate(() => window.originalAudio === window.CMDUniversalPlayer.getMedia()), true);
    await view.locator('#closeFilm').tap();
    await checkAudio(home);
    await home.evaluate(() => { originalAudio.currentTime = originalAudio.duration - .4; });
    await home.waitForFunction(() => window.CMDUniversalPlayer.getTrack()?.songId === 'silence-is-violence' && window.CMDUniversalPlayer.getMedia()?.currentTime > .1);
    console.log('One slot, frame ownership and automatic advance passed', playing.id);
    await home.close();
    const radio = await open('/music/?song=gimme-a-minute');
    const entry = await radio.evaluate(() => ({
      count:window.CMDMusicCatalog.getQueue().filter(t => t.songId === 'gimme-a-minute').length,
      picked:window.CMDMusicCatalog.getQueue().find(t => t.songId === 'gimme-a-minute')?.variantId
    }));
    assert.equal(entry.count, 1);
    await radio.click('#listenPlay');
    await radio.waitForFunction(id => window.CMDUniversalPlayer.getTrack()?.variantId === id && window.CMDUniversalPlayer.getMedia().currentTime > .15, entry.picked);
    await radio.evaluate(() => window.CMDUniversalPlayer.control('next'));
    await radio.waitForFunction(() => window.CMDUniversalPlayer.getTrack()?.songId !== 'gimme-a-minute');
    await radio.evaluate(() => window.CMDUniversalPlayer.control('previous'));
    await radio.waitForFunction(id => window.CMDUniversalPlayer.getTrack()?.variantId === id && window.CMDUniversalPlayer.getMedia()?.currentTime > .1, entry.picked);
    console.log('Main radio, skip and previous passed', entry.picked);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
