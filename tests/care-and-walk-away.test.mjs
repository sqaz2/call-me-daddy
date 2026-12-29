import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = file => fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
const record = JSON.parse(read('content/releases/2026-12-28-care-and-walk-away.json'));
const story = read('care-and-walk-away/story.js');
test('the mic test is a captioned portrait video and stays outside the song queue',()=>{
  const html = read('care-and-walk-away/index.html');
  assert.equal(record.song.experience, '/care-and-walk-away/');
  assert.deepEqual(record.song.variants.map(v=>v.audio), [record.song.audio]);
  assert.match(html,/<video[^>]+controls playsinline preload="none"/);
  assert.match(html,/<track default kind="captions"/);
  const vtt=read('media/songs/2026/12/care-and-walk-away/mic-test.vtt');
  assert.match(vtt,/Here’s my new studio setup/);
  assert.match(vtt,/Perfect, perfect/);
});

function setup({started=true,saveData=false,playing=true}={}) {
  const nodes = {};
  for(const id of ['releaseAudio','songWords','lyricsToggle','setupDialog','watchSetup','closeSetup','setupVideo','clipLink']) {
    nodes[id]=Object.assign(new EventTarget(),{
      isConnected:true,ownerDocument:{defaultView:{}},paused:true,currentTime:0,
      pause(){this.paused=true},play(){this.paused=false;this.dispatchEvent(new Event('play'));return Promise.resolve()},
      removeAttribute(name){delete this[name]},load(){this.currentTime=0},
      showModal(){this.open=true},close(){this.open=false;this.dispatchEvent(new Event('close'))},
      click(){this.dispatchEvent(new Event('click'))}
    });
  }
  const audio=nodes.releaseAudio,video=nodes.setupVideo;
  if(started)Object.assign(audio,{src:record.song.audio,currentTime:43,paused:!playing});
  nodes.clipLink.href='/media/songs/2026/12/care-and-walk-away/mic-test.mp4';
  let media=started?audio:null;
  const player={
    getMedia:()=>media,
    getActive:()=>media?{activate(){media=audio}}:null,
    control(action){return media[action]()},
    connect(options){
      assert.equal(options.followPages,false);
      assert.equal(options.track.audio, nodes.clipLink.href);
      options.media.addEventListener('play',()=>{media=video},{once:true});
      return {destroy(){if(media===video)media=null}};
    }
  };
  const window=Object.assign(new EventTarget(),{CMDUniversalPlayer:player,CMD_SONGS:[record.song]});
  window.top=window;
  vm.runInNewContext(story,{window,navigator:{connection:{saveData}},document:{body:{dataset:{songId:record.song.id}},getElementById:id=>nodes[id]}});
  return {nodes,audio,video,player};
}
test('opening and closing the video preserves position and prior play or pause state',()=>{
  for(const playing of [true,false]){
    const {nodes,audio,video,player}=setup({playing});
    for(let open=0;open<2;open++){
      nodes.watchSetup.click();
      assert.ok(audio.paused && !video.paused);
      assert.equal(player.getMedia(),video);
      nodes.closeSetup.click();
      assert.equal(player.getMedia(),audio);
      assert.ok(video.paused);
      assert.equal(audio.paused,!playing);
      assert.equal(audio.currentTime,43);
    }
  }
});
test('metadata warmup respects data saving and watching first never starts the song',()=>{
  for(const saveData of [false,true]){
    const {nodes,audio,video,player}=setup({saveData,started:false});
    assert.equal(audio.src,saveData?undefined:record.song.audio);
    assert.equal(video.src,undefined);
    nodes.watchSetup.click();
    nodes.closeSetup.click();
    assert.equal(player.getMedia(),null);
    assert.ok(audio.paused && video.paused);
  }
});
