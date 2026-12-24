// Run with NODE_PATH pointing to an installed Playwright package.
const {chromium}=require('playwright');
const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
(async()=>{
 const {loadCatalog}=await import('../../scripts/sync-song-links.mjs'); const expected=require('../app/src/main/assets/catalog-model.js').playable(loadCatalog().filter(song=>song.rotation!=='opt-in')).length;
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 let fresh=false,offline=false;
 await page.route('https://appassets.androidplatform.net/**',route=>{const file=path.join(root,'android/app/src/main',new URL(route.request().url()).pathname);const ext=path.extname(file);route.fulfill({body:fs.readFileSync(file),contentType:ext==='.js'?'application/javascript':ext==='.css'?'text/css':ext==='.png'?'image/png':'text/html'})});
 await page.route('https://callmedaddy.musicsubject.com/**',route=>{
   const pathname=new URL(route.request().url()).pathname;
   const file=path.join(root,pathname,pathname.endsWith('/')?'index.html':'');
   if(/\.(mp3|mp4)$/.test(pathname)){
     const bytes=fs.readFileSync(file),range=/bytes=(\d+)-(\d*)/.exec(route.request().headers().range||'');
     const start=Number(range?.[1]||0),end=Number(range?.[2]||bytes.length-1);
     const headers={'accept-ranges':'bytes'};
     if(range)headers['content-range']=`bytes ${start}-${end}/${bytes.length}`;
     return route.fulfill({body:bytes.subarray(start,end+1),headers,status:range?206:200,contentType:pathname.endsWith('mp3')?'audio/mpeg':'video/mp4'});
   }
   if(pathname.endsWith('/')||pathname.endsWith('.css'))return route.fulfill({path:file});
   if(pathname.endsWith('.json'))return fs.existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404});
   if(offline&&pathname.endsWith('.js'))return route.abort();
   if(pathname.endsWith('.js')) {if(!fs.existsSync(file))return route.fulfill({status:404});let body=fs.readFileSync(file,'utf8');if(fresh&&pathname==='/data/songs.js')body+='\nwindow.CMD_SONGS.unshift({id:"test-new-release",title:"Freshly added release",date:"2099-01-01",audio:"/new.mp3"});';return route.fulfill({body,contentType:'application/javascript'})}
   if(fs.existsSync(file))return route.fulfill({body:fs.readFileSync(file),contentType:pathname.endsWith('.png')?'image/png':'image/jpeg'});
   return route.fulfill({body:fs.readFileSync(path.join(root,'app/icon-192.png')),contentType:'image/png'});
 });
 await page.addInitScript(()=>{if(top!==self)return;window.commands=[];window.MusicSubjectNative={postMessage:s=>window.commands.push(JSON.parse(s))}});
 await page.goto('https://appassets.androidplatform.net/assets/index.html');
 await page.waitForFunction(()=>document.getElementById('catalogStatus').textContent.includes('updated just now'));
 assert.equal(await page.locator('.song').count(),expected);
 await page.locator('.song-start').first().click();let cmd=await page.evaluate(()=>commands.at(-1));assert.equal(cmd.type,'play');assert.equal(cmd.queue.length,expected);
 const queue=cmd.queue;
 await page.evaluate(q=>receivePlayback({track:q[0],queue:q,index:0,position:30,duration:135,playing:true,wantsPlayback:true,buffering:false}),queue);
 await page.screenshot({path:'/tmp/musicsubject-app-home.png'});
 await page.locator('#expand').click();assert.equal(await page.locator('#title').textContent(),queue[0].title);
 await page.locator('#next').click();assert.equal(await page.evaluate(()=>commands.at(-1).type),'next');
 await page.evaluate(q=>receivePlayback({track:q[2],queue:q,index:2,position:0,duration:180,playing:true,wantsPlayback:true}),queue);
 assert.equal(await page.locator('#title').textContent(),queue[2].title);
 await page.screenshot({path:'/tmp/musicsubject-app-player.png'});
 const appUrl=page.url();
 await page.evaluate(()=>commands.length=0);
 await page.tap('#story');
 await page.waitForSelector('#storyPage iframe');
 assert.equal(await page.locator('#storyPage iframe').getAttribute('src'),queue[2].experience);
 assert.equal(await page.evaluate(()=>closePanel()),true);
 assert.equal(await page.locator('#player').isVisible(),true);
 assert.deepEqual(await page.evaluate(()=>commands),[]);
 assert.equal(page.url(),appUrl);
 await page.locator('#saveTrack').click();await page.locator('#collapse').click();await page.locator('[data-filter=saved]').click();assert.equal(await page.locator('.song').count(),1);
 await page.locator('[data-filter=all]').click();fresh=true;await page.locator('#refresh').click();await page.waitForFunction(n=>document.querySelectorAll('.song').length===n,expected+1);
 assert.equal(await page.locator('.song strong').first().textContent(),'Freshly added release');
 assert.equal(await page.locator('#miniTitle').textContent(),queue[2].title,'catalogue refresh must not replace playing recording');
 await checkAlbum(page,appUrl);
 await checkEveryVideo(page);
 offline=true;await page.locator('#refresh').click();await page.waitForFunction(()=>document.getElementById('catalogStatus').textContent.includes('Could not refresh'));
 assert.equal(await page.locator('.song').count(),expected+1);
 await page.locator('#search').fill('turning');assert.ok(await page.locator('.song').count()>=1);
 assert.deepEqual(errors,[]);console.log('PASS: in-app stories, random album, Watch, catalogue load, playback commands, next-track metadata, favourites, new-song refresh, offline retention, search, mobile layout');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});

// Run node scripts/build-song-social.mjs first to assemble the picture streams.
// The audio element stands in for Media3 and publishes its measured time on
// the app's regular 500 ms cadence. No story command may reload or seek it.
async function checkAlbum(page,appUrl){
 const album='[data-song="gimme-a-minute"]';
 assert.equal(await page.locator(album).count(),1);
 await page.evaluate(()=>{window.originalRandom=Math.random;Math.random=()=>.45});
 await page.tap('#playLatest');
 const latest=await page.evaluate(()=>commands.at(-1).queue.filter(t=>t.songId==='gimme-a-minute'));
 assert.deepEqual(latest.map(t=>t.variantId),['onlygrans']);
 await page.tap(album+' .song-start');
 const queue=await page.evaluate(()=>{Math.random=originalRandom;return commands.at(-1).queue});
 assert.equal(queue[0].variantId,'onlygrans');
 assert.equal(queue.filter(t=>t.songId==='gimme-a-minute').length,1);
 await page.evaluate(async q=>{
   const audio=window.testAudio=new Audio(q[0].audio);
   await audio.play();
   audio.currentTime=48;
   window.tick=()=>receivePlayback({track:q[0],queue:q,index:0,position:audio.currentTime,sampledAt:Date.now(),
      duration:audio.duration,wantsPlayback:true,playing:!audio.paused,buffering:false});
   tick();window.publisher=setInterval(tick,500);
 },queue);
 await page.waitForFunction(()=>testAudio.currentTime>48.1&&!testAudio.seeking);
 await page.evaluate(()=>{
   commands.length=0;
   for(const name of ['pause','play','seeking','emptied','ended'])testAudio.addEventListener(name,()=>commands.push(name));
 });
 await page.tap('#expand');await page.tap('#story');
 assert.equal(await page.locator('#albumRows .cut').count(),10);
 assert.equal(await page.locator('#albumRows .watch').count(),10);
 assert.equal(await page.locator('.cut[aria-pressed=true] strong').textContent(),'OnlyGrans');
 assert.equal(await page.evaluate(()=>storyPanel.scrollWidth<=innerWidth),true);
 await page.screenshot({path:'/tmp/musicsubject-album.png'});
 await page.tap('[data-watch="onlygrans"]');
 await page.waitForFunction(()=>joining.hidden&&picture.muted&&!picture.paused&&Math.abs(picture.currentTime-testAudio.currentTime)<.15);
 await page.screenshot({path:'/tmp/musicsubject-watch.png'});
 await page.tap('#closePicture');
 await page.tap('#backStory');
 await page.tap('#collapse');
 await page.tap(album+' .more');
 await page.tap('#versionList button:last-child');
 assert.equal(await page.locator('.cut[aria-pressed=true] strong').textContent(),'OnlyGrans');
 assert.equal(page.url(),appUrl);
 assert.equal(page.context().pages().length,1);
 assert.deepEqual(await page.evaluate(()=>commands),[]);
 assert.equal(await page.evaluate(()=>!testAudio.paused&&testAudio.currentTime>48.2),true);
 await page.tap('[data-watch="july"]');
 const change=await page.evaluate(()=>commands.at(-1));
 assert.equal(change.type,'selectVersion');
 assert.equal(change.track.variantId,'july');
 assert.equal(change.cue,false);
 await page.evaluate(q=>{
   clearInterval(publisher);
   receivePlayback({queue:q,track:q[1],index:1,position:0,duration:170,wantsPlayback:true,playing:true,sampledAt:Date.now()});
 },queue);
 assert.equal(await page.locator('#storyPage iframe').getAttribute('src'),queue[1].experience);
 assert.equal(await page.locator('#picture').getAttribute('src'),null);
 await page.evaluate(q=>{
   const update=i=>receivePlayback({queue:q,track:q[i],index:i,position:12,duration:120,wantsPlayback:true,playing:true,sampledAt:Date.now()});
   update(0);update(1);update(0);
 },queue);
 assert.equal(await page.locator('.cut[aria-pressed=true] strong').textContent(),'OnlyGrans');
 await page.evaluate(q=>{
   receivePlayback({queue:q,track:q[1],index:1,position:12,duration:120,wantsPlayback:true,playing:true,sampledAt:Date.now()});
   while(storyPanel.open)closePanel();testAudio.pause();
 },queue);
 assert.equal(await page.locator('#miniTitle').textContent(),queue[1].title);
 await page.evaluate(()=>{if(commands.some(c=>c.type==='open'))throw Error('Story launched a browser')});
}

async function checkEveryVideo(page){
 const {song}=require('../../content/releases/2026-12-22-gimme-a-minute.json');
 const M=require('../app/src/main/assets/catalog-model.js');
 for(const v of song.variants){
   const track=M.track(song,v);
   await page.evaluate(async track=>{
     const a=window.testAudio=new Audio(track.audio);
     await a.play();a.currentTime=35;
     window.tick=()=>receivePlayback({track,queue:[track],index:0,position:a.currentTime,sampledAt:Date.now(),
        duration:a.duration,playing:!a.paused,wantsPlayback:!a.paused});
     tick();window.publisher=setInterval(tick,500);
   },track);
   await page.waitForFunction(()=>!testAudio.seeking&&testAudio.currentTime>35.1);
   await page.evaluate(()=>commands.length=0);
   await page.tap('#expand');await page.tap('#story');
   const row=page.locator('.cut[aria-pressed=true]');
   assert.equal(await row.getAttribute('data-audio'),track.audio);
   await page.tap('[data-watch="'+v.id+'"]');
   const synced=()=>page.waitForFunction(src=>picture.src===src&&!picture.paused&&picture.muted&&joining.hidden&&
     Math.abs(picture.currentTime-testAudio.currentTime)<.15, M.url(v.video.replace(/\.mp4$/,'.picture.mp4')));
   await synced();
   if(v.id==='mostly'){
     await page.evaluate(()=>{testAudio.pause();tick()});
     await page.waitForFunction(()=>picture.paused);
     await page.evaluate(async()=>{testAudio.currentTime=60;await testAudio.play();tick()});
     await synced();
   }
   assert.equal(await page.evaluate(()=>closePanel()),true);
   assert.equal(await page.locator('#albumView').isVisible(),true);
   assert.equal(await page.evaluate(()=>closePanel()),true);
   assert.equal(await page.evaluate(()=>!testAudio.paused),true);
   assert.deepEqual(await page.evaluate(()=>commands),[]);
   await page.evaluate(()=>{clearInterval(publisher);testAudio.pause()});
   await page.tap('#collapse');
   console.log('Playing, story, synchronized Watch and Back',v.id);
 }
}
