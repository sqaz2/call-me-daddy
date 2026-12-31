const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const data = require('../data/song-links.json');
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.route(url => Object.values(data.domains).includes(url.hostname), route => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ service: 'musicsubject-song-links', revision: data.revision }) }));
    await page.goto(`${process.env.BASE_URL || 'http://127.0.0.1:8765'}/`, { waitUntil: 'load' });
    const input = page.getByRole('searchbox', { name: 'Search songs' });
    assert.ok((await input.boundingBox()).y < 400, 'Search must be visible on the first mobile screen');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.equal(await page.locator('[data-home-song]').count(), 4);
    // Follow the featured cut, even when it isn't the first recording in the catalogue.
    for (const pick of await page.locator('[data-home-song]').all()) {
      const id = await pick.getAttribute('data-home-song');
      const target = await page.evaluate(id => {
        const song = window.CMD_SONGS.find(s => s.id === id);
        if (song.albumMode === 'random' || !(song.variants?.length > 1)) return null;
        const news = window.CMD_BRIEFING.entries.filter(e => e.featured && e.songId === id)
          .sort((a,b) => Date.parse(b.published) - Date.parse(a.published))[0];
        return news?.variantId ? news.href : null;
      }, id);
      if (target) assert.equal(await pick.locator('.home-song-open').getAttribute('href'), target);
    }
    await input.fill('Lyra');
    assert.equal(await page.locator('[data-home-song="back-to-your-name"] .home-song-open').getAttribute('href'), '/back-to-your-name/?version=lyra');
    assert.equal(await page.locator('[data-home-song="numbness-as-a-trap"] .home-song-open').getAttribute('href'), '/sad-music/numbness-as-a-trap/?version=lyra');
    // A title search opens the unversioned page. Its first play must be the same mix.
    for (const [title, id, file] of [
      ['Numbness as a Trap','numbness-as-a-trap','/numbness-as-a-trap/lyra.mp3'],
      ['Back to Your Name','back-to-your-name','/back-to-your-name/Back-to-Your-Name-Lyra.mp3']
    ]) {
      await input.fill(title);
      const href=await page.locator('[data-home-song="'+id+'"] .home-song-open').getAttribute('href');
      const songPage=await context.newPage();
      await songPage.goto(new URL(href,page.url()).href);
      assert.equal(await songPage.locator('[data-cut][aria-pressed="true"]').getAttribute('data-cut'), 'lyra');
      await songPage.locator('#releasePlay').click();
      await songPage.waitForFunction(file => {
        const media=window.CMDUniversalPlayer?.getMedia();
        return media && !media.paused && media.currentTime>0 && media.src.endsWith(file);
      },file);
      await songPage.close();
    }
    await input.fill('');
    fs.mkdirSync('/tmp/replay-qa', { recursive: true });
    await page.screenshot({ path: '/tmp/replay-qa/home-mobile.png', fullPage: true });
    await input.fill('musician police');
    assert.equal(await page.locator('[data-home-song]').count(), 1);
    assert.equal(await page.locator('[data-home-song] .home-song-open').getAttribute('href'), '/the-musician-police/');
    await input.fill('booger');
    assert.equal(await page.locator('[data-home-song="id-pick-you-first"]').count(), 1);
    await input.fill('survival mode');
    await page.getByText('Choose a version', { exact: true }).click();
    const earlier = await page.getByRole('link', { name: /Earlier Celtic North Remix/ }).getAttribute('href');
    assert.ok(earlier.includes('song=survival-mode') && earlier.includes('version=celtic-north-remix'));
    await input.fill('zzzz-not-a-song');
    assert.ok(await page.getByText('No songs found.', { exact: true }).isVisible());
    await page.getByRole('button', { name: 'Show all songs', exact: true }).click();
    assert.equal(await page.locator('[data-home-song]').count(), await page.evaluate(() => window.CMD_SONGS.length));
    await page.getByRole('button', { name: 'Jokes & satire', exact: true }).click();
    const expectedSatire = [...new Set(data.rows.filter(row => row.shareCategory === 'jokes').map(row => row.songId))].sort();
    const visibleSatire = await page.locator('[data-home-song]').evaluateAll(cards => cards.map(card => card.dataset.homeSong).sort());
    assert.deepEqual(visibleSatire, expectedSatire, 'The satire filter must include every satire song and no other songs');
    assert.equal(await page.locator('[data-home-song="survival-mode"]').count(), 0);
    await page.getByRole('button', { name: 'All songs', exact: true }).click();
    await page.getByRole('button', { name: /Play newest first/ }).click();
    await page.waitForFunction(() => window.CMDUniversalPlayer?.getMedia()?.currentTime > 0.1);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ homepageSearch: true, title: true, lyric: true, versions: true, emptyState: true, genres: true, firstTapPlayback: true, errors }));
    await context.close();
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
