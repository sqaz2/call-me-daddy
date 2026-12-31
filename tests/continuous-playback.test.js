const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(path.resolve(__dirname,'../continuous-playback.js'),'utf8');

class FakeTarget{
  constructor(){this.listeners=new Map()}
  addEventListener(type,handler){const handlers=this.listeners.get(type)||[];handlers.push(handler);this.listeners.set(type,handlers)}
  emit(type,event={}){for(const handler of this.listeners.get(type)||[])handler({type,target:this,...event})}
}

class FakeAudio extends FakeTarget{
  constructor(src='/first.mp3'){
    super();
    this.src=src;
    this.currentSrc=src;
    this.currentTime=0;
    this.duration=180;
    this.playbackRate=1;
    this.paused=true;
    this.ended=false;
    this.playCalls=0;
    this.loadCalls=0;
    this.error=null;
    this.id='testAudio';
  }
  load(){this.loadCalls+=1;this.currentSrc=this.src}
  play(){this.playCalls+=1;this.paused=false;this.ended=false;this.emit('play');return Promise.resolve()}
  pause(){this.paused=true;this.emit('pause')}
}

function environment({storage=new Map(),navigationType='navigate',search=''}={}){
  const document=new FakeTarget();
  document.visibilityState='visible';
  document.wasDiscarded=false;
  const windowEvents=new FakeTarget();
  const sessionStorage={getItem:key=>storage.has(key)?storage.get(key):null,setItem:(key,value)=>storage.set(key,String(value))};
  const location={href:`https://callmedaddy.musicsubject.com/release/${search}`,origin:'https://callmedaddy.musicsubject.com',pathname:'/release/',search,hash:''};
  const window={CMDPersistentSite:{setSession(){},refreshClearance(){}}};
  const navigator={audioSession:{type:'auto'}};
  const context=vm.createContext({window,document,sessionStorage,location,navigator,performance:{getEntriesByType:()=>[{type:navigationType}]},addEventListener:windowEvents.addEventListener.bind(windowEvents),URL,URLSearchParams,Date,Math,JSON,Error,Number,String,Promise});
  vm.runInContext(source,context,{filename:'continuous-playback.js'});
  return {window,document,windowEvents,sessionStorage,storage,navigator};
}

test('ended moves to the prepared next song immediately on the same audio element',async()=>{
  const env=environment();
  const audio=new FakeAudio('/first.mp3');
  let radioCalls=0;
  const controller=env.window.CMDContinuousPlayback.create({
    id:'release-player',
    audio,
    tracks:[{id:'first',title:'First',audio:'/first.mp3'}],
    radio:{next(){radioCalls+=1;return {id:'second',title:'Second',audio:'/second.mp3'}}}
  });
  controller.play();
  assert.equal(radioCalls,1,'the next route is prepared before the current track ends');
  audio.paused=true;
  audio.ended=true;
  audio.emit('ended');
  await Promise.resolve();
  assert.equal(audio.src,'/second.mp3');
  assert.equal(audio.playCalls,2);
  assert.equal(controller.current().title,'Second');
});

test('track callbacks and subscribers never announce the next title against the previous audio source',()=>{
  const env=environment(),audio=new FakeAudio('/satans-loan.mp3'),seen=[];
  env.window.CMDContinuousPlayback.subscribe(event=>{if(event.type==='track')seen.push([event.track.audio,event.audio.src]);});
  const controller=env.window.CMDContinuousPlayback.create({audio,tracks:[{id:'satans-loan',title:"Satan's Loan",audio:'/satans-loan.mp3'},{id:'superstore-effect',title:'the superstore effect',audio:'/superstore-effect.mp3'}],onTrack:track=>seen.push([track.audio,audio.src])});
  controller.play();controller.next();controller.load(0,{autoplay:true});
  assert.ok(seen.length>=6);
  seen.forEach(([announced,playing])=>assert.equal(announced,playing,'Track changes must install their media source before publishing metadata'));
});

test('a background pause recovers when the document resumes',async()=>{
  const env=environment();
  const audio=new FakeAudio('/first.mp3');
  const controller=env.window.CMDContinuousPlayback.create({id:'release-player',audio,tracks:[{id:'first',title:'First',audio:'/first.mp3'}],loopLocal:true});
  controller.play();
  env.document.visibilityState='hidden';
  audio.paused=true;
  audio.emit('pause');
  const before=audio.playCalls;
  env.document.emit('resume');
  await Promise.resolve();
  assert.equal(audio.playCalls,before+1);
  assert.equal(controller.getState().wantsPlayback,true);
});

test('the prepared song is announced during the five-second Up Next window',()=>{
  const env=environment();
  const audio=new FakeAudio('/first.mp3');
  const events=[];
  env.window.CMDContinuousPlayback.subscribe(event=>events.push(event));
  env.window.CMDContinuousPlayback.create({
    id:'release-player',
    audio,
    tracks:[{id:'first',title:'First',audio:'/first.mp3'}],
    radio:{next(){return {id:'second',title:'Second',audio:'/second.mp3'}}}
  });
  audio.currentTime=176;
  audio.emit('timeupdate');
  const event=events.at(-1);
  assert.equal(event.type,'time');
  assert.equal(event.state.nextTrack.title,'Second');
  assert.equal(event.state.secondsRemaining,4);
});

test('a deliberate visible pause stays paused',()=>{
  const env=environment();
  const audio=new FakeAudio('/first.mp3');
  const controller=env.window.CMDContinuousPlayback.create({id:'release-player',audio,tracks:[{id:'first',title:'First',audio:'/first.mp3'}],loopLocal:true});
  controller.play();
  audio.pause();
  env.document.emit('resume');
  assert.equal(controller.getState().wantsPlayback,false);
  assert.equal(audio.paused,true);
});

test('an older paused player cannot overwrite the active player recovery record',()=>{
  const env=environment();
  const firstAudio=new FakeAudio('/first.mp3');
  const secondAudio=new FakeAudio('/second.mp3');
  const first=env.window.CMDContinuousPlayback.create({id:'first-player',audio:firstAudio,tracks:[{id:'first',title:'First',audio:'/first.mp3'}],loopLocal:true});
  const second=env.window.CMDContinuousPlayback.create({id:'second-player',audio:secondAudio,tracks:[{id:'second',title:'Second',audio:'/second.mp3'}],loopLocal:true});
  first.play();
  second.play();
  first.pause();
  env.document.visibilityState='hidden';
  env.document.emit('visibilitychange');
  const snapshot=JSON.parse(env.sessionStorage.getItem('cmd:playback-session:v1'));
  assert.equal(snapshot.playerId,'second-player');
  assert.equal(snapshot.wantsPlayback,true);
});

test('reload restores the same song and position from the tab session',async()=>{
  const storage=new Map();
  const firstEnv=environment({storage});
  const firstAudio=new FakeAudio('/first.mp3');
  const first=firstEnv.window.CMDContinuousPlayback.create({id:'release-player',audio:firstAudio,tracks:[{id:'first',title:'First',audio:'/first.mp3'}],loopLocal:true,route:'/release/'});
  first.play();
  firstAudio.currentTime=47;
  firstEnv.document.visibilityState='hidden';
  firstEnv.document.emit('visibilitychange');

  const restoredEnv=environment({storage,navigationType:'reload'});
  const restoredAudio=new FakeAudio('/first.mp3');
  restoredEnv.window.CMDContinuousPlayback.create({id:'release-player',audio:restoredAudio,tracks:[{id:'first',title:'First',audio:'/first.mp3'}],loopLocal:true,route:'/release/'});
  assert.equal(restoredAudio.loadCalls,1);
  restoredAudio.emit('loadedmetadata');
  await Promise.resolve();
  assert.equal(restoredAudio.currentTime,47);
  assert.equal(restoredAudio.playCalls,1);
  assert.equal(restoredEnv.navigator.audioSession.type,'playback');
});

test('release history is recorded on actual playback, not idle preparation or pause/resume',()=>{
  const env=environment(),audio=new FakeAudio(),heard=[];
  env.window.CMDCatalogCycle={remember:track=>heard.push(track.id)};
  const c=env.window.CMDContinuousPlayback.create({audio,tracks:[{id:'first',audio:'/first.mp3'},{id:'second',audio:'/second.mp3'}]});
  assert.deepEqual(heard,[]);c.play();assert.deepEqual(heard,[]);
  audio.emit('playing');c.pause();c.play();audio.emit('playing');
  assert.deepEqual(heard,['first']);c.next();audio.emit('playing');
  assert.deepEqual(heard,['first','second']);
});
test('a queued song put on break is skipped even when it was already prepared',()=>{
  const env=environment(),audio=new FakeAudio(),parked=new Set();
  env.window.CMDCatalogCycle={isOnBreak:id=>parked.has(id)};
  const c=env.window.CMDContinuousPlayback.create({audio,tracks:[{id:'first',audio:'/first.mp3'},{id:'second',audio:'/second.mp3'},{id:'third',audio:'/third.mp3'}]});
  assert.equal(c.peekNext().id,'second');parked.add('second');c.next();
  assert.equal(c.current().id,'third');
});
test('destroyed controllers cannot advance, recover or overwrite metadata from late events',()=>{
  const env=environment(),audio=new FakeAudio();let updates=0;
  const c=env.window.CMDContinuousPlayback.create({audio,tracks:[{id:'first',audio:'/first.mp3'},{id:'second',audio:'/second.mp3'}],onTrack:()=>updates++});
  c.play();c.destroy();const calls=audio.playCalls,changes=updates;
  audio.emit('ended');audio.emit('error');env.document.emit('resume');c.next();c.play();
  assert.equal(audio.playCalls,calls);assert.equal(updates,changes);assert.equal(audio.src,'/first.mp3');
});


test('idle controller creation cannot steal phone media actions from a playing controller',()=>{
  const env=environment(),actions={};
  env.navigator.mediaSession={setActionHandler:(name,fn)=>actions[name]=fn,setPositionState(){}};
  const a=new FakeAudio('/first.mp3'),b=new FakeAudio('/second.mp3');
  const first=env.window.CMDContinuousPlayback.create({audio:a,tracks:[{audio:'/first.mp3'}],loopLocal:true});first.play();
  const pause=actions.pause;
  env.window.CMDContinuousPlayback.create({audio:b,tracks:[{audio:'/second.mp3'}],loopLocal:true});
  assert.equal(actions.pause,pause);env.document.visibilityState='hidden';actions.pause();env.document.emit('resume');
  assert.equal(a.paused,true);assert.equal(b.playCalls,0);assert.equal(first.getState().wantsPlayback,false);
});
test('a retired background owner never restarts when the page resumes',()=>{
  const env=environment(),audio=new FakeAudio();
  const player=env.window.CMDContinuousPlayback.create({audio,tracks:[{audio:'/first.mp3'}],loopLocal:true});player.play();
  env.document.visibilityState='hidden';audio.pause();env.window.CMDPersistentSite.ownsPlayback=()=>false;
  env.document.visibilityState='visible';env.document.emit('visibilitychange');assert.equal(audio.playCalls,1);
});
test('the next recording starts from ended while hidden without a timer or new element',()=>{
  const env=environment(),audio=new FakeAudio();
  const player=env.window.CMDContinuousPlayback.create({audio,tracks:[{audio:'/first.mp3'},{audio:'/second.mp3'}]});player.play();
  env.document.visibilityState='hidden';audio.ended=true;audio.paused=true;audio.emit('ended');
  assert.equal(audio.src,'/second.mp3');assert.equal(audio.paused,false);assert.equal(audio.playCalls,2);
});

test('changing the upcoming queue preserves source, position and playback ownership',()=>{
  const env=environment(),audio=new FakeAudio();
  const tracks=['a','b','c'].map(id=>({id,title:id,audio:`/${id}.mp3`}));
  const controller=env.window.CMDContinuousPlayback.create({audio,tracks,radio:{next:()=>null},loopLocal:true});
  controller.load(1);audio.currentTime=42;
  const loads=audio.loadCalls,plays=audio.playCalls;
  controller.configureQueue({tracks:[tracks[2],tracks[0]],repeatOne:true});
  assert.equal(audio.src,'/b.mp3');assert.equal(audio.currentTime,42);
  assert.equal(audio.loadCalls,loads);assert.equal(audio.playCalls,plays);
  assert.deepEqual(Array.from(controller.getQueue(),t=>t.id),['a','b','c'],'already-played recordings are not duplicated in a repeat cycle');
  assert.equal(controller.peekNext().id,'c');
  audio.ended=true;audio.emit('ended');assert.equal(controller.current().id,'b');
  controller.next();assert.equal(controller.current().id,'c','manual Next still advances with repeat one');
});

test('repeat off stops at the end and repeat all can resume the same queue',()=>{
  const env=environment(),audio=new FakeAudio();
  const controller=env.window.CMDContinuousPlayback.create({audio,tracks:[{id:'a',audio:'/a.mp3'}],radio:{next:()=>null}});
  controller.play();audio.ended=true;audio.emit('ended');
  assert.equal(audio.playCalls,1);assert.equal(controller.getState().wantsPlayback,false);
  controller.configureQueue({loopLocal:true});controller.next();
  assert.equal(audio.playCalls,2);assert.equal(controller.current().id,'a');
});

test('a pause queued during screen lock cannot undo a successful foreground resume',()=>{
  const env=environment(),audio=new FakeAudio();
  const core=env.window.CMDContinuousPlayback.create({audio,tracks:[{audio:'/first.mp3'}]});
  core.play();audio.currentTime=53;
  env.document.visibilityState='hidden';env.document.emit('visibilitychange',{timeStamp:100});
  audio.paused=true; // The native player stops before the page can process its pause event.
  env.document.visibilityState='visible';env.document.emit('visibilitychange',{timeStamp:150});
  audio.emit('pause',{timeStamp:120});
  assert.deepEqual([audio.paused,core.getState().wantsPlayback,audio.playCalls,audio.currentTime],[false,true,2,53]);
  env.document.visibilityState='hidden';audio.pause();
  env.document.visibilityState='visible';env.document.emit('visibilitychange');
  assert.equal(audio.playCalls,3);
});

test('a delayed interruption from the hidden page resumes the current recording only once',()=>{
  const env=environment(),audio=new FakeAudio();
  const core=env.window.CMDContinuousPlayback.create({audio,tracks:[{audio:'/first.mp3'},{audio:'/second.mp3'}]});
  core.play();audio.currentTime=64;
  env.document.visibilityState='hidden';env.document.emit('visibilitychange',{timeStamp:100});
  env.document.emit('freeze',{timeStamp:110});
  env.document.visibilityState='visible';env.document.emit('visibilitychange',{timeStamp:250});
  audio.paused=true;audio.emit('pause',{timeStamp:130});
  env.document.emit('resume');env.windowEvents.emit('pageshow');
  assert.deepEqual([audio.paused,audio.playCalls,audio.loadCalls,audio.currentTime,core.current().audio],[false,2,0,64,'/first.mp3']);
  audio.paused=true;audio.emit('pause',{timeStamp:260});
  env.document.emit('resume');
  assert.equal(audio.paused,true,'a fresh, visible pause sticks');
});

test('only the most recent same-page audio recovers after screen lock',()=>{
  const env=environment(),a=new FakeAudio(),b=new FakeAudio('/other.mp3');
  const first=env.window.CMDContinuousPlayback.create({id:'one',audio:a,tracks:[{audio:'/first.mp3'}]});
  const second=env.window.CMDContinuousPlayback.create({id:'two',audio:b,tracks:[{audio:'/other.mp3'}]});
  first.play();env.document.visibilityState='hidden';a.pause();second.play();b.pause();
  env.document.visibilityState='visible';env.document.emit('visibilitychange');
  assert.deepEqual([a.paused,b.paused,a.playCalls,b.playCalls],[true,false,1,2]);
  assert.equal(env.window.CMDContinuousPlayback.readSnapshot().playerId,'two');
});

test('a lock-screen pause during reload cancels the pending metadata autoplay',()=>{
  const storage=new Map(),env=environment({storage}),audio=new FakeAudio();
  const opts={id:'one',tracks:[{audio:'/first.mp3'}]};
  const first=env.window.CMDContinuousPlayback.create({...opts,audio});
  first.play();audio.currentTime=54;
  env.document.visibilityState='hidden';env.document.emit('visibilitychange');
  const reload=environment({storage,navigationType:'reload'}),restored=new FakeAudio();
  const second=reload.window.CMDContinuousPlayback.create({...opts,audio:restored});
  second.pause();restored.emit('loadedmetadata');reload.document.emit('resume');
  assert.equal(restored.playCalls,0);assert.equal(restored.currentTime,54);
});
