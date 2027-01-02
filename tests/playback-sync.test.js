const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.resolve(__dirname,'../universal-player.js'),'utf8');
class Target{
  constructor(){this.listeners=new Map()}
  addEventListener(type,fn){const list=this.listeners.get(type)||[];list.push(fn);this.listeners.set(type,list)}
  removeEventListener(type,fn){this.listeners.set(type,(this.listeners.get(type)||[]).filter(item=>item!==fn))}
  emit(type,extra={}){for(const fn of [...(this.listeners.get(type)||[])])fn({type,target:this,currentTarget:this,preventDefault(){},...extra})}
}
class Element extends Target{
  constructor(tag='div'){super();this.tagName=tag.toUpperCase();this.children=[];this.attributes=new Map();this.className='';this.hidden=false;this.style={setProperty(k,v){this[k]=v}};this.dataset={};this.textContent='';this.classList={add:(...a)=>{this.className=[...new Set([...this.className.split(/\s+/).filter(Boolean),...a])].join(' ')},remove:(...a)=>{this.className=this.className.split(/\s+/).filter(v=>v&&!a.includes(v)).join(' ')},contains:v=>this.className.split(/\s+/).includes(v)}}
  append(...a){a.forEach(e=>this.appendChild(e))}
  appendChild(e){e.parentNode=this;this.children.push(e);return e}
  insertBefore(e,before){e.parentNode=this;const i=this.children.indexOf(before);if(i<0)this.children.push(e);else this.children.splice(i,0,e);return e}
  remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(e=>e!==this)}
  setAttribute(k,v){this.attributes.set(k,String(v))}
  getAttribute(k){return this.attributes.get(k)||null}
  getBoundingClientRect(){return {left:0,width:100,top:0,bottom:32,height:32}}
  setPointerCapture(){}
  releasePointerCapture(){}
  querySelector(s){return this.querySelectorAll(s)[0]||null}
  querySelectorAll(selector){
    const parts=selector.trim().split(/\s+/),desc=e=>e.children.flatMap(c=>[c,...desc(c)]);
    const matches=(e,p)=>p.startsWith('.')?e.className.split(/\s+/).includes(p.slice(1)):e.tagName.toLowerCase()===p.toLowerCase();
    if(parts.length===1)return desc(this).filter(e=>matches(e,parts[0]));
    return desc(this).filter(e=>matches(e,parts[0])).flatMap(e=>desc(e).filter(c=>matches(c,parts.at(-1))));
  }
  set innerHTML(value){
    this.children=[];const node=(tag,cls)=>{const e=new Element(tag);e.className=cls;return e};
    if(value.includes('cmd-site-session-pill')){const pill=node('div','cmd-site-session-pill');pill.append(node('button',''));this.append(pill);return}
    if(!value.includes('cmd-universal-shell'))return;
    const shell=node('div','cmd-universal-shell'),art=node('button','cmd-universal-art'),copy=node('div','cmd-universal-copy'),controls=node('div','cmd-universal-controls'),progress=node('div','cmd-universal-progress'),times=node('div','cmd-universal-times');
    art.append(node('img',''),node('span',''));copy.append(node('small','cmd-universal-context'),node('button','cmd-universal-title'),node('span','cmd-universal-detail'),node('a','cmd-universal-story'));
    controls.append(...['prev','toggle','next','like','share'].map(n=>node('button',`cmd-universal-${n}`)));progress.append(node('span',''),node('i','cmd-universal-thumb'));times.append(node('span','cmd-universal-current'),node('span','cmd-universal-duration'));shell.append(node('details','cmd-listening-options'),node('p','cmd-listening-next'),node('button','cmd-song-break'),node('p','cmd-break-message'),node('button','cmd-undo-break'));shell.append(art,copy,controls,progress,times,node('span','cmd-universal-live'));this.append(shell);
  }
}
class Media extends Target{
  constructor(src='/superstore.mp3'){super();this.src=src;this.currentSrc=src;this.currentTime=30;this.duration=120;this.paused=true;this.ended=false;this.dataset={};this.loads=0;this.pauses=0;this.plays=0}
  getAttribute(name){return name==='src'?this.src:null}
  play(){this.plays++;this.paused=false;this.emit('play');this.emit('playing');return Promise.resolve()}
  pause(){this.pauses++;this.paused=true;this.emit('pause')}
  load(){this.loads++;this.currentSrc=this.src;this.emit('loadstart')}
}
const songs=[{id:'superstore',title:'Superstore Effect',audio:'/superstore.mp3',cover:'/superstore.jpg',experience:'/superstore/'},{id:'armando',title:'Armando',audio:'/armando.mp3',cover:'/armando.jpg',experience:'/armando/'},{id:'unfinished',title:'Unfinished',audio:'/unfinished.mp3',cover:'/unfinished.jpg'}];
const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve()};
function environment(extra={}){
  const document=new Target();document.title='Superstore Effect';document.referrer='';document.head=new Element('head');document.body=new Element('body');document.documentElement=new Element('html');document.visibilityState='visible';
  document.createElement=tag=>new Element(tag);document.getElementById=id=>[...document.head.children,...document.body.children].find(n=>n.id===id)||null;document.querySelector=s=>document.body.querySelector(s);document.querySelectorAll=s=>s==='iframe'?document.body.querySelectorAll(s):[];
  const navigations=[],claims=[],opened=[],actions={};
  const location={href:'https://example.test/superstore/',origin:'https://example.test',pathname:'/superstore/',search:'',assign:u=>opened.push(u)};
  const window={location,document,CMD_SONGS:songs,CMDPersistentSite:{open:u=>navigations.push(u),refreshClearance(){},claimPlayback:w=>claims.push(w)},open:(...args)=>opened.push(args)};window.self=window;window.top=window;
  const navigator={mediaSession:{setActionHandler:(a,f)=>actions[a]=f,setPositionState(){}},clipboard:{writeText(){}}};
  const context=vm.createContext({window,document,location,navigator,URL,URLSearchParams,AbortController,setTimeout,clearTimeout,MediaMetadata:class{constructor(v){Object.assign(this,v)}},...extra});
  vm.runInContext(source,context);return {window,document,location,navigator,context,navigations,claims,opened,actions,api:window.CMDUniversalPlayer,root:()=>document.body.querySelector('.cmd-universal-player')};
}
const response=(ok=true,html='<html><title>Song</title></html>',url='')=>({ok,url,headers:{get:()=> 'text/html'},text:async()=>html});

test('legacy source change updates title, artwork, story, share and Media Session',async()=>{
  const env=environment({fetch:async()=>response()}),audio=new Media();
  env.api.connect({id:'legacy',media:audio,track:songs[0]});audio.play();await flush();
  audio.src='/armando.mp3'; // currentSrc may still describe the old resource during load.
  audio.emit('play');audio.currentSrc=audio.src;audio.emit('timeupdate');await flush();
  assert.equal(env.root().querySelector('.cmd-universal-title').textContent,'Armando');
  assert.equal(env.root().querySelector('img').src,'/armando.jpg');
  assert.equal(env.root().querySelector('.cmd-universal-story').href,'/armando/');
  assert.equal(env.navigator.mediaSession.metadata.title,'Armando');
  assert.deepEqual(env.navigations,['/armando/']);
});
test('Open song story closes the menu without touching the current recording',()=>{
  const env=environment(),audio=new Media();
  env.api.connect({id:'story',media:audio,track:songs[0]});audio.play();
  const menu=env.root().querySelector('.cmd-listening-options');
  menu.open=true;
  env.root().querySelector('.cmd-universal-story').emit('click');
  assert.equal(menu.open,false);
  assert.equal(env.api.getMedia(),audio);
  assert.deepEqual([audio.currentTime,audio.plays,audio.pauses,audio.loads],[30,1,0,0]);
});
test('idle setup from a second player does not replace the active song',()=>{
  const env=environment(),a=new Media(),b=new Media('/armando.mp3');
  env.api.connect({id:'a',media:a,track:songs[0]});a.play();
  env.api.connect({id:'b',media:b,track:songs[1]}).update({show:false});
  assert.equal(env.api.getActive().id,'a');assert.equal(env.api.getTrack().title,'Superstore Effect');
});
test('a missing story gets an exact fallback page without stopping or reloading audio',async()=>{
  const env=environment(),audio=new Media('/unfinished.mp3');env.api.connect({id:'u',media:audio,track:songs[2]});audio.play();await flush();
  assert.deepEqual(env.navigations,['/now-playing/?song=unfinished&version=main']);assert.equal(audio.pauses,0);assert.equal(audio.loads,0);assert.equal(audio.plays,1);
});
test('404, redirects, and external story URLs fall back to this exact recording',async()=>{
  const env=environment({fetch:async()=>response(false)});
  assert.equal(await env.api.resolveRoute(songs[1]),'/now-playing/?song=armando&version=main');
  assert.equal(await env.api.resolveRoute({...songs[1],experience:'https://elsewhere.test/story'}),'/now-playing/?song=armando&version=main');
  const redirected=environment({fetch:async()=>response(true,'','https://example.test/')});
  assert.equal(await redirected.api.resolveRoute(songs[1]),'/now-playing/?song=armando&version=main');
});
test('soft-404 HTML cannot masquerade as a published story',async()=>{
  const env=environment({fetch:async()=>response(),DOMParser:class{parseFromString(){return{title:'Home',querySelector:s=>s.startsWith('link')?{getAttribute:()=>'/'}:null}}}});
  assert.equal(await env.api.resolveRoute(songs[1]),'/now-playing/?song=armando&version=main');
});
test('a slow previous navigation cannot override the newest song',async()=>{
  let resolve;const env=environment({fetch:()=>new Promise(r=>resolve=r)}),audio=new Media('/armando.mp3');
  const h=env.api.connect({id:'race',media:audio,track:songs[1]});audio.play();
  audio.src='/unfinished.mp3';h.update({track:songs[2]});audio.emit('playing');await flush();
  resolve(response());await flush();assert.deepEqual(env.navigations,['/now-playing/?song=unfinished&version=main']);
});
test('browsing during the same song does not repeatedly snap back',async()=>{
  const env=environment(),audio=new Media('/unfinished.mp3');env.api.connect({id:'u',media:audio,track:songs[2]});audio.play();await flush();
  env.location.pathname='/music/';for(let i=0;i<5;i++)audio.emit('timeupdate');await flush();assert.equal(env.navigations.length,1);
});
test('pause or failed playback prevents pending navigation',async()=>{
  let resolve;const env=environment({fetch:()=>new Promise(r=>resolve=r)}),audio=new Media('/armando.mp3');env.api.connect({id:'pause',media:audio,track:songs[1]});audio.play();audio.pause();resolve(response());await flush();assert.deepEqual(env.navigations,[]);
});
test('resuming after a paused route check still follows the playing song',async()=>{
  let resolve;const env=environment({fetch:()=>new Promise(r=>resolve=r)}),audio=new Media('/armando.mp3');
  env.api.connect({id:'resume-follow',media:audio,track:songs[1]});audio.play();audio.pause();resolve(response());await flush();
  assert.deepEqual(env.navigations,[]);
  audio.play();await flush();assert.deepEqual(env.navigations,['/armando/']);assert.equal(audio.loads,0);
});
test('liking primary audio saves its real named version and never a stale adapter identity',()=>{
  const env=environment(),audio=new Media('/version-six.mp3'),saved=[];
  env.window.CMD_SONGS=[{id:'survival',title:'Survival Mode',audio:'/version-six.mp3',variants:[{id:'v6',label:'V6',audio:'/version-six.mp3'}]}];
  env.window.CMDListenerTaste={get:()=>null,like:(...args)=>saved.push(args)};
  env.api.connect({id:'version-like',media:audio,track:songs[0]});audio.play();
  env.root().querySelector('.cmd-universal-like').emit('click');
  assert.deepEqual(saved,[['survival','v6']]);assert.equal(env.api.getTrack().variantId,'v6');
});
test('sharing a moment uses the actual recording and position instead of a stale adapter',async()=>{
  const env=environment(),audio=new Media('/version-six.mp3'),shared=[];
  env.window.CMD_SONGS=[{id:'survival',title:'Survival Mode',audio:'/version-six.mp3',variants:[{id:'v6',label:'V6',audio:'/version-six.mp3'}]}];
  env.window.CMDSongMoments={share:async(track,time)=>{shared.push({track,time});return {status:'copied'}}};
  env.api.connect({id:'moment',media:audio,track:songs[0]});audio.play();audio.currentTime=83;
  await env.api.control('shareMoment');
  assert.equal(shared[0].track.songId,'survival');assert.equal(shared[0].track.variantId,'v6');assert.equal(shared[0].track.title,'Survival Mode');assert.equal(shared[0].time,83);
});
test('only the root dock remembers the adopted owner queue and its current index',()=>{
  const top=environment(),child=environment(),audio=new Media('/armando.mp3'),remembered=[],childRemembered=[];
  top.window.CMDMyMusic={rememberPlayback:value=>remembered.push(value)};child.window.CMDMyMusic={rememberPlayback:value=>childRemembered.push(value)};
  child.window.top=top.window;const frame=new Element('iframe');frame.contentWindow=child.window;top.document.body.append(frame);
  child.api.connect({id:'saved-queue',media:audio,track:songs[1],getQueue:()=>songs,getQueueIndex:()=>1});audio.play();
  assert.equal(childRemembered.length,0);assert.equal(remembered.at(-1).media,audio);assert.equal(remembered.at(-1).queue,songs);assert.equal(remembered.at(-1).index,1);assert.equal(remembered.at(-1).track.songId||remembered.at(-1).track.id,'armando');
});
test('quiet support observes only the root dock and the actual adopted recording',()=>{
  const top=environment(),child=environment(),audio=new Media('/armando.mp3'),observed=[],childObserved=[];
  top.window.CMDQuietTip={observe:value=>observed.push(value)};child.window.CMDQuietTip={observe:value=>childObserved.push(value)};
  child.window.top=top.window;const frame=new Element('iframe');frame.contentWindow=child.window;top.document.body.append(frame);
  child.api.connect({id:'support-owner',media:audio,track:songs[0]});audio.play();
  assert.equal(childObserved.length,0);assert.equal(observed.at(-1).media,audio);assert.equal(observed.at(-1).playing,true);assert.equal(observed.at(-1).track.songId||observed.at(-1).track.id,'armando');
  assert.equal(audio.pauses,0);assert.equal(audio.loads,0);
});
test('manual title navigation checks the exact version without reloading its audio',async()=>{
  const env=environment({fetch:async()=>response()}),audio=new Media('/version-six.mp3');
  env.api.connect({id:'version-route',media:audio,track:{id:'survival:v6',songId:'survival',variantId:'v6',variantCount:2,title:'Survival Mode',audio:'/version-six.mp3',experience:'/survival/'}});
  audio.play();await flush();env.navigations.length=0;env.location.pathname='/';
  env.root().querySelector('.cmd-universal-title').emit('click');await flush();
  assert.deepEqual(env.navigations,['/survival/?version=v6']);assert.equal(audio.pauses,0);assert.equal(audio.loads,0);
});
test('variant identity is included in fallback routes',()=>{
  const env=environment();assert.equal(env.api.fallbackRoute({id:'armando:remix',songId:'armando',variantId:'remix'}),'/now-playing/?song=armando&version=remix');
});
test('native detection does not compete with a managed continuous controller',()=>{
  const env=environment(),audio=new Media();audio.__cmdContinuousPlaybackController={};env.document.emit('play',{target:audio});assert.equal(env.api.getActive(),null);
});
test('replaced native listeners do not steal next/previous from the core',()=>{
  const env=environment(),audio=new Media();let next=0,previous=0;
  env.api.connect({id:'native',media:audio,track:songs[0]});
  env.api.connect({id:'core',media:audio,track:songs[0],next:()=>next++,previous:()=>previous++});audio.play();
  env.root().querySelector('.cmd-universal-next').emit('click');env.root().querySelector('.cmd-universal-prev').emit('click');
  assert.equal(env.api.getActive().id,'core');assert.deepEqual({next,previous},{next:1,previous:1});
});
test('destroy removes handlers and late updates cannot resurrect an adapter',()=>{
  const env=environment(),audio=new Media();const h=env.api.connect({id:'destroy',media:audio,track:songs[0]});audio.play();h.destroy();h.update({show:true});audio.emit('playing');assert.equal(env.api.getActive(),null);
});
test('uncatalogued replacement audio never shows the old title or cover',()=>{
  const env=environment(),audio=new Media();env.api.connect({id:'unknown',media:audio,track:songs[0]});audio.play();audio.src='/other.mp3';audio.emit('timeupdate');assert.equal(env.api.getTrack().title,'Uncatalogued recording');assert.notEqual(env.api.getTrack().cover,songs[0].cover);assert.equal(env.api.getTrack().experience,undefined);
});
test('the five-second Up next countdown remains in the shared core adapter',()=>{
  const env=environment(),audio=new Media();audio.paused=false;let observer;
  const controller={current:()=>songs[0],getState:()=>({index:0}),play(){},pause(){},toggle(){},next(){},previous(){}};
  env.api.observeContinuous({subscribe:fn=>{observer=fn;return()=>{}}});
  observer({type:'time',id:'queue',controller,audio,track:songs[0],options:{tracks:[songs[0]]},state:{hasPlayed:true,secondsRemaining:4.1,nextTrack:songs[1]}});
  assert.equal(env.root().querySelector('.cmd-universal-detail').textContent,'Up next in 5 · Armando');
});
test('a known owner iframe uses the top dock and its own real controls',()=>{
  const top=environment(),child=environment(),audio=new Media('/armando.mp3');
  child.window.top=top.window;const frame=new Element('iframe');frame.contentWindow=child.window;top.document.body.append(frame);
  let next=0;child.api.connect({id:'child',media:audio,track:songs[1],next:()=>next++});audio.play();
  assert.equal(top.api.getTrack().title,'Armando');assert.equal(child.root().hidden,true);top.root().querySelector('.cmd-universal-next').emit('click');assert.equal(next,1);assert.ok(top.claims.includes(child.window));
});
test('an unrelated or cross-origin window cannot adopt the site dock',()=>{
  const env=environment();assert.equal(env.api.adopt({}, {location:{origin:'https://malicious.test'}}),false);assert.equal(env.api.adopt({}, {location:{origin:env.location.origin}}),false);
});

test('the visible dock copies the actual version after an owner-frame source change',async()=>{
  const top=environment(),child=environment(),audio=new Media('/main.mp3'),shared=[];
  const catalog=[{id:'keep-moving',title:'Keep Moving',audio:'/main.mp3',variants:[{id:'v2',label:'v2',audio:'/main.mp3'},{id:'trap-mix',label:'Trap Mix',audio:'/trap.mp3'}]}];
  top.window.CMD_SONGS=catalog;child.window.CMD_SONGS=catalog;
  top.window.CMDShare={isFacebookBrowser:()=>true,shareTrack:(track,options)=>shared.push({track,options})};
  child.window.top=top.window;const frame=new Element('iframe');frame.contentWindow=child.window;top.document.body.append(frame);
  child.api.connect({id:'share-owner',media:audio,track:{...catalog[0],songId:'keep-moving',variantId:'v2'},share:()=>assert.fail('hidden legacy share callback must not be used')});audio.play();
  const button=top.root().querySelector('.cmd-universal-share');
  assert.equal(button.textContent,'Copy post');assert.equal(button.getAttribute('aria-label'),'Copy current song post');
  button.emit('click');assert.equal(shared[0].track.variantId,'v2');
  audio.src='/trap.mp3';audio.emit('timeupdate');
  top.root().querySelector('.cmd-copy-song-link').emit('click');
  assert.equal(shared[1].track.songId,'keep-moving');assert.equal(shared[1].track.variantId,'trap-mix');assert.equal(shared[1].track.variantLabel,'Trap Mix');assert.equal(shared[1].options.copyOnly,true);
  assert.equal(audio.loads,0);assert.equal(audio.pauses,0);assert.equal(audio.plays,1);
});

test('the top dock independently checks a stale child report against its actual audio',async()=>{
  const env=environment({fetch:async()=>response()}),audio=new Media('/unfinished.mp3'),shared=[];
  env.window.CMDPlaylistRadio={share:track=>shared.push(track)};
  const child={location:{origin:env.location.origin}},frame=new Element('iframe');frame.contentWindow=child;env.document.body.append(frame);
  let next=0,previous=0,legacyShares=0;
  const adapter={id:'stale-child',handle:{id:'stale-child'},ownerWindow:child,media:()=>audio,track:()=>songs[0],playing:()=>!audio.paused,time:()=>audio.currentTime,duration:()=>audio.duration,context:()=> 'Play the site',status:()=>'',play:()=>audio.play(),pause:()=>audio.pause(),toggle:()=>audio.pause(),seek:time=>{audio.currentTime=time},previous:()=>previous++,next:()=>next++,share:()=>legacyShares++};
  audio.paused=false;assert.equal(env.api.adopt(adapter,child),true);await flush();
  assert.equal(env.api.getTrack().id,'unfinished');assert.equal(env.root().querySelector('.cmd-universal-title').textContent,'Unfinished');
  assert.equal(env.root().querySelector('img').src,'/unfinished.jpg');assert.equal(env.navigator.mediaSession.metadata.title,'Unfinished');
  assert.deepEqual(env.navigations,['/now-playing/?song=unfinished&version=main']);
  env.root().querySelector('.cmd-universal-share').emit('click');assert.equal(shared[0].id,'unfinished');assert.equal(legacyShares,0);
  env.root().querySelector('.cmd-universal-next').emit('click');env.root().querySelector('.cmd-universal-prev').emit('click');
  assert.deepEqual({next,previous},{next:1,previous:1});
  audio.paused=true;assert.equal(env.api.adopt(adapter,child),true);assert.equal(env.root().querySelector('.cmd-universal-toggle').getAttribute('aria-label'),'Play');
});

test('matching audio URLs cannot hide a conflicting song identity in a player report',()=>{
  const env=environment(),audio=new Media('/unfinished.mp3');
  env.api.connect({id:'mixed-metadata',media:audio,track:{...songs[0],audio:'/unfinished.mp3'}});audio.play();
  assert.equal(env.api.getTrack().id,'unfinished');assert.equal(env.root().querySelector('.cmd-universal-title').textContent,'Unfinished');
});
test('Superstore delegates first tap, next and previous to exactly one shared controller',()=>{
  const env=environment();const ids={};for(const id of ['ssPlayer','ssAudio','ssPlayerStatus','ssPlayerCover','ssPlayerTitle','ssPlayerLabel','ssPlay','ssPrev','ssNext','ssPlayerShare','ssProgress','ssProgressBar'])ids[id]=id==='ssAudio'?new Media():new Element();
  env.document.getElementById=id=>ids[id];const button=new Element('button');env.document.querySelector=()=>null;env.document.querySelectorAll=s=>s==='[data-ss-play]'?[button]:[];
  let creates=0,toggles=0,next=0,previous=0;env.window.CMDContinuousPlayback={create:options=>{creates++;assert.equal(options.replacePlayer,ids.ssPlayer);return {current:()=>options.tracks[0],toggle:()=>toggles++,next:()=>next++,previous:()=>previous++}}};
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../superstore-effect/player.js'),'utf8'),env.context);
  button.emit('click');ids.ssNext.emit('click');ids.ssPrev.emit('click');assert.deepEqual({creates,toggles,next,previous},{creates:1,toggles:1,next:1,previous:1});assert.equal(ids.ssAudio.listeners.has('ended'),false);
});
test('fallback page attaches to current playback without starting a second audio owner',()=>{
  const env=environment(),audio=new Media('/unfinished.mp3');env.api.connect({id:'real',media:audio,track:songs[2]});audio.play();
  env.location.search='?song=unfinished&version=main';const ids={};for(const id of ['npTitle','npArtist','npCover','npArt','npPlay','npStatus','npAudio'])ids[id]=new Element();env.document.getElementById=id=>ids[id];env.document.querySelector=()=>null;
  let creates=0;env.window.CMDContinuousPlayback={create:()=>{creates++;throw Error('should not create')}};
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../now-playing/player.js'),'utf8'),env.context);
  assert.equal(ids.npTitle.textContent,'Unfinished');assert.equal(creates,0);ids.npArt.emit('click');assert.equal(audio.paused,true);assert.equal(creates,0);
});
test('protected collection adapters can opt out of automatic page following',async()=>{
  const env=environment(),audio=new Media('/unfinished.mp3');env.api.connect({id:'collection',media:audio,track:songs[2],followPages:false});audio.play();await flush();assert.deepEqual(env.navigations,[]);
});
function persistentEnvironment(){
  const env=environment(),globalEvents=new Target(),rootAudio=new Media();
  env.document.querySelectorAll=s=>s==='audio,video'?[rootAudio]:s==='iframe'?env.document.body.querySelectorAll('iframe'):[];
  const makeElement=env.document.createElement;
  env.document.createElement=tag=>{
    const element=makeElement(tag);
    if(tag==='iframe'){
      const audio=new Media('/armando.mp3'),doc=new Target();doc.body=new Element('body');doc.querySelectorAll=s=>s==='audio,video'?[audio]:[];doc.dispatchEvent=()=>{};
      element.contentDocument=doc;element.contentWindow={location:{origin:env.location.origin,href:env.location.origin+'/child/'},document:doc,postMessage(){},audio};
    }
    return element;
  };
  env.document.dispatchEvent=()=>{};
  Object.assign(env.context,{HTMLAudioElement:Media,HTMLVideoElement:class{},sessionStorage:{getItem:()=>null},history:{pushState(){},replaceState(){}},CustomEvent:class{constructor(type){this.type=type}},requestAnimationFrame:()=>1,MutationObserver:class{observe(){}disconnect(){}},addEventListener:globalEvents.addEventListener.bind(globalEvents)});
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../persistent-site-browser.js'),'utf8'),env.context);
  return {...env,site:env.window.CMDPersistentSite,rootAudio,globalEvents};
}
test('returning from browsing opens the playing recording instead of the original audio-owner page',async()=>{
  const env=persistentEnvironment();env.rootAudio.src='/armando.mp3';
  env.api.connect({id:'radio-owner',media:env.rootAudio,track:songs[1]});env.rootAudio.play();await flush();
  env.site.open('/home/');
  env.root().querySelector('.cmd-universal-title').emit('click');await flush();
  const frame=env.document.body.querySelector('iframe');
  assert.equal(frame?.src,'https://example.test/now-playing/?song=armando&version=main');
  assert.equal(env.rootAudio.paused,false);assert.equal(env.rootAudio.src,'/armando.mp3');
});
test('persistent navigation retains an owner iframe when another song page opens',()=>{
  const env=persistentEnvironment();env.site.setSession(true);env.site.open('/first/');
  const first=env.document.body.querySelector('iframe');first.contentWindow.audio.paused=false;env.site.claimPlayback(first.contentWindow);env.site.open('/second/');
  const frames=env.document.body.querySelectorAll('iframe');assert.equal(frames.length,2);assert.equal(first.src,'https://example.test/first/');assert.equal(first.contentWindow.audio.paused,false);assert.equal(frames[1].src,'https://example.test/second/');
});
test('claiming a new known frame pauses the old owner; arbitrary frames cannot claim',()=>{
  const env=persistentEnvironment();env.site.setSession(true);env.site.open('/first/');const first=env.document.body.querySelector('iframe');first.contentWindow.audio.paused=false;env.site.claimPlayback(first.contentWindow);
  env.site.claimPlayback({location:{origin:env.location.origin}});assert.equal(first.contentWindow.audio.paused,false);
  env.site.open('/second/');const second=env.document.body.querySelectorAll('iframe')[1];env.site.claimPlayback(second.contentWindow);assert.equal(first.contentWindow.audio.paused,true);assert.equal(env.document.body.querySelectorAll('iframe').length,1);
});
test('navigation called inside the owner frame is delegated without changing its location',()=>{
  const top=environment(),child=environment(),events=new Target();child.window.top=top.window;child.window.parent=top.window;top.window.postMessage=()=>{};
  Object.assign(child.context,{HTMLAudioElement:Media,HTMLVideoElement:class{},CustomEvent:class{},addEventListener:events.addEventListener.bind(events)});
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../persistent-site-browser.js'),'utf8'),child.context);
  const before=child.location.href;child.window.CMDPersistentSite.open('/next-song/');assert.equal(child.location.href,before);assert.deepEqual(top.navigations,['/next-song/']);
});

test('Concrete page Play delegates to the live shared session instead of claiming a second audio',()=>{
  const env=environment();
  const live=new Media('/media/songs/2026/08/concrete-under-evergreens/audio.mp3');
  live.paused=false;
  env.api.connect({id:'owner',media:live,track:{id:'concrete-under-evergreens',songId:'concrete-under-evergreens',title:'Concrete Under Evergreens',audio:live.src,cover:'/c.png',experience:'/concrete-under-evergreens/'}});
  live.emit('play');
  const ids={};for(const id of ['concretePlayer','concreteAudio','concretePlayerStatus','concretePlayerCover','concretePlayerTitle','concretePlayerLabel','concretePlay','concretePrev','concreteNext','concretePlayerShare','concreteProgress','concreteProgressBar'])ids[id]=id==='concreteAudio'?new Media():new Element();
  env.document.getElementById=id=>ids[id];
  const button=new Element('button');const coverPlay=new Element('span');coverPlay.className='concrete-cover-play';
  env.document.querySelector=s=>s==='.concrete-cover-play'?coverPlay:s==='.concrete-cover-button'?button:null;
  env.document.querySelectorAll=s=>s==='[data-concrete-play]'?[button]:[];
  let creates=0;env.window.CMDContinuousPlayback={create:()=>{creates++;throw Error('must not create while shared owns this song')}};
  env.location.href='https://example.test/concrete-under-evergreens/';env.location.pathname='/concrete-under-evergreens/';
  env.window.setInterval=(fn)=>1;env.window.addEventListener=()=>{};env.context.setInterval=env.window.setInterval;env.context.clearInterval=()=>{};env.window.clearInterval=()=>{};env.context.addEventListener=()=>{};
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../concrete-under-evergreens/player.js'),'utf8'),env.context);
  assert.equal(creates,0);assert.equal(coverPlay.hidden,true);
  button.emit('click');
  assert.equal(creates,0);assert.equal(live.paused,true);assert.equal(ids.concreteAudio.paused,true);assert.equal(ids.concreteAudio.plays,0);
});
test('Superstore attaches to a live shared session without creating a competing controller',()=>{
  const env=environment();
  const live=new Media('/media/songs/2026/09/superstore-effect/audio.mp3');
  live.paused=false;
  env.api.connect({id:'owner',media:live,track:{id:'superstore-effect',songId:'superstore-effect',title:'the superstore effect',audio:live.src,cover:'/s.jpg',experience:'/superstore-effect/'}});
  live.emit('play');
  const ids={};for(const id of ['ssPlayer','ssAudio','ssPlayerStatus','ssPlayerCover','ssPlayerTitle','ssPlayerLabel','ssPlay','ssPrev','ssNext','ssPlayerShare','ssProgress','ssProgressBar'])ids[id]=id==='ssAudio'?new Media():new Element();
  env.document.getElementById=id=>ids[id];const button=new Element('button');const coverPlay=new Element('span');
  env.document.querySelector=s=>s==='.ss-cover-play'?coverPlay:s==='.ss-cover-button'?button:null;
  env.document.querySelectorAll=s=>s==='[data-ss-play]'?[button]:[];
  let creates=0;env.window.CMDContinuousPlayback={create:()=>{creates++;throw Error('must not create while shared owns this song')}};
  env.location.href='https://example.test/superstore-effect/';env.location.pathname='/superstore-effect/';
  env.window.setInterval=(fn)=>1;env.window.addEventListener=()=>{};env.context.setInterval=env.window.setInterval;env.context.clearInterval=()=>{};env.window.clearInterval=()=>{};env.context.addEventListener=()=>{};
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../superstore-effect/player.js'),'utf8'),env.context);
  assert.equal(creates,0);assert.equal(coverPlay.hidden,true);
  button.emit('click');assert.equal(creates,0);assert.equal(live.paused,true);assert.equal(ids.ssAudio.plays,0);
});


test('phone controls and metadata live in the audio owner frame, not the dock frame',()=>{
  const top=environment(),child=environment(),audio=new Media('/armando.mp3');
  child.window.navigator=child.navigator;
  child.window.MediaMetadata=class{constructor(value){Object.assign(this,value)}};
  child.window.top=top.window;
  const frame=new Element('iframe');frame.contentWindow=child.window;top.document.body.append(frame);
  let next=0;child.api.connect({id:'phone-owner',media:audio,track:songs[1],next:()=>next++});audio.play();
  assert.equal(child.navigator.mediaSession.metadata.title,'Armando');
  assert.equal(child.navigator.mediaSession.playbackState,'playing');
  assert.equal(top.navigator.mediaSession.metadata,undefined);
  child.actions.nexttrack();assert.equal(next,1);
  child.actions.pause();assert.equal(audio.paused,true);
  child.actions.play();assert.equal(audio.paused,false);
  child.actions.stop();assert.equal(audio.paused,true);
});
test('background track changes play immediately but defer story work until visible',async()=>{
  let requests=0;const env=environment({fetch:async()=>{requests++;return response()}}),audio=new Media('/armando.mp3');
  env.document.visibilityState='hidden';env.api.connect({id:'background',media:audio,track:songs[1]});audio.play();await flush();
  assert.equal(audio.paused,false);assert.equal(requests,0);assert.deepEqual(env.navigations,[]);
  env.document.visibilityState='visible';env.document.emit('visibilitychange');await flush();
  assert.equal(requests,1);assert.deepEqual(env.navigations,['/armando/']);assert.equal(audio.plays,1);
});
test('hiding during a route lookup does not open a story behind the lock screen',async()=>{
  let finish;const env=environment({fetch:()=>new Promise(resolve=>finish=resolve)}),audio=new Media('/armando.mp3');
  env.api.connect({id:'hide-during-follow',media:audio,track:songs[1]});audio.play();
  env.document.visibilityState='hidden';finish(response());await flush();assert.deepEqual(env.navigations,[]);
  env.document.visibilityState='visible';env.document.emit('visibilitychange');await flush();assert.deepEqual(env.navigations,['/armando/']);
});
test('switching playback owner clears the old controller intent even while hidden',()=>{
  const env=persistentEnvironment();env.document.visibilityState='hidden';
  let wants=true,calls=0;env.rootAudio.__cmdContinuousPlaybackController={pause(){calls++;wants=false;env.rootAudio.pause()}};
  env.site.setSession(true);env.site.open('/next/');const frame=env.document.body.querySelector('iframe');
  env.site.claimPlayback(frame.contentWindow);
  assert.ok(calls>0);assert.equal(wants,false);assert.equal(env.site.ownsPlayback(),false);assert.equal(env.site.ownsPlayback(frame.contentWindow),true);
});

test('WinHamp keeps the current owner on one screen while explicit song-story navigation still works',async()=>{
  const env=environment({fetch:async()=>response()}),audio=new Media('/armando.mp3');
  env.location.pathname='/winhamp/';env.api.connect({id:'existing-owner',media:audio,track:songs[1]});
  audio.play();await flush();assert.deepEqual(env.navigations,[]);
  assert.equal(env.api.getTrack().title,'Armando');
  await env.api.openCurrentTrack();assert.deepEqual(env.navigations,['/armando/']);
});

test('a song lookup started before entering WinHamp cannot navigate away after it resolves',async()=>{
  let resolve;const env=environment({fetch:()=>new Promise(r=>resolve=r)}),audio=new Media('/armando.mp3');
  env.api.connect({id:'enter-station',media:audio,track:songs[1]});audio.play();
  env.location.pathname='/winhamp/';resolve(response());await flush();assert.deepEqual(env.navigations,[]);
});

test('replacing a controller on the same audio element binds metadata and controls to the replacement',()=>{
  const env=environment();env.context.addEventListener=()=>{};env.context.removeEventListener=()=>{};
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../continuous-playback.js'),'utf8'),env.context);
  const audio=new Media('/starmuff-a.mp3');
  const a={id:'star-a:main',songId:'star-a',variantId:'main',title:'StarMuff A',audio:'/starmuff-a.mp3'};
  const b={id:'star-b:main',songId:'star-b',variantId:'main',title:'StarMuff B',audio:'/starmuff-b.mp3'};
  const c={id:'star-c:main',songId:'star-c',variantId:'main',title:'StarMuff C',audio:'/starmuff-c.mp3'};
  const first=env.window.CMDContinuousPlayback.create({id:'winhamp',audio,tracks:[a],radio:{next:()=>null},followPages:false});
  first.play();first.pause();first.destroy();
  const second=env.window.CMDContinuousPlayback.create({id:'winhamp',audio,tracks:[b,c],radio:{next:()=>null},followPages:false});
  second.load(0);
  assert.equal(env.api.getTrack().songId,'star-b');assert.equal(env.api.getTrack().title,'StarMuff B');
  assert.equal(env.navigator.mediaSession.metadata.title,'StarMuff B');
  env.api.control('next');assert.equal(audio.src,'/starmuff-c.mp3');assert.equal(env.api.getTrack().songId,'star-c');
  audio.currentTime=0;env.api.control('previous');assert.equal(audio.src,'/starmuff-b.mp3');assert.equal(env.api.getTrack().songId,'star-b');
});

test('the music continues close action pauses, dismisses and preserves the page until playback resumes',async()=>{
  const env=persistentEnvironment();
  const audio=env.rootAudio;
  const handle=env.api.connect({id:'owner',media:audio,track:songs[0]});
  audio.play();await flush();env.site.open('/motherfuckin-grinch/');
  const frame=env.document.body.querySelector('iframe'),src=frame.src;
  env.document.body.querySelector('.cmd-site-session-pill').querySelector('button').emit('click');
  audio.emit('timeupdate');handle.update({show:true});await flush();
  assert.equal(audio.paused,true);assert.equal(audio.currentTime,30);
  assert.equal(env.root().hidden,true);
  assert.equal(frame.src,src);assert.ok(src.endsWith('/motherfuckin-grinch/'));
  audio.play();await flush();assert.equal(env.root().hidden,false);
});
test('a dismissed adopted player ignores late passive updates from its owner frame',async()=>{
  const top=environment(),child=environment(),audio=new Media('/armando.mp3');
  const frame=top.document.createElement('iframe');frame.contentWindow=child.window;
  top.document.body.appendChild(frame);child.window.top=top.window;
  const handle=child.api.connect({id:'frame',media:audio,track:songs[1]});
  audio.play();await flush();top.api.dismiss();handle.update({show:true});
  assert.equal(audio.paused,true);assert.equal(top.root().hidden,true);assert.equal(child.root().hidden,true);
  audio.play();await flush();assert.equal(top.root().hidden,false);
});

test('estimated lyrics follow saved line times without reversing the timeline',()=>{
  const context=vm.createContext({window:{}});
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../player-lyrics.js'),'utf8'),context);
  const {estimate,mark}=context.window.CMDPlayerLyrics;
  const sheet=['One','Two','Three','Four'];
  let anchors=mark([],1,18);
  anchors=mark(anchors,3,36);
  const cues=estimate(sheet,40,anchors);
  assert.equal(cues[1][0],18);assert.equal(cues[3][0],36);assert.equal(cues[2][0],27);
  assert.deepEqual(Array.from(mark(anchors,2,12),p=>p[0]),[2,3]);
});


test('a queued claim from a paused story cannot silence the new owner on unlock',()=>{
  const env=persistentEnvironment();env.site.setSession(true);env.site.open('/first/');
  const guest=env.document.body.querySelector('iframe').contentWindow;
  guest.audio.paused=false;env.site.claimPlayback(guest);
  env.rootAudio.paused=false;env.site.claimPlayback(env.window);
  assert.equal(guest.audio.paused,true);
  env.globalEvents.emit('message',{origin:env.location.origin,source:guest,data:{type:'cmd:claim-playback'}});
  assert.equal(env.site.ownsPlayback(),true);
  assert.equal(env.rootAudio.paused,false);
});

test('same-origin playback transfer does not queue a second pause after the owner changes',()=>{
  const env=persistentEnvironment();env.site.setSession(true);env.site.open('/first/');
  const guest=env.document.body.querySelector('iframe').contentWindow;
  const messages=[];guest.postMessage=message=>messages.push(message.type);
  guest.audio.paused=false;env.site.claimPlayback(guest);
  env.site.claimPlayback(env.window);
  assert.equal(guest.audio.paused,true);
  assert.deepEqual(messages,[]);
});

// Exercise the actual release script against the real dock, including an owner
// in the parent document, without needing an MP4 decoder for these checks.
function footsteps({paused=false,hash='',framed=false,other=false}={}){
  const host=environment(),env=framed?environment():host;
  const song={id:'giant-footsteps',title:'Giant Footsteps',audio:'/session.mp3',experience:'/giant-footsteps/'};
  const {document,window}=env;
  window.top=host.window;
  window.addEventListener=()=>{};
  document.body.dataset.songId=song.id;
  env.location.hash=hash;
  window.CMD_SONGS=host.window.CMD_SONGS=[song];
  function media(src,doc=document){
    doc.defaultView={document:doc};
    return Object.assign(new Media(src),{ownerDocument:doc,isConnected:true,readyState:4,playbackRate:1,currentTime:0});
  }
  const html=fs.readFileSync(path.resolve(__dirname,'../giant-footsteps/index.html'),'utf8');
  const nodes={};
  for(const match of html.matchAll(/<(\w+)\b[^>]*?\sid="([^"]+)"[^>]*>/g)){
    const [,tag,id]=match;
    const element=tag==='video'||tag==='audio'?media(''):new Element(tag);
    element.id=id;
    element.hidden=/\shidden\b/.test(match[0]);
    element.muted=/\smuted\b/.test(match[0]);
    element.click=()=>element.emit('click');
    nodes[id]=element;
  }
  nodes.guide.src='https://example.test/guide.mp4';
  document.getElementById=id=>nodes[id];
  const track=other?songs[0]:song;
  const audio=media(new URL(track.audio,env.location.href).href,host.document);
  audio.currentTime=23;
  host.api.connect({id:'full',media:audio,track,followPages:false,activate:true});
  if(!paused)audio.play();
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../giant-footsteps/guide.js'),'utf8'),env.context);
  return {nodes,host,env,audio};
}
test('Giant Footsteps switches view without touching the active audio, navigation or queue',async()=>{
  const {nodes,host,audio}=footsteps();
  nodes.showVideo.click();
  await flush();
  assert.equal(nodes.film.muted,true);
  assert.equal(nodes.film.paused,false);
  assert.equal(nodes.film.currentTime,23);
  audio.currentTime=96.5; audio.emit('seeked');
  assert.equal(nodes.film.currentTime,96.5);
  nodes.showSong.click();
  assert.equal(nodes.film.paused,true);
  assert.equal(nodes.releaseCover.hidden,false);
  assert.equal(host.api.getMedia(),audio);
  assert.deepEqual([audio.plays,audio.pauses,audio.loads,audio.currentTime,nodes.guide.plays],[1,0,0,96.5,0]);
  assert.deepEqual([...host.navigations,...host.opened],[]);
});
test('Giant Footsteps Watch starts at the exact paused catalog position and follows resume',async()=>{
  const {nodes,host,audio}=footsteps({paused:true,framed:true,hash:'#watch'});
  assert.equal(nodes.film.hidden,false);
  assert.equal(nodes.film.currentTime,23);
  nodes.showSong.click(); nodes.showVideo.click();
  assert.deepEqual([audio.plays,audio.pauses,nodes.film.plays],[0,0,0]);
  host.api.control('play'); await flush();
  assert.equal(nodes.film.paused,false);
  host.api.control('pause');
  assert.equal(nodes.film.paused,true);
  assert.equal(host.api.getMedia(),audio);
  assert.equal(nodes.releaseAudio.plays,0);
});
test('Giant Footsteps never takes over another song on arrival or keeps playing its picture on skip',()=>{
  const other=footsteps({framed:true,other:true,hash:'#watch'});
  assert.equal(other.nodes.film.plays,0);
  assert.equal(other.audio.pauses,0);
  const {nodes,audio}=footsteps({hash:'#watch'});
  audio.src='https://example.test/another.mp3'; audio.emit('emptied');
  assert.equal(nodes.film.hidden,true);
  assert.equal(nodes.film.paused,true);
  assert.equal(audio.pauses,0);
});
test('Giant Footsteps Sing along is opt-in and returns the guide position to the full mix',()=>{
  const {nodes,audio,host}=footsteps({paused:true});
  nodes.releasePlay.addEventListener('click',()=>host.api.control('toggle'));
  nodes.showGuide.click();
  assert.equal(host.api.getMedia(),nodes.guide);
  assert.equal(nodes.guide.currentTime,23);
  nodes.guide.currentTime=75;
  nodes.releasePlay.click();
  assert.equal(host.api.getMedia(),audio);
  assert.equal(audio.currentTime,75);
  assert.equal(audio.paused,false);
  assert.equal(nodes.guide.paused,true);
});

// Load the catalog and the production matcher without starting its UI.
function videoCatalog(){
  const location=new URL('https://example.test/music/');
  const window={};
  const context=vm.createContext({window,location,URL,document:{readyState:'loading',addEventListener(){}}});
  for(const file of ['data/songs.js','song-video.js']){
    vm.runInContext(fs.readFileSync(path.resolve(__dirname,'..',file),'utf8'),context,{filename:file});
  }
  const catalog=window.CMD_SONGS;
  const find=(src,songs=catalog)=>window.CMDSongVideo.recording(songs,new URL(src,location.href).href);
  return {catalog,find};
}
test('Song and Video match all 20 original recordings to their own pictures',()=>{
  const {catalog,find}=videoCatalog();
  const expected=[
    ['giant-footsteps','main','Giant-Footsteps-Record-Along.mp4'],
    ['numbness-as-a-trap','lyra','lyra-film.mp4'],
    ['numbness-as-a-trap','barbershop-wobble-edit','wobble-lyrics.mp4'],
    ['numbness-as-a-trap','may-2026-remix','lyrics.mp4'],
    ['time-after-time','video-mix','video.mp4'],
    ...['satans-loan','im-santa-baby','motherfuckin-grinch','krampus','silence-is-violence']
      .map(id=>[id,'main','video.mp4']),
    ...['along-the-way','weird-ai','technically','role-play','onlygrans','july','super-like',
      'mostly','i-can-fix-her','she-meant-snow'].map(id=>['gimme-a-minute',id,id+'.mp4'])
  ];
  // Check these specific pairings without making the current catalog size a ceiling.
  for(const [id,version,file] of expected){
    const cut=catalog.find(song=>song.id===id)?.variants?.find(v=>v.id===version);
    const label=id+' / '+version;
    assert.ok(cut?.audio,label);
    const result=find(cut.audio);
    assert.ok(result,label);
    assert.equal(result.songId,id,label);
    assert.equal(result.version,version,label);
    assert.equal(result.video,cut.audio.slice(0,cut.audio.lastIndexOf('/')+1)+file,label);
  }
});
test('Song and Video exclude unrelated mixes, practice audio, background loops and studio clips',()=>{
  const {catalog,find}=videoCatalog();
  for(const [id,version] of [
    ['time-after-time','main'],['numbness-as-a-trap','lofi-warehouse-echo'],
    ['care-and-walk-away'],['make-me-an-animal','suno-v6'],['make-me-an-animal','edm-switch-up-mix'],
    ['did-armando-die-after-you-held-his-beer','earlier'],['cheap-to-inform'],['id-pick-you-first'],
    ['back-to-sticks'],['level-up'],['funhouse-meltdown']
  ]){
    const song=catalog.find(s=>s.id===id);
    const audio=version?song.variants.find(v=>v.id===version).audio:song.audio;
    assert.ok(audio,id);
    assert.equal(find(audio),null,audio);
  }
  assert.equal(find('/media/songs/2027/01/giant-footsteps/Giant-Footsteps-Record-Along.mp4'),null);
  assert.equal(find('https://other.test/media/songs/2026/09/satans-loan/audio.mp3'),null);
});
test('Future videos work from metadata alone and a song-level film never leaks into a different mix',()=>{
  const {find}=videoCatalog();
  const future=[
    {id:'standalone',audio:'/single.mp3',video:'/single.mp4'},
    {id:'future',audio:'/release.mp3',video:'/release.mp4',variants:[
      {id:'instrumental',audio:'/instrumental.mp3'},
      {id:'release',audio:'/release.mp3'},
      {id:'live',audio:'/live.mp3',video:'/live.mp4'}
    ]}
  ];
  assert.equal(find('/single.mp3',future)?.video,'/single.mp4');
  assert.equal(find('/release.mp3',future)?.video,'/release.mp4');
  const live=find('/live.mp3',future);
  assert.equal(live?.version,'live');
  assert.equal(live?.video,'/live.mp4');
  assert.equal(find('/instrumental.mp3',future),null);
  assert.equal(find('/unlisted.mp3',future),null);
});
test('Future decorative footage stays out of the switch at song and recording level',()=>{
  const {find}=videoCatalog();
  const future=[
    {id:'poster',audio:'/poster.mp3',video:'/visual.mp4',videoRole:'background'},
    {id:'carousel',audio:'/carousel.mp3',video:'/tile.mp4',catalogVideo:true,
      variants:[{id:'main',audio:'/carousel.mp3'}]},
    {id:'wallpaper',audio:'/remix.mp3',
      variants:[{id:'remix',audio:'/remix.mp3',video:'/wallpaper.mp4',videoRole:'background'}]}
  ];
  for(const source of ['/poster.mp3','/carousel.mp3','/remix.mp3']){
    assert.equal(find(source,future),null,source);
  }
});
