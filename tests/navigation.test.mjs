import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../worker/index.mjs';
import siteWorker from '../worker/site.mjs';
const origin='https://callmedaddy.musicsubject.com';
const env={ASSETS:{fetch:async request=>new Response(new URL(request.url).pathname)}};
test('generic Music visits consolidate on homepage search',async()=>{
 for(const route of ['/music/','/music','/music/?q=survival%20mode']){
  const response=await handleRequest(new Request(origin+route),env);
  assert.equal(response.status,302);
  const url=new URL(response.headers.get('location'));
  assert.equal(url.pathname,'/');assert.equal(url.hash,'#homeSearchForm');
  if(route.includes('q='))assert.equal(url.searchParams.get('q'),'survival mode');
 }
});
test('exact recordings and intentional radio routes retain their listening destination',async()=>{
 for(const query of ['?song=survival-mode&version=celtic-north-remix','?intent=surprise','?intent=think&seed=shared&share=1']){
  const response=await handleRequest(new Request(origin+'/music/'+query),env);
  assert.equal(response.status,200);assert.equal(await response.text(),'/music/');
 }
});
test('music aliases redirect before generic Music navigation or asset lookup',async()=>{
 const noAssets={ASSETS:{fetch:async()=>{throw new Error('Alias reached assets');}}};
 const routes=[
  ['satans.loan',['/music','/music/'],origin+'/satans-loan/'],
  ['music.frigging.link',['/','/music','/music/'],origin+'/'],
  ['music.fricking.link',['/','/music','/music/'],origin+'/']
 ];
 for(const [host,paths,target] of routes)for(const path of paths)for(const method of ['GET','HEAD']){
  const response=await handleRequest(new Request('https://'+host+path+'?song=wrong&redirect=https://example.com',{method}),noAssets);
  assert.equal(response.status,302);
  assert.equal(response.headers.get('location'),target);
  assert.equal(await response.text(),'');
 }
});
test('music subdomains reject unknown links and unsupported methods',async()=>{
 for(const host of ['music.frigging.link','music.fricking.link']){
  assert.equal((await handleRequest(new Request('https://'+host+'/missing'),env)).status,404);
  const response=await handleRequest(new Request('https://'+host+'/music',{method:'POST'}),env);
  assert.equal(response.status,405);
  assert.equal(response.headers.get('allow'),'GET, HEAD');
 }
});
test('the narrow satans.loan route leaves other paths with their current origin',async t=>{
 const upstream=new Response('<html>Existing domain page</html>',{headers:{'content-type':'text/html'}});
 const passthrough=t.mock.method(globalThis,'fetch',async()=>upstream);
 const request=new Request('https://satans.loan/musical');
 assert.equal(await siteWorker.fetch(request,env),upstream);
 assert.equal(passthrough.mock.calls[0].arguments[0],request);
});

test('Jokes keeps its music home and sends only the Christmas shortcuts to the puzzle start',async()=>{
 const entry='https://jokes.win';
 assert.equal((await handleRequest(new Request(entry),env)).headers.get('location'),origin+'/music/');
 for(const name of ['/xmas','/Christmas/','/christmas?step=6','/XMAS/'])for(const method of ['GET','HEAD']){
  const response=await handleRequest(new Request(entry+name,{method}),env);
  assert.equal(response.status,302);
  assert.equal(response.headers.get('location'),'https://xmas.jokes.win/heist');
 }
 assert.equal((await handleRequest(new Request('https://hiphop.bid/xmas'),env)).status,404);
});

test('the published lyric index keeps timestamps, breaks and separate recordings',async()=>{
 const {buildPlayerLyrics}=await import('../scripts/build-player-lyrics.mjs');
 const data=buildPlayerLyrics(false);
 const rows=Object.values(data);
 assert.ok(new Set(rows.map(row=>row.song)).size>=73);
 assert.equal(rows.find(s=>s.song==='motherfuckin-grinch').cues[0][0],6.93);
 assert.deepEqual(rows.find(s=>s.song==='krampus').cues.slice(0,2),[[4.44,'Santa?'],[5.36,'']]);
 assert.equal(rows.filter(s=>s.song==='nobody-wants-to-listen').length,5);
 assert.notDeepEqual(rows.find(s=>s.song==='nobody-wants-to-listen'&&s.version==='chant').lines,rows.find(s=>s.song==='nobody-wants-to-listen'&&s.version==='main').lines);
 assert.ok(rows.every(s=>s.cues?.length||s.lines?.length));
 assert.ok(rows.find(s=>s.song==='pull-me-like-that').lines[0].startsWith('Streetlight'));
 assert.ok(!rows.some(s=>s.song==='cut-from-the-same-fabric-instrumental'));
 const numbness=rows.filter(s=>s.song==='numbness-as-a-trap');
 assert.equal(numbness.length,4);
 const lyra=numbness.find(r=>r.version==='lyra');
 assert.ok(lyra.cues[0][0]>20 && lyra.cues[0][0]<22);
 assert.equal(lyra.cues.at(-1)[0],205.56);
 assert.equal(new Set(numbness.map(s=>s.cues[0][0]+':'+s.cues.at(-1)[0])).size,4);
 for(const row of numbness){
  const words=row.cues.map(([,text])=>text).filter(Boolean);
  assert.equal(words.length,48);
  assert.match(words[0],/^My mind/);
  assert.match(words[8],/^Ketamine, take me out of my head/);
  assert.match(words.at(-1),/letting it break$/);
  assert.doesNotMatch(words.join(' '),/stomp, stomp/i);
  assert.equal(row.cues.at(-1)[1],'');
 }
 for(const row of rows.filter(s=>s.song==='broke-my-mug-not-my-song'))assert.match(row.lines.join(' '),/\bmug\b/i);
 assert.ok(rows.find(s=>s.song==='namaste-hamster').lines.some(line=>/Namaste hamster/i.test(line)));
});
