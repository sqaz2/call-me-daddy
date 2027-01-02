const assert = require('node:assert/strict');

// Check the audible element as well as the visible picture. Even a pause
// followed immediately by play, or a seek back to the same time, is a glitch.
module.exports = async function checkSongVideo(browser, base) {
  const context = await browser.newContext({
    viewport: { width:390, height:844 }, isMobile:true, hasTouch:true
  });
  const page = await context.newPage(), errors = [];
  const dock = page.locator('.cmd-universal-player');
  const toVideo = dock.locator('.cmd-to-video'), toSong = dock.locator('.cmd-to-song');
  const picture = '.cmd-universal-player video.cmd-picture';
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('popup', popup => errors.push('Unexpected popup ' + popup.url()));

  async function start(route, button, recording) {
    await page.goto(base + route, {waitUntil:'domcontentloaded'});
    await page.locator(button).tap();
    await page.waitForFunction(() => window.CMDUniversalPlayer.getMedia()?.currentTime > .1);
    const path = await page.evaluate(() => {
      const player = window.CMDUniversalPlayer, a = player.getMedia();
      window.original = {a, src:a.src, volume:a.volume, events:[]};
      player.control('pause');
      player.control('seek', 23);
      return new URL(a.src).pathname;
    });
    assert.ok(path.endsWith(recording), route + ' played ' + path);
    await page.waitForFunction(() => {
      const {a} = window.original;
      return a.paused && !a.seeking && Math.abs(a.currentTime - 23) < .05;
    });
    await page.evaluate(() => {
      const {a, events} = window.original;
      for (const type of ['pause','play','loadstart','emptied','seeking','volumechange']) {
        a.addEventListener(type, () => events.push(type));
      }
    });
  }
  async function unchanged(paused, seconds) {
    const result = await page.evaluate(({paused, seconds}) => {
      const {a, src, volume, events} = window.original;
      return {
        same:window.CMDUniversalPlayer.getMedia() === a && a.src === src,
        sound:!a.muted && a.volume === volume, paused:a.paused, events,
        time:paused ? Math.abs(a.currentTime - seconds) < .05 : a.currentTime >= seconds
      };
    }, {paused, seconds});
    assert.deepEqual(result, {same:true, sound:true, paused, events:[], time:true});
    assert.equal(context.pages().length, 1);
    assert.equal(page.frames().length, 1);
  }
  async function synced(selector, file, paused) {
    await page.locator(selector).waitFor({state:'visible'});
    await page.waitForFunction(({selector, file, paused}) => {
      const v = document.querySelector(selector);
      return v?.readyState >= 2 && !v.seeking && v.muted && v.playsInline && v.paused === paused &&
        new URL(v.currentSrc).pathname.replace(/\.picture\.mp4$/, '.mp4').endsWith(file) &&
        Math.abs(v.currentTime - window.original.a.currentTime) < .25;
    }, {selector, file, paused});
  }
  try {
    const mp4 = await page.evaluate(() => !!document.createElement('video')
      .canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"'));
    for (const [song, version, recording, file] of [
      ['gimme-a-minute', 'onlygrans', '/onlygrans.mp3', '/onlygrans.mp4'],
      ['satans-loan', 'main', '/satans-loan/audio.mp3', '/satans-loan/video.mp4'],
      ['numbness-as-a-trap', 'barbershop-wobble-edit', '/barbershop-wobble.mp3', '/wobble-lyrics.mp4'],
      ['time-after-time', 'main', '/time-after-time/audio.mp3', null]
    ]) {
      await start('/music/?song=' + song + '&version=' + version, '#listenPlay', recording);
      if (!file) {
        assert.equal(await toVideo.isVisible(), false, 'Audio-only mix inherited a different video');
        continue;
      }
      await toVideo.tap();
      if (mp4) {
        await synced(picture, file, true);
        await toSong.tap();
        await page.locator(picture).waitFor({state:'hidden'});
      }
      await unchanged(true, 23);
      if (!mp4) continue;
      await dock.locator('.cmd-universal-toggle').tap();
      await page.waitForFunction(() => window.original.a.currentTime > 23.1);
      await page.evaluate(() => { window.original.events.length = 0; });
      await toVideo.tap();
      await synced(picture, file, false);
      await unchanged(false, 23);
      await page.evaluate(() => window.CMDUniversalPlayer.control('seek', 41));
      await page.waitForFunction(() => !window.original.a.seeking && window.original.a.currentTime > 41);
      await synced(picture, file, false);
      await page.evaluate(() => { window.original.events.length = 0; });
      await toSong.tap();
      await page.locator(picture).waitFor({state:'hidden'});
      await unchanged(false, 41);
    }

    if (mp4) {
      await start('/krampus/', '#releasePlay', '/krampus/Krampus.mp3');
      await page.locator('#watch').tap();
      await synced('#film', '/krampus/video.mp4', true);
      await page.locator('#audioOnly').tap();
      await unchanged(true, 23);

      await page.goto(base + '/giant-footsteps/');
      await page.locator('#showGuide').tap();
      await page.waitForFunction(() => {
        const guide = document.getElementById('guide');
        return window.CMDUniversalPlayer.getMedia() === guide && guide.currentTime > .1;
      });
      await page.evaluate(() => window.CMDUniversalPlayer.control('pause'));
      await dock.waitFor({state:'visible'});
      assert.equal(await toVideo.isVisible(), false, 'Practice audio must not match the session mix');
    }
    assert.deepEqual(errors, []);
    console.log('Song and Video touch switching passed. MP4 decoder available:', mp4);
  } finally {
    await context.close();
  }
};
