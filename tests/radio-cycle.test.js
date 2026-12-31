const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const sourceFiles=['data/songs.js','data/archive-catalog.js','data/radio-intents.js','data/2026-08-25-uploads.js','data/2026-08-26-uploads.js','data/2026-08-27-uploads.js','catalog-cycle.js'];
function loadRadio(search=''){const storage=new Map();const window={};const context=vm.createContext({window,location:{search},localStorage:{getItem:key=>storage.has(key)?storage.get(key):null,setItem:(key,value)=>storage.set(key,String(value))},crypto:{getRandomValues:values=>{values[0]=123456789;values[1]=987654321;return values;}},URLSearchParams,Date,Math,Uint32Array});sourceFiles.forEach(file=>vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file}));return {window,storage,context};}
function build(search='',options={}){const {window}=loadRadio(search);const cycle=window.CMDCatalogCycle.build(window.CMD_SONGS,{intent:'surprise',seed:'route-test-42',cycleNumber:1,ignoreHistory:true,...options});return {window,cycle};}
const ids=cycle=>Array.from(cycle,track=>track.songId);
test('the same intention and seed preserve the route and all non-album versions',()=>{
  const route=()=>Array.from(build('',{intent:'laugh',seed:'same-route'}).cycle,
    track=>[track.songId,track.albumMode==='random'?null:track.variantId]);
  assert.deepEqual(route(),route());
});
test('each album draw occupies one slot, can repeat, and keeps every source matched',()=>{
  const {context,window}=loadRadio();
  const song=window.CMD_SONGS.find(s=>s.id==='gimme-a-minute');
  assert.equal(song.variants.length,10);
  const radio=window.CMDCatalogCycle;
  for(const i of [9,8,7,0,1,2,3,4,4,5,6]){
    context.Math=Object.assign(Object.create(Math),{random:()=>(i+.5)/song.variants.length});
    const [track,...tail]=radio.build([song],{intent:'laugh',seed:'same-route',ignoreHistory:true});
    assert.equal(tail.length,0);
    const v=song.variants[i];
    assert.equal(track.songId,song.id);
    assert.equal(track.variantId,v.id);
    assert.equal(track.variantLabel,v.label);
    for(const field of ['audio','video','experience','shareUrl'])assert.equal(track[field],v[field]);
  }
  window.CMDListenerTaste={isKilled:(id,v)=>v!=='july'};
  assert.equal(radio.selectVariant(song).variantId,'july');
  window.CMDListenerTaste={isKilled:()=>true};
  assert.equal(radio.selectVariant(song),null);
});
test('an exact recording link wins over the random album draw',()=>{
  const {cycle}=build('?song=gimme-a-minute&version=super-like&share=1');
  assert.equal(cycle[0].songId,'gimme-a-minute');
  assert.equal(cycle[0].variantId,'super-like');
  assert.equal(cycle.filter(track=>track.songId==='gimme-a-minute').length,1);
});
test('a cycle contains each eligible playable song identity once',()=>{const {window,cycle}=build('',{intent:'surprise'});const playable=window.CMD_SONGS.filter(song=>window.CMDCatalogCycle.variants(song).length&&window.CMDCatalogCycle.isRotationAllowed(song));assert.equal(cycle.length,playable.length);assert.equal(new Set(ids(cycle)).size,cycle.length);});
test('August 25 uploads keep versions under the right song identity',()=>{const {window}=loadRadio();['where-the-teeth-are-kept','one-million-dollars','where-the-bad-girls-at','where-monsters-are','hard-earned-light','survival-mode','the-tune-of-magical-song','side-chick-finder','one-brick'].forEach(id=>assert.ok(window.CMD_SONGS.some(song=>song.id===id),`${id} should exist`));assert.equal(window.CMD_SONGS.find(song=>song.id==='where-the-bad-girls-at').variants.length,2);assert.equal(window.CMD_SONGS.find(song=>song.id==='one-brick').variants.length,1);assert.equal(window.CMD_SONGS.find(song=>song.id==='numbness-as-a-trap').variants.length,3);const will=window.CMD_SONGS.find(song=>song.id==='will-to-live');assert.equal(will.variants.length,4);assert.ok(will.variants.some(version=>version.id==='more-original-2026'));});
test('Wild Ways remixes and Animal Day aliases remain one identity each',()=>{const {window}=loadRadio();const wild=window.CMD_SONGS.find(song=>song.id==='wild-ways');const animal=window.CMD_SONGS.find(song=>song.id==='make-me-an-animal');assert.ok(wild);assert.ok(animal);assert.equal(wild.variants.length,3);assert.deepEqual(Array.from(animal.variants,v=>v.id),['suno-v6','edm-switch-up-mix','late-night-warehouse-remastered','may-2026-remastered']);assert.ok(wild.aliases.includes('Wild Ways 2019'));assert.ok(animal.aliases.includes('Animal Day'));const cycle=window.CMDCatalogCycle.build(window.CMD_SONGS,{intent:'old-files',seed:'wild-ways-family',cycleNumber:1,ignoreHistory:true});assert.equal(cycle.filter(track=>track.songId==='wild-ways').length,1);assert.equal(cycle.filter(track=>track.songId==='make-me-an-animal').length,1);});
test('August 26 anti-AI bonus case joins the catalog without changing the trilogy',()=>{const {window}=loadRadio();const song=window.CMD_SONGS.find(song=>song.id==='anti-generative-ai-diss');assert.ok(song);assert.equal(song.experience,'/anti-generative-ai-diss/');assert.equal(song.variants.length,1);assert.equal(window.CMD_RADIO_CONFIG.profiles['anti-generative-ai-diss'].laugh,100);});
test('Concrete Under Evergreens joins the endless radio as a complete single',()=>{const {window}=loadRadio();const song=window.CMD_SONGS.find(song=>song.id==='concrete-under-evergreens');assert.ok(song);assert.equal(song.experience,'/concrete-under-evergreens/');assert.equal(song.variants.length,1);assert.equal(window.CMD_RADIO_CONFIG.profiles['concrete-under-evergreens'].laugh,100);assert.ok(window.CMDCatalogCycle.build(window.CMD_SONGS,{intent:'laugh',seed:'lacombe',cycleNumber:1,ignoreHistory:true}).some(track=>track.songId===song.id));});
test('the four-track handoff can open radio without immediately repeating the run',()=>{const quartet=['back-to-sticks','the-musician-police','level-up','anti-generative-ai-diss'];const {cycle}=build('',{intent:'surprise',seed:'after-four',excludeIds:quartet});assert.ok(cycle.length>0);assert.equal(ids(cycle).some(id=>quartet.includes(id)),false);});
test('Level me up protects the trilogy order and skips unavailable audio',()=>{const {cycle}=build('',{intent:'level-up'});assert.deepEqual(ids(cycle).slice(0,2),['back-to-sticks','level-up']);assert.ok(!ids(cycle).includes('the-musician-police'));});
test('Make me think protects the intended three-song rise',()=>{const {cycle}=build('',{intent:'think'});assert.deepEqual(ids(cycle).slice(0,3),['hell-has-people-too','cut-from-the-same-fabric-instrumental','find-your-people']);});
test('Give me heavy moves from defeat through numbness to pushback',()=>{const {cycle}=build('',{intent:'heavy'});assert.deepEqual(ids(cycle).slice(0,3),['never-come-back-down','numbness-as-a-trap','will-to-live']);});
test('Show old files opens with the protected memory route',()=>{const {cycle}=build('',{intent:'old-files'});assert.deepEqual(ids(cycle).slice(0,3),['2010-wows','i-need-love','i-wont-let-the-wifi-go']);});
test('alternate versions rotate deterministically between cycles',()=>{const {window}=loadRadio();const base={intent:'heavy',seed:'variant-route',ignoreHistory:true};const first=window.CMDCatalogCycle.build(window.CMD_SONGS,{...base,cycleNumber:1});const second=window.CMDCatalogCycle.build(window.CMD_SONGS,{...base,cycleNumber:2});assert.notEqual(first.find(track=>track.songId==='will-to-live').variantId,second.find(track=>track.songId==='will-to-live').variantId);});
test('newest recordings open first across radio cycles and still allow deliberate older choices',()=>{
  const {window}=loadRadio();
  for(const [id,opener] of [['numbness-as-a-trap','barbershop-wobble-edit'],['back-to-your-name','lyra']]){
    const song=window.CMD_SONGS.find(s=>s.id===id);
    assert.equal(song.variants[0].id, opener);
    assert.equal(song.variants[0].audio, song.audio);
    for(let cycleNumber=1;cycleNumber<8;cycleNumber++){
      const track=window.CMDCatalogCycle.selectVariant(song,{cycleNumber,seed:'cycle-'+cycleNumber});
      assert.equal(track.variantId,opener);
      assert.equal(track.audio,song.audio);
    }
    for(const cut of song.variants){
      const track=window.CMDCatalogCycle.selectVariant(song,{forcedVariantId:cut.id});
      assert.equal(track.audio,cut.audio);
      assert.equal(track.variantId,cut.id);
    }
  }
});
test('legacy exact song/version links still take the first slot',()=>{const search='?song=i-need-love&version=dubstep-cinematic-terror&intent=think&seed=shared-route&share=1';const {cycle}=build(search,{intent:'think',seed:'shared-route'});assert.equal(cycle[0].songId,'i-need-love');assert.equal(cycle[0].variantId,'dubstep-cinematic-terror');});
test('unknown intentions fall back to Play the site',()=>{const {window}=loadRadio();assert.equal(window.CMDCatalogCycle.normalizeIntent('make-me-a-sandwich'),'surprise');const cycle=window.CMDCatalogCycle.build(window.CMD_SONGS,{intent:'make-me-a-sandwich',seed:'fallback-route',cycleNumber:1,ignoreHistory:true});assert.ok(cycle.every(track=>track.radioIntent==='surprise'));});
test('every catalog identity has an explicit intention profile',()=>{const {window}=loadRadio();assert.deepEqual(Object.keys(window.CMD_RADIO_CONFIG.profiles).sort(),Array.from(window.CMD_SONGS,song=>song.id).sort());});

test('ordinary radio places every nonrecent identity before the recent listening window',()=>{
  const {window}=loadRadio();const engine=window.CMDCatalogCycle;
  const first=engine.build(window.CMD_SONGS,{intent:'surprise',seed:'heard-before'});
  first.slice(0,8).forEach(track=>engine.remember(track));
  const recent=new Set(engine.readHistory().slice(0,8));
  for(let i=0;i<40;i++){
    const cycle=engine.build(window.CMD_SONGS,{intent:'surprise',seed:`return-${i}`});
    const cutoff=cycle.length-8;
    assert.ok(cycle.slice(0,cutoff).every(track=>!recent.has(track.songId)));
    assert.ok(cycle.slice(cutoff).every(track=>recent.has(track.songId)));
    assert.equal(new Set(ids(cycle)).size,cycle.length);
  }
});
test('fresh sessions vary their first radio choice without relying on saved history',()=>{
  const {window}=loadRadio();const starts=new Map();
  for(let i=0;i<100;i++){
    const id=window.CMDCatalogCycle.build(window.CMD_SONGS,{intent:'surprise',seed:`fresh-${i}`})[0].songId;
    starts.set(id,(starts.get(id)||0)+1);
  }
  assert.ok(starts.size>15);
  assert.ok(Math.max(...starts.values())<15);
});
test('a song break excludes all versions, can be undone and expires',()=>{
  const {window,storage}=loadRadio();const e=window.CMDCatalogCycle;
  e.takeBreak('survival-mode');
  assert.equal(e.isOnBreak('survival-mode'),true);
  assert.ok(!ids(e.build(window.CMD_SONGS)).includes('survival-mode'));
  assert.equal(e.build(window.CMD_SONGS.filter(s=>s.id==='survival-mode'),{explicitPick:true}).length,1);
  e.undoBreak('survival-mode');assert.equal(e.isOnBreak('survival-mode'),false);
  storage.set('cmd-song-breaks-v1',JSON.stringify({'survival-mode':Date.now()-1}));
  assert.equal(e.isOnBreak('survival-mode'),false);
});


test('a prebuilt radio cycle rechecks breaks before choosing the next recording',()=>{
  const {window,context}=loadRadio();
  vm.runInContext(fs.readFileSync(path.join(root,'playlist-radio.js'),'utf8'),context);
  const order=window.CMDCatalogCycle.build(window.CMD_SONGS,{seed:'prebuilt',intent:'surprise'});
  const radio=window.CMDPlaylistRadio.create({seed:'prebuilt',intent:'surprise'});
  assert.equal(radio.next().songId,order[0].songId);
  window.CMDCatalogCycle.takeBreak(order[1].songId);
  assert.equal(radio.next().songId,order[2].songId);
});
test('newest-first gives a random album one slot, then continues to another release',()=>{
  const {window,context}=loadRadio();
  context.URL=URL;
  context.location.origin='https://callmedaddy.musicsubject.com';
  vm.runInContext(fs.readFileSync(path.join(root,'latest-releases.js'),'utf8'),context);
  const song=window.CMD_SONGS.find(s=>s.id==='gimme-a-minute');
  const previous=window.CMD_SONGS.find(s=>s.id==='silence-is-violence');
  const entries=[song,song,previous].map((s,i)=>({songId:s.id,published:'2026-12-2'+(2-i),featured:true,href:s.experience}));
  for(const i of [0,7,7,3,8,9]){
    context.Math=Object.assign(Object.create(Math),{random:()=>(i+.5)/song.variants.length});
    const model=window.CMDLatestReleases.build({songs:[song,previous],entries,now:Date.parse('2027-01-01')});
    assert.deepEqual(ids(model.tracks),[song.id,previous.id]);
    assert.equal(model.tracks[0].audio,song.variants[i].audio);
    assert.equal(model.releaseCount,2);
  }
});

test('the new I Need Love single and the older mixes each keep their own playback title and artwork',()=>{
  const single=build('?song=i-need-love&version=one-more-try&share=1').cycle[0];
  assert.equal(single.title,'We Fall in Love Too Quickly');
  assert.equal(single.variantLabel,'One More Try edit');
  assert.match(single.audio,/we-fall-in-love-too-quickly\/one-more-try.mp3$/);
  assert.match(single.cover,/we-fall-in-love-too-quickly\/cover.jpg$/);
  const previous=build('?song=i-need-love&version=busker-mix-1&share=1').cycle[0];
  assert.equal(previous.title,'I Need Love');
  assert.equal(previous.variantLabel,'Busker Mix 1');
  assert.notEqual(previous.cover,single.cover);
});
