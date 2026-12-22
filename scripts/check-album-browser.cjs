const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { song } = require('../content/releases/2026-12-22-gimme-a-minute.json');
const base = process.env.BASE_URL || 'http://127.0.0.1:8765';
const url = path => new URL(path, base).href;
(async () => {
  const browser = await chromium.launch({ headless:true });
  try {
    const errors = [];
    const open = async (path, mobile = true) => {
      const p = await browser.newPage(mobile ? { viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true } : {});
      p.setDefaultTimeout(12000);
      p.on('pageerror', e => errors.push(e.message));
      await p.goto(url(path));
      return p;
    };
    const p = await open(song.experience);
    assert.equal(await p.locator('[data-watch]').count(), 8);
    assert.equal(await p.locator('[data-cut]').count(), 8);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && !film.src && !releaseAudio.src), true);
    for (const v of song.variants) {
      await p.locator('[data-cut="' + v.id + '"]').click();
      await p.waitForFunction(src => {
        const a = window.CMDUniversalPlayer.getMedia();
        return a?.src === src && !a.paused && a.currentTime > .12;
      }, url(v.audio));
      await p.evaluate(() => { window.CMDUniversalPlayer.getMedia().currentTime = 9; });
      await p.locator('[data-watch="' + v.id + '"]').click();
      await p.waitForFunction(src => {
        const a = window.CMDUniversalPlayer.getMedia();
        return !cinema.hidden && film.src === src && !film.paused && film.currentTime > 9 &&
          film.muted && Math.abs(film.currentTime - a.currentTime) < .3;
      }, url(v.video));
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
      }
      await p.click('#closeFilm');
      await p.waitForFunction(() => cinema.hidden && !window.CMDUniversalPlayer.getMedia().paused);
      console.log('Audio, video and handoff passed', v.id);
    }
    await p.close();
    const direct = await open(song.variants[4].experience, false);
    await direct.click('#releasePlay');
    await direct.waitForFunction(src => window.CMDUniversalPlayer.getMedia()?.src === src && !window.CMDUniversalPlayer.getMedia().paused, url(song.variants[4].audio));
    await direct.close();
    const home = await open('/');
    assert.equal(await home.locator('[data-home-song="gimme-a-minute"]').count(), 1);
    assert.equal(await home.locator('[data-home-song="gimme-a-minute"] a').getAttribute('href'), song.experience);
    await home.click('#latestRadioPlay');
    await home.waitForFunction(() => window.CMDUniversalPlayer.getTrack()?.songId === 'gimme-a-minute' && window.CMDUniversalPlayer.getMedia()?.currentTime > .25);
    const playing = await home.evaluate(() => {
      const player = window.CMDUniversalPlayer;
      const media = player.getMedia();
      window.originalAudio = media;
      return { id:player.getTrack().variantId, src:media.src };
    });
    assert.equal(playing.src, url(song.variants.find(v => v.id === playing.id).audio));
    await home.waitForFunction(() => window.CMDPersistentSite.viewingDocument().body.dataset.songId === 'gimme-a-minute');
    const view = home.frames().find(f => f !== home.mainFrame() && f.url().includes('/gimme-a-minute/'));
    await view.locator('[data-watch="' + playing.id + '"]').click();
    await view.waitForFunction(() => !film.paused && film.currentTime > .1);
    assert.equal(await home.evaluate(() => window.originalAudio === window.CMDUniversalPlayer.getMedia()), true);
    await view.click('#closeFilm');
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
