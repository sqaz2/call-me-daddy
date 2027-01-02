const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');

(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const base=process.env.BASE_URL||'http://127.0.0.1:8765';
  await require('./check-song-video-browser.cjs')(browser, base);
  // The full mix must survive mode changes even on builds without H.264.
  const release=await context.newPage();
  release.on('pageerror',error=>errors.push(error.message));
  await release.goto(base+'/giant-footsteps/');
  await release.locator('#releasePlay').tap();
  await release.waitForFunction(()=>window.CMDUniversalPlayer.getMedia()?.currentTime>.1);
  const hasDecoder=await release.evaluate(()=>{
    const player=window.CMDUniversalPlayer;
    player.control('pause');
    player.control('seek',23);
    window.originalMix=player.getMedia();
    window.mixInterruptions=[];
    for(const type of ['pause','loadstart','emptied']){
      window.originalMix.addEventListener(type,()=>window.mixInterruptions.push(type));
    }
    return !!document.querySelector('#film').canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"');
  });
  await release.waitForFunction(()=>!window.originalMix.seeking);
  await release.locator('#showVideo').tap();
  if(hasDecoder)await release.waitForFunction(()=>{
    const film=document.querySelector('#film');
    return film.readyState>=2 && film.muted && film.paused && Math.abs(film.currentTime-23)<.1;
  });
  assert.equal(await release.evaluate(()=>window.originalMix.paused && Math.abs(window.originalMix.currentTime-23)<.1),true);
  await release.locator('#showSong').tap();
  await release.locator('#releasePlay').tap();
  await release.waitForFunction(()=>window.originalMix.currentTime>23.2);
  await release.evaluate(()=>window.mixInterruptions.length=0);
  await release.locator('#showVideo').tap();
  if(hasDecoder)await release.waitForFunction(()=>{
    const film=document.querySelector('#film');
    return !film.paused && film.muted && film.readyState>=2 && Math.abs(film.currentTime-window.originalMix.currentTime)<.2;
  });
  await release.locator('#showSong').tap();
  assert.equal(await release.evaluate(()=>window.CMDUniversalPlayer.getMedia()===window.originalMix &&
    !window.originalMix.paused && window.originalMix.currentTime>23 && document.querySelector('#guide').paused),true);
  assert.deepEqual(await release.evaluate(()=>window.mixInterruptions),[]);
  assert.equal(context.pages().length,2);
  assert.equal(release.frames().length,1);
  console.log('Giant Footsteps inline switching passed. MP4 decoder available:',hasDecoder);
  await release.close();
  const selected='/music/?song=survival-mode&version=celtic-north-remix';
  await page.goto(base+selected,{waitUntil:'load'});
  assert.equal(await page.evaluate(()=>[...document.querySelectorAll('audio')].some(a=>!a.paused)),false);
  await page.locator('#listenPlay').click();
  await page.waitForFunction(()=>window.CMDUniversalPlayer.getMedia()?.currentTime>0.1);
  // Simulate a hidden media interruption and then a real lock-screen Pause.
  const wake=async manual=>page.evaluate(async manual=>{
    const controller=window.CMDUniversalPlayer,media=controller.getMedia();
    const time=media.currentTime,source=media.src;
    const visibility=value=>{
      Object.defineProperty(document,'visibilityState',{configurable:true,value});
      document.dispatchEvent(new Event('visibilitychange'));
    };
    visibility('hidden');
    if(manual)controller.control('pause');else media.pause();
    await new Promise(resolve=>setTimeout(resolve,70));
    visibility('visible');
    delete document.visibilityState;
    await new Promise(resolve=>setTimeout(resolve,180));
    return controller.getMedia()===media&&media.src===source&&media.paused===manual&&media.currentTime>=time;
  },manual);
  assert.equal(await wake(false),true,'interrupted playback resumes in place');
  assert.equal(await wake(true),true,'intentional pause survives unlock');
  await page.locator('#listenPlay').click();
  await page.waitForFunction(()=>!window.CMDUniversalPlayer.getMedia().paused);
  const dock=page.getByRole('region',{name:'Site-wide music player',exact:true});
  await dock.getByRole('button',{name:'Like Survival Mode',exact:true}).click();
  assert.equal(await dock.locator('.cmd-universal-like').getAttribute('aria-pressed'),'true');
  const source=await page.evaluate(()=>window.CMDUniversalPlayer.getMedia().src);
  await page.getByRole('link',{name:'Search songs',exact:true}).click();
  await page.waitForFunction(()=>[...document.querySelectorAll('iframe')].some(f=>f.contentDocument?.getElementById('liked-songs')));
  const home=page.frames().find(f=>f.parentFrame()&&new URL(f.url()).pathname==='/');
  assert.ok(home,'Home opens while the original audio keeps playing');
  const liked=home.locator('#liked-songs .home-song-open');
  assert.equal(await liked.count(),1);
  assert.equal(await liked.getAttribute('href'),selected);
  assert.ok((await liked.textContent()).includes('Earlier Celtic North Remix'));
  await dock.getByRole('button',{name:'Unlike Survival Mode',exact:true}).click();
  await home.locator('#liked-songs').waitFor({state:'detached'});
  await dock.getByRole('button',{name:'Like Survival Mode',exact:true}).click();
  await home.locator('#liked-songs').waitFor();
  assert.equal(await page.evaluate(()=>window.CMDUniversalPlayer.getMedia().src),source);

  // A visit to Home must not become the selected recording's own destination.
  await dock.locator('.cmd-universal-title').click();
  await page.waitForURL(url=>url.pathname+url.search===selected);
  assert.equal(await page.evaluate(()=>window.CMDUniversalPlayer.getMedia().src),source);
  assert.equal(await page.evaluate(()=>window.CMDUniversalPlayer.getMedia().paused),false);
  await page.waitForFunction(()=>document.querySelector('.cmd-universal-player').classList.contains('cmd-swipe-target'));
  const touch=await context.newCDPSession(page);
  const gesture=async(locator,dx,dy=0)=>{
   const rect=await locator.boundingBox();assert.ok(rect);
   const x=dx<0?rect.x+rect.width-16:rect.x+16,y=rect.y+rect.height/2;
   await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   for(let i=1;i<=6;i++)await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/6,y:y+dy*i/6}]});
   await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  };
  const title=dock.locator('.cmd-universal-title');
  await gesture(title,-135);
  await page.waitForFunction(first=>window.CMDUniversalPlayer.getMedia()?.src!==first&&window.CMDUniversalPlayer.getMedia()?.currentTime>0.1,source);
  const next=await page.evaluate(()=>window.CMDUniversalPlayer.getMedia().src);
  await page.waitForFunction(()=>new URL(location.href).pathname!=='/music/');
  assert.equal(await page.evaluate(()=>window.CMDUniversalPlayer.getMedia().paused),false,'A swipe must not also click Pause');
  await page.evaluate(()=>{window.CMDUniversalPlayer.getMedia().currentTime=10});
  await gesture(title,135);
  await page.waitForFunction(first=>window.CMDUniversalPlayer.getMedia()?.src===first&&!window.CMDUniversalPlayer.getMedia().paused,source);
  await page.waitForURL(url=>url.pathname+url.search===selected);
  assert.notEqual(source,next);
  await gesture(title,-10,-75);
  assert.equal(await page.evaluate(()=>window.CMDUniversalPlayer.getMedia().src),source,'Vertical scrolling must not change songs');
  const progress=dock.getByRole('slider',{name:'Seek through song'});
  await gesture(progress,110);
  assert.equal(await page.evaluate(()=>window.CMDUniversalPlayer.getMedia().src),source,'Seeking must not skip');
  assert.ok(await page.evaluate(()=>window.CMDUniversalPlayer.getMedia().currentTime>5));
  assert.ok(await dock.locator('.cmd-universal-times').isVisible());
  assert.equal(await page.locator('.cmd-universal-player:visible').count(),1);
  assert.equal(await page.evaluate(()=>[document,...[...document.querySelectorAll('iframe')].map(f=>f.contentDocument)].filter(Boolean).flatMap(d=>[...d.querySelectorAll('audio')]).filter(a=>!a.paused&&!a.ended).length),1);

  // Exact likes persist on another load, and the footer clears the expanded dock.
  await page.goto(base+'/',{waitUntil:'load'});
  await page.locator('#liked-songs .home-song-open').waitFor();
  assert.equal(await page.locator('#liked-songs .home-song-open').getAttribute('href'),selected);
  await page.goto(base+selected,{waitUntil:'load'});
  await page.locator('#listenPlay').click();
  await page.waitForFunction(()=>window.CMDUniversalPlayer.getMedia()?.currentTime>0.1);
  await page.getByRole('link',{name:'Search songs',exact:true}).click();
  await page.waitForFunction(()=>[...document.querySelectorAll('iframe')].some(f=>f.contentDocument?.getElementById('liked-songs')));
  await dock.getByText('Up next & listening options',{exact:true}).click();
  await page.setViewportSize({width:320,height:720});
  const browsed=page.frames().find(f=>f.parentFrame()&&new URL(f.url()).pathname==='/');
  // The Search songs link has a fragment. Wait for the destination and
  // its initial anchor scroll before measuring the bottom of the page.
  await browsed.waitForLoadState('load');
  await browsed.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  // Resizing and expanding the dock update iframe clearance on the next animation
  // frame. A fixed padding threshold can match the previous viewport's layout.
  await browsed.waitForFunction(()=>{
   const panel=parent.document.querySelector('.cmd-universal-player').getBoundingClientRect();
   return parseFloat(getComputedStyle(document.body).paddingBottom)>=parent.innerHeight-panel.top;
  });
  fs.mkdirSync('/tmp/replay-qa',{recursive:true});
  try{
   await browsed.waitForFunction(()=>{
    window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});
    const panel=parent.document.querySelector('.cmd-universal-player').getBoundingClientRect();
    const footer=document.querySelector('footer').getBoundingClientRect();
    return Math.abs(document.documentElement.scrollHeight-innerHeight-scrollY)<2&&footer.bottom+frameElement.getBoundingClientRect().top<=panel.top;
   },null,{timeout:5000});
  }finally{
   console.log('Expanded player layout',JSON.stringify({panel:await dock.boundingBox(),footer:await browsed.locator('footer').boundingBox(),frame:await browsed.evaluate(()=>({padding:getComputedStyle(document.body).paddingBottom,scrollY,scrollHeight:document.documentElement.scrollHeight,innerHeight}))}));
   await page.screenshot({path:'/tmp/replay-qa/player-swipe-likes-mobile.png'});
  }
  const panel=await dock.boundingBox(),footer=await browsed.locator('footer').boundingBox();
  assert.ok(panel.y>=0&&panel.y+panel.height<=720,'Expanded dock stays inside a narrow viewport');
  assert.ok(footer.y+footer.height<=panel.y,'The footer remains above the expanded player');
  assert.equal(await browsed.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  // An HDMI laptop can have only 600 CSS pixels left after browser chrome.
  // Exercise the real paused owner and a separate, foreground release page.
  await page.keyboard.press('Escape');
  await page.setViewportSize({width:1280,height:610});
  await page.evaluate(()=>window.CMDPersistentSite.open('/motherfuckin-grinch/'));
  await page.waitForFunction(()=>[...document.querySelectorAll('iframe')].some(f=>f.contentDocument?.getElementById('cinema')&&f.contentDocument.readyState==='complete'));
  const cinema=page.frames().find(f=>f.parentFrame()&&new URL(f.url()).pathname==='/motherfuckin-grinch/');
  await dock.getByRole('button',{name:'Pause',exact:true}).click();
  assert.ok((await dock.boundingBox()).height<=64,'The desktop transport takes just one row');
  assert.equal(await page.locator('.cmd-site-session-pill:visible').count(),0);
  await dock.locator('.cmd-close').click();
  await dock.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>window.CMDUniversalPlayer.getMedia().paused),true);
  assert.equal(new URL(page.url()).pathname,'/motherfuckin-grinch/');
  await cinema.locator('#play').click();
  await dock.waitFor();
  await dock.locator('.cmd-show-lyrics').click();
  await dock.locator('.cmd-lyric-lines button').nth(2).click();
  await page.waitForFunction(()=>window.CMDUniversalPlayer.getMedia().currentTime>=10.46);
  // Isolate layout from CI browser codec support.
  await cinema.locator('#cinema').evaluate(el=>{el.hidden=false});
  await dock.waitFor({state:'hidden'});
  await cinema.locator('#cinema').evaluate(el=>{el.hidden=true});
  await dock.waitFor();
  assert.equal(await dock.locator('.cmd-lyric-panel').isVisible(),false);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({exactVersionLike:true,homeLikesUpdate:true,likesPersist:true,returnToSong:true,swipeNextPrevious:true,verticalAndSeekSafe:true,oneAudioOwner:true,narrowPlayerAndFooterFit:true,errors}));
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exit(1)});
