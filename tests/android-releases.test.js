const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../android/app/src/main/assets/catalog-model.js');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const files = JSON.parse(read('android/app/src/main/assets/catalog-loader.js').match(/const files=(\[.*?\]);/)[1].replaceAll("'", '"'));
function load(native, beforeCycle) {
  const location = {origin:native?'https://appassets.androidplatform.net':M.SITE,search:''};
  const sandbox = vm.createContext({window:{location}, location, URL, URLSearchParams});
  const run = name => vm.runInContext(read(name), sandbox, {filename:name});
  for (const file of files) {
    if (!native && file==='data/2026-08-26-uploads.js') run('data/briefing.js');
    if (file==='catalog-cycle.js') beforeCycle?.(sandbox.window);
    run(file);
  }
  return sandbox.window;
}
test('Android uses the same published ordering and featured recordings as Home without changing originals', () => {
  const web = load(false), native = load(true);
  const index = web.CMDReleaseIndex(web.CMD_SONGS,web.CMD_BRIEFING.entries);
  const expected = M.playable(web.CMD_SONGS).filter(s=>s.rotation!=='opt-in').sort(index.compare);
  const rows = M.playable(native.CMD_SONGS).sort((a,b)=>String(b.date||b.year||'').localeCompare(String(a.date||a.year||'')));
  const queue = M.latest(rows);
  for (const [id, variant] of [['numbness-as-a-trap','barbershop-wobble-edit'],['back-to-your-name','lyra']]) {
    const row = rows.find(s=>s.id===id);
    assert.equal(queue.find(t=>t.songId===id).variantId, variant);
    assert.equal(M.track(row).variantId, variant);
    for (const cut of row.variants) {
      const [chosen] = M.selectedQueue(rows,id,cut.id);
      assert.equal(chosen.audio,M.url(cut.audio));
    }
  }
  const first = Array.from(expected.slice(0,8), s=>s.id);
  assert.deepEqual(Array.from(rows.slice(0,8),s=>s.id),first);
  assert.deepEqual(Array.from(queue.slice(0,8),s=>s.songId),first);
  for (const song of expected) {
    const featured = index.pick(song);
    if (!featured?.variantId) continue;
    const cut = song.variants.find(v=>v.id===featured.variantId);
    const row = rows.find(s=>s.id===song.id);
    assert.equal(M.track(row).audio, M.url(cut.audio));
    assert.equal(queue.find(t=>t.songId===song.id).variantId,cut.id);
    assert.deepEqual(Array.from(row.variants,v=>v.id),Array.from(song.variants,v=>v.id));
  }
  assert.equal(web.CMD_SONGS.find(s=>s.id==='back-to-your-name').date,'2026-12-15');
  assert.equal(queue.filter(t=>t.songId==='gimme-a-minute').length,1);
  assert.ok(!queue.some(t=>t.songId==='sqaz-kill-you'));
});
test('fresh remix beats the old song date and later non-music posts; explicit selections still win', () => {
  const native = load(true, w=>{
    w.CMD_BRIEFING.entries.push(
      {songId:'back-to-your-name',variantId:'lyra',type:'New version',featured:true,published:'2098-05-01T12:00:00Z'},
      {songId:'time-after-time',type:'Site update',featured:true,published:'2099-01-01'},
    );
  });
  const cached=JSON.parse(JSON.stringify(native.CMD_SONGS));
  const [first]=M.latest(cached);
  assert.equal(first.id,'back-to-your-name:lyra');
  assert.equal(first.experience,M.SITE+'/back-to-your-name/?version=lyra');
  assert.equal(first.shareUrl,first.experience);
  assert.match(first.audio,/Lyra\.mp3$/);
  const [original]=M.selectedQueue(cached,'back-to-your-name','main');
  assert.equal(original.id,'back-to-your-name:main');
  assert.notEqual(original.audio,first.audio);
  assert.equal(original.shareUrl,M.SITE+'/back-to-your-name/?version=main');
});
