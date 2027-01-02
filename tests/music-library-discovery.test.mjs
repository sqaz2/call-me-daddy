import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {loadCatalog} from '../scripts/sync-song-links.mjs';
import {buildCatalog,filterCatalog,makeQueue,shareURL,trackKey,GROUPS} from '../library/model.mjs';
import {buildLibraryCatalog} from '../library/catalog.mjs';
import {canonicalLibrarySongId} from '../library/identities.mjs';
import {ARCHIVE_SONGS} from '../library/archive.mjs';
import {STARMUFF_TRACKS} from '../data/starmuff-playlist.mjs';
import {parseBrief,resolveShortlist,shortlistCSV,detailCoverage} from '../library/discovery.mjs';
import {librarySocial} from '../worker/library.mjs';
const sources=loadCatalog(),catalog=buildLibraryCatalog(sources,STARMUFF_TRACKS),tracks=catalog.flatMap(s=>s.tracks);
test('every published catalogue entry and exact audio version is discoverable, alongside existing archive music',()=>{
 for(const s of [...sources,...ARCHIVE_SONGS,...STARMUFF_TRACKS]){
  const found=catalog.find(x=>x.id===canonicalLibrarySongId(s.id));assert.ok(found,s.id);
  for(const v of s.variants?.some(v=>v.audio)?s.variants.filter(v=>v.audio):s.audio?[{id:'main',audio:s.audio}]:[])assert.equal(found.tracks.find(t=>t.variantId===v.id)?.audio,v.audio);
 }
 assert.equal(new Set(tracks.map(trackKey)).size,tracks.length);
 assert.equal(catalog.length,150);
 assert.equal(tracks.filter(t=>t.audio).length,216);
 assert.equal(tracks.filter(t=>t.external).length,3);
 assert.ok(!tracks.some(t=>t.audio?.includes('audiobook')||t.songId==='unwritten-skies-ambience'));
 assert.ok(catalog.every(s=>s.groups.some(id=>GROUPS.some(g=>g.id===id&&g.kind==='mood'))));
});
test('Back to Your Name keeps both recordings under the 2–4 minute filter',()=>{
 const results=length=>filterCatalog(catalog,{q:'Back to Your Name',length}).find(s=>s.id==='back-to-your-name');
 const cuts=results('medium').visibleTracks;
 assert.deepEqual(Object.fromEntries(cuts.map(t=>[t.variantId,Math.round(t.facts.seconds)])),{main:223,lyra:210});
 assert.equal(results('short'),undefined);
 assert.equal(results('long'),undefined);
});
test('genre search follows the exact version and does not mistake a subject for a genre',()=>{
 assert.ok(!filterCatalog(catalog,{genre:'trap'}).some(s=>s.id==='numbness-as-a-trap'));
 const trap=filterCatalog(catalog,{q:'trap'}).find(s=>s.id==='keep-moving');assert.deepEqual(trap.visibleTracks.map(t=>t.variantId),['v2','trap-mix']);
 const gospel=filterCatalog(catalog,{genre:'gospel'}).find(s=>s.id==='this-is-my-story');assert.deepEqual(gospel.visibleTracks.map(t=>t.variantId),['gospel']);
 assert.ok(filterCatalog(catalog,{genre:'dubstep'}).some(s=>s.id==='canadian-crop-dusting'));
 assert.ok(filterCatalog(catalog,{genre:'hiphop'}).some(s=>s.id==='cheap-to-inform'));
 assert.deepEqual(filterCatalog(catalog,{genre:'country'}).map(s=>s.id).sort(),['ashes-in-eastwood','big-dick-willy']);
});
test('combined filters are strict and unknown durations or vocals do not pass',()=>{
 const result=filterCatalog(catalog,{mood:'motivational',genre:'dubstep',length:'medium'});
 assert.ok(result.length);for(const s of result)for(const t of s.visibleTracks){assert.ok(t.groups.includes('motivational')&&t.groups.includes('dubstep'));assert.ok(t.facts.seconds>120&&t.facts.seconds<=240);}
 const shortSoundtracks=filterCatalog(catalog,{group:'starmuff',length:'short'});assert.ok(shortSoundtracks.length);assert.ok(shortSoundtracks.flatMap(s=>s.visibleTracks).every(t=>t.facts.seconds>0&&t.facts.seconds<=120));
 const unknown=buildCatalog([{id:'unknown-length',title:'Unknown length',audio:'/fixture-with-no-duration.mp3'}]);assert.equal(filterCatalog(unknown,{length:'short'}).length,0);
 assert.ok(filterCatalog(catalog,{q:'no vocals'}).flatMap(s=>s.visibleTracks).every(t=>t.vocals==='instrumental'));
 assert.ok(filterCatalog(catalog,{q:'hopeful without comedy'}).every(s=>s.visibleTracks.every(t=>!t.groups.includes('comedy'))));
});
test('search score reports matched and undocumented criteria instead of inventing quality',()=>{
 const result=filterCatalog(catalog,{q:'hopeful dubstep xylophone'}),first=result[0].visibleTracks[0];
 assert.equal(first.match.score,67);assert.deepEqual(first.match.missing,['xylophone']);assert.equal(first.match.matched.length,2);
 assert.equal(parseBrief('no vocals').vocals,'instrumental');
 const info=detailCoverage(first);assert.ok(info.available<info.total);assert.equal(info.checks.find(x=>x[0]==='Master & publishing clearance')[1],false);
});
test('external versions never inherit a parent audio file or enter playback queues',()=>{
 const external=catalog.find(s=>s.id==='i-need-love').tracks.filter(t=>t.external);assert.equal(external.length,2);assert.ok(external.every(t=>!t.audio));
 const first=tracks.find(t=>t.audio&&!t.manualOnly),queue=makeQueue(catalog,first);assert.ok(queue.every(t=>t.audio&&!t.external));assert.ok(queue.slice(1).every(t=>!t.manualOnly));
 assert.deepEqual(makeQueue(catalog,external[0]),[]);
 assert.ok(!queue.some(t=>['source-vocals','rough-copy'].includes(t.variantId)));
});
test('shortlist shares preserve exact versions and filters, reject unknown keys, and export safe cells',()=>{
 const song=catalog.find(s=>s.id==='big-dick-willy'),keys=song.tracks.map(trackKey),selected=resolveShortlist([...keys,keys[0],'bad:missing'],catalog);assert.equal(selected.length,2);
 const url=new URL(shareURL({mood:'comedy',genre:'country',scene:'comic',length:'short',vocals:'vocal',picks:keys}));assert.deepEqual(url.searchParams.getAll('pick'),keys);assert.equal(url.searchParams.get('genre'),'country');
 const social=librarySocial(url,null);assert.equal(social.canonical,url.href);assert.match(social.title,/Shortlist/);
 const csv=shortlistCSV([{...selected[0],title:'=HYPERLINK("bad")'}],t=>shareURL({track:t}));assert.match(csv,/"'=HYPERLINK/);assert.match(csv,/version=main/);
});
test('archived source recordings and their exact social previews keep their identity',()=>{
 const s=ARCHIVE_SONGS[0],v=s.variants[1],social=librarySocial(new URL(shareURL({track:{songId:s.id,variantId:v.id}})),null);assert.match(social.title,/nuRide Away.*Vocal Fix Cut/);assert.ok(social.image.endsWith('nuride-car.webp'));
});
test('measured facts belong to existing unchanged files and all local recording lengths are measured',()=>{
 for(const t of tracks.filter(t=>t.audio&&!t.audio.startsWith('/media/starmuff/'))){assert.ok(t.facts?.seconds>0,trackKey(t));const file=path.resolve(new URL('..',import.meta.url).pathname,'.'+t.audio);assert.equal(fs.statSync(file).size,t.facts.bytes,trackKey(t)+' changed; run measure-library-audio.mjs');}
});


test('exact song titles rank before broader mood matches, even when their words are also concepts',()=>{
 for(const title of ['I Need Love','Numbness as a Trap','Keep Moving']){
  const first=filterCatalog(catalog,{q:title})[0];
  assert.equal(first.title,title);
  assert.equal(first.match.exactTitle,true);
  assert.deepEqual(first.match.matched,['Exact title']);
 }
});

test('browse moods and dropdowns share one filter; comedy replaces cinematic',()=>{
 const broad=filterCatalog(catalog,{mood:'comedy'});
 assert.equal(broad.length,22);
 assert.ok(broad.some(song=>song.id==='krampus'));
 assert.deepEqual(filterCatalog(catalog,{group:'cinematic',mood:'comedy'}).map(s=>s.id),broad.map(s=>s.id));
 assert.deepEqual(filterCatalog(catalog,{group:'comedy'}).map(s=>s.id),broad.map(s=>s.id));
 assert.deepEqual(filterCatalog(catalog,{group:'comedy',genre:'country'}).map(s=>s.id).sort(),['ashes-in-eastwood','big-dick-willy']);
 assert.equal(filterCatalog(catalog,{group:'starmuff',mood:'comedy'}).length,0); // real collections remain explicit
});
test('titles, former titles and exact versions survive punctuation and partial searches',()=>{
 for(const [q,id,version] of [["Twas the Tism M'Lord",'twas-the-tism-mlord'],['five note theme','five-note-theme'],['set a table for two','set-a-table-for-two'],['Need Love','i-need-love'],['Close My Eyes','2010-wows','close-my-eyes-ai-mix'],['Round the Bend','archive-crocodile-shoes'],['YouTube Release','the-musician-police']]){
  const first=filterCatalog(catalog,{q})[0];assert.equal(first?.id,id,q);if(version)assert.equal(first.visibleTracks[0].variantId,version);
 }
 for(const song of catalog)assert.equal(filterCatalog(catalog,{q:song.title})[0]?.id,song.id,song.title);
 assert.deepEqual(filterCatalog(catalog,{q:'gospel'}).map(s=>s.id),filterCatalog(catalog,{genre:'gospel'}).map(s=>s.id));
 assert.ok(!filterCatalog(catalog,{q:'trap'}).some(s=>s.id==='numbness-as-a-trap'));
});
test('verified external title and existing style metadata are indexed without guessing unknown genres',()=>{
 const external=catalog.find(s=>s.id==='the-musician-police');assert.equal(external.title,'The Musician Police (feat. Call Me Daddy)');assert.equal(external.tracks[0].externalUrl,'https://www.youtube.com/watch?v=7rI2MtnRsaA');assert.ok(external.tracks[0].genres.includes('dubstep'));assert.ok(!catalog.some(s=>s.id==='youtube-W47ebCMfrBI'));
 assert.match(librarySocial(new URL(shareURL({track:external.tracks[0]})),null).title,/The Musician Police/);
 assert.ok(catalog.find(s=>s.id==='survival-mode').tracks.every(t=>t.genres.includes('hiphop')));
 assert.ok(catalog.find(s=>s.id==='eternal-room').tracks.every(t=>t.genres.includes('rock')));
});
test('project enquiry carries the exact recording, brief and a useful empty-shortlist path',async()=>{
 const {inquiryText}=await import('../library/discovery.mjs');
 const t=catalog.find(s=>s.id==='big-dick-willy').tracks[1];
 const text=inquiryText([t],'Wedding scene; 20 seconds; Friday deadline',t=>shareURL({track:t}));
 assert.match(text,/Wedding scene; 20 seconds; Friday deadline/);assert.ok(text.includes(t.variantLabel));assert.ok(text.includes('version='+t.variantId));assert.match(text,/availability, pricing/);
 assert.match(inquiryText([],'',()=>''),/suggestions for the brief above/);
});

test('duplicate Musician Police links, saved picks and searches resolve to one entry',async()=>{
 const {handleLibrary}=await import('../worker/library.mjs');
 for(const q of ['@Dubstep','YouTube Release','The Musician Police'])assert.equal(filterCatalog(catalog,{q})[0].id,'the-musician-police');
 assert.equal(resolveShortlist(['youtube-W47ebCMfrBI:main','the-musician-police:main'],catalog).length,1);
 assert.equal(resolveShortlist(['youtube-W47ebCMfrBI:main'],catalog)[0].songId,'the-musician-police');
 const old='https://library.musicsubject.com/?song=youtube-W47ebCMfrBI&version=main&pick=youtube-W47ebCMfrBI%3Amain';
 const response=await handleLibrary(new Request(old),{});assert.equal(response.status,308);
 const destination=new URL(response.headers.get('location'));assert.equal(destination.searchParams.get('song'),'the-musician-police');assert.deepEqual(destination.searchParams.getAll('pick'),['the-musician-police:main']);
 assert.equal(new URL(shareURL({track:{songId:'youtube-W47ebCMfrBI',variantId:'main'}})).searchParams.get('song'),'the-musician-police');
});

test('nuRide Away opens on the Ultimate Cut and retains the earlier recordings under one title',()=>{
 const id='archive-nuride-away';
 const entries=catalog.filter(s=>s.id===id);
 assert.equal(entries.length,1);
 const [cut,heavy,fix,source]=entries[0].tracks;
 assert.equal(cut.variantId,'ultimate-cut');
 assert.equal(cut.artist,'Call Me Daddy');
 assert.equal(cut.audio,'/media/songs/2026/12/nuride-away/ultimate-cut.mp3');
 assert.equal(cut.cover,'/media/songs/2026/12/nuride-away/cover.jpg');
 assert.equal(cut.facts.bytes,fs.statSync('.'+cut.audio).size);
 assert.equal(cut.facts.seconds,214.32);
 assert.deepEqual([heavy,fix,source].map(t=>t.variantId),['heavyweight-dubstep','vocal-fix','source-vocals']);
 assert.equal(heavy.artist,'MusicSubject');
 assert.ok(heavy.cover.endsWith('/nuride-shark.webp'));
 assert.ok(fix.cover.endsWith('/nuride-car.webp'));
 assert.equal(source.manualOnly,true);
 assert.deepEqual(sources.find(s=>s.id===id).variants.map(v=>v.id),['ultimate-cut']);
 const index={schemaVersion:1,pages:{},songs:{[id]:{defaultVersion:cut.variantId,versions:{[cut.variantId]:{title:'nuRide Away (Ultimate Cut)',image:'https://callmedaddy.musicsubject.com'+cut.cover}}}}};
 const preview=librarySocial(new URL('https://library.musicsubject.com/?song='+id),index);
 assert.ok(preview.image.endsWith(cut.cover));
 assert.ok(preview.canonical.includes('version=ultimate-cut'));
});
test('One More Try keeps the original four recordings and gets its own cover, number and exact player link',()=>{
 const id='i-need-love',song=sources.find(s=>s.id===id);
 const versions=song.variants.filter(v=>v.audio);
 const {rows}=JSON.parse(fs.readFileSync(new URL('../data/song-links.json',import.meta.url)));
 const links=rows.filter(row=>row.number===24);
 assert.deepEqual(links.map(row=>row.version),['busker-mix-1','busker-mix-2','ska-punk-street-corner-7m12','dubstep-cinematic-terror','one-more-try']);
 const latest=versions.find(v=>v.id==='one-more-try');
 assert.equal(latest.title,'We Fall in Love Too Quickly');
 assert.equal(latest.cover,'/media/songs/2026/12/we-fall-in-love-too-quickly/cover.jpg');
 assert.equal(links.at(-1).audio,latest.audio);
 assert.equal(links.at(-1).target,'/music/?song=i-need-love&version=one-more-try&share=1');
 assert.equal(versions.filter(v=>v.cover!==latest.cover).length,4);
 assert.equal(tracks.find(t=>t.songId===id&&t.variantId==='one-more-try').facts.seconds,211.34);
});
test('The Tune of Magical Song keeps the remaster on slot 1 and the single on slot 2',async()=>{
 const id='the-tune-of-magical-song';
 const [song]=sources.filter(s=>s.id===id);
 assert.equal(sources.filter(s=>s.id===id).length,1);
 const {rows}=JSON.parse(fs.readFileSync(new URL('../data/song-links.json',import.meta.url)));
 const links=rows.filter(row=>row.number===49);
 assert.deepEqual(links.map(row=>[row.slot,row.version]),[[1,'deep-dark-dubstep-drop-remastered'],[2,'single-edit']]);
 const [single,remaster]=song.variants;
 assert.equal(single.audio,links[1].audio);
 assert.equal(song.cover,single.cover);
 assert.equal(remaster.audio,links[0].audio);
 assert.notEqual(single.cover,remaster.cover);
 assert.equal(links[1].target,'/music/?song='+id+'&version=single-edit&share=1');
 assert.equal(tracks.find(t=>t.songId===id&&t.variantId===single.id).facts.seconds,150.22);
 const {buildPlayerLyrics}=await import('../scripts/build-player-lyrics.mjs');
 const lyrics=buildPlayerLyrics(false);
 assert.equal(single.lyricText,lyrics[single.audio].cues.map(([,line])=>line).join('\n').trim());
 assert.equal(remaster.lyricText,undefined);
 assert.deepEqual(lyrics[single.audio].cues[0],[0.82,'I feel like']);
 assert.deepEqual(lyrics[single.audio].cues.at(-1),[140.12,'']);
 assert.ok(lyrics[remaster.audio].lines.length);
});

test('Is It Real × Check Your Bag keeps both mixes under one song with the same words in different orders',()=>{
 const id='is-it-real-x-check-your-bag';
 const song=catalog.find(s=>s.id===id);
 const mix=song.tracks.find(t=>t.variantId==='story-mix');
 assert.equal(mix.audio,'/media/songs/2026/12/'+id+'/story-mix.mp3');
 assert.equal(mix.experience,'/'+id+'/?version=story-mix');
 assert.equal(mix.facts.seconds,322.58);
 assert.equal(song.tracks[0].variantId,'full-mix');
 const full=song.tracks.find(t=>t.variantId==='full-mix');
 assert.equal(full.audio,'/media/songs/2026/12/'+id+'/full-mix.mp3');
 assert.equal(full.facts.seconds,330.05);
 assert.notEqual(full.cover,mix.cover);
 const otherCues=JSON.parse(fs.readFileSync(full.lyricCues,'utf8'));
 const words=rows=>rows.map(row=>row[1]).filter(Boolean).sort();
 assert.deepEqual(words(otherCues),words(JSON.parse(fs.readFileSync(mix.lyricCues,'utf8'))));
 assert.deepEqual(otherCues.filter(([time])=>time>=274&&time<278),[
  [274.47,'Who knows?'],[277.14,'Maybe the moon knows, maybe it’s a guess,']
 ]);
 assert.ok(filterCatalog(catalog,{mood:'comedy'}).some(s=>s.id===id));
 const cues=JSON.parse(fs.readFileSync(mix.lyricCues,'utf8'));
 const lyrics=JSON.parse(fs.readFileSync('content/releases/2026-12-30-'+id+'.json','utf8')).lyrics.text;
 assert.deepEqual(otherCues.map(([,line])=>line).filter(Boolean),lyrics.split('\n').filter(line=>line&&!line.startsWith('[')));
 const bridge='Ass with a grin, but respect what you hear—';
 assert.deepEqual(cues.find(([s])=>s===224.95),[224.95,bridge]);
 assert.deepEqual(otherCues.find(([s])=>s===239.83),[239.83,bridge]);
 assert.equal(cues.filter(([,line])=>line).length,87);
 assert.deepEqual(cues.filter(([time])=>time>=267&&time<271),[
  [267.03,'Who knows?'],[269.74,'Maybe the moon knows, maybe it’s a guess,']
 ]);
});
test('Music, Music has one short Replay Mix and keeps its own measured audio',()=>{
 const song=catalog.find(s=>s.id==='music-music');
 assert.equal(song.tracks.length,1);
 const [track]=song.tracks;
 assert.equal(track.variantId,'main');
 assert.equal(track.audio,'/media/songs/2027/01/music-music/Music-Music.mp3');
 assert.equal(track.facts.seconds,105.64);
 assert.equal(track.facts.bytes,4226695);
 assert.equal(track.analysis.sourceSha256,'f2e1e959862e1708dceaedc61a335b3e26ac9af088b757b033aab072ba49b6bf');
 assert.equal(createHash('sha256').update(fs.readFileSync('.'+track.audio)).digest('hex'),track.analysis.sourceSha256);
 assert.ok(song.groups.includes('feel-good'));
});
