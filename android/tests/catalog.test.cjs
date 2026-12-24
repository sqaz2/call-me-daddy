const test=require('node:test');const assert=require('node:assert/strict');const M=require('../app/src/main/assets/catalog-model.js');
const first={id:'song-one',title:'Song one',date:'2026-10-01',cover:'/cover.jpg',experience:'/one/',variants:[{id:'original',label:'Original',audio:'/one.mp3'},{id:'remix',label:'Remix',audio:'/remix.mp3',cover:'/remix.jpg'}]};
test('every selected recording keeps its own audio, artwork, version and share URL',()=>{const t=M.selectedQueue([first],'song-one','remix')[0];assert.equal(t.audio,M.SITE+'/remix.mp3');assert.equal(t.cover,M.SITE+'/remix.jpg');assert.equal(t.variantId,'remix');assert.equal(new URL(t.shareUrl).searchParams.get('version'),'remix')});
test('new catalogue additions appear without app changes; external-only tracks are not playable',()=>{const newSong={id:'new',title:'Fresh',date:'2026-10-14',audio:'/new.mp3'};const queue=M.latest([first,newSong,{id:'external',title:'External'}]);assert.equal(queue[0].songId,'new');assert.equal(queue.length,2)});
test('missing story routes use the actual recording in now-playing',()=>{const t=M.track({id:'missing',title:'Missing page',audio:'/audio.mp3'});const u=new URL(t.experience);assert.equal(u.pathname,'/now-playing/');assert.equal(u.searchParams.get('song'),'missing');assert.equal(u.searchParams.get('version'),'main')});
test('untrusted and cleartext media URLs are rejected',()=>{for(const audio of ['javascript:alert(1)','http://callmedaddy.musicsubject.com/x','https://evil.test/x','https://user:pass@callmedaddy.musicsubject.com/x']) assert.equal(M.track({id:'bad',audio}),null)});
test('selected version is first and other versions of the same song are not injected into radio queue',()=>{const q=M.selectedQueue([first,{id:'two',title:'Two',audio:'/two.mp3'}],'song-one','remix');assert.deepEqual(q.map(t=>t.audio),[M.SITE+'/remix.mp3',M.SITE+'/two.mp3'])});
test('radio preserves the existing catalogue engine sequence',()=>{const order=[{songId:'b',audio:'/b.mp3'},{songId:'a',audio:'/a.mp3'}];const q=M.radio([], {createSeed:()=> 'test',build:()=>order});assert.deepEqual(q.map(t=>t.songId),['b','a'])});
test('live repository catalogue can be normalized without dropping playable song families',async()=>{const {loadCatalog}=await import('../../scripts/sync-song-links.mjs');const songs=loadCatalog();const queue=M.latest(songs);assert.equal(queue.length,M.playable(songs).length);assert.ok(queue.length>=60);for(const t of queue){assert.ok(t.audio.startsWith(M.SITE));assert.ok(t.title);assert.ok(t.shareUrl)}});

test('newest-first playback honours the website default recording even when it is not the first variant',()=>{const song={...first,audio:'/remix.mp3'};assert.equal(M.latest([song])[0].variantId,'remix')});

const {song:album}=require('../../content/releases/2026-12-22-gimme-a-minute.json');
test('album card and Newest first draw one of ten tracks, with exact recording metadata',t=>{
  let draws=0;
  const random=t.mock.method(Math,'random',()=>{draws++;return 0});
  for(const i of [7,3,1,4,4,0,2,6,5,9,8]){
    random.mock.mockImplementation(()=>{draws++;return (i+.5)/album.variants.length});
    for(const build of [()=>M.latest([album,first]),()=>M.selectedQueue([first,album],album.id)]){
      const before=draws;
      const [chosen,other,...tail]=build();
      const v=album.variants[i];
      assert.equal(draws,before+1);
      assert.equal(chosen.variantId,v.id);
      assert.equal(chosen.title,v.label);
      assert.equal(chosen.label,album.title);
      assert.equal(chosen.audio,M.SITE+v.audio);
      assert.equal(chosen.experience,M.SITE+v.experience);
      assert.equal(chosen.shareUrl,M.SITE+v.shareUrl);
      assert.equal(chosen.variantIndex,i);
      assert.equal(other.songId,first.id);
      assert.equal(tail.length,0);
    }
  }
});
test('exact track choice, radio, restored metadata and story lookups never reroll an album',t=>{
  t.mock.method(Math,'random',()=>assert.fail('unexpected album draw'));
  const v=album.variants[6];
  const exact=M.selectedQueue([first,album],album.id,v.id)[0];
  assert.equal(exact.audio,M.SITE+v.audio);
  assert.deepEqual(M.selectedQueue([album],album.id,'removed'),[]);
  const stale={...exact,variantId:album.variants[0].id,experience:album.experience};
  assert.equal(M.versionInfo(album,stale).variant.id,v.id);
  const engine={createSeed:()=>1,build:()=>[stale]};
  assert.deepEqual(M.radio([album],engine),[exact]);
});
test('broken, duplicate and off-site album recordings cannot take the single slot',()=>{
  const track=album.variants[5];
  const song={...album,variants:[null,{id:'bad',audio:'https://other.invalid/1.mp3'},track,{...track,id:'dup'}]};
  assert.equal(M.pick(song).variantId,track.id);
  assert.equal(M.versionInfo(song,{audio:track.audio}).count,1);
  assert.equal(M.url('https://callmedaddy.musicsubject.com:8443/test'),'');
  assert.deepEqual(M.latest([{...song,audio:'',variants:[]}]),[]);
});
