const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

function setup(writeText){
  const window={},status={},field={focus(){},select(){this.selected=true}};
  const button={addEventListener(event,fn){this[event]=fn}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../player-lyrics.js'),'utf8'),{
    window,navigator:{clipboard:{writeText}},document:{execCommand:()=>false},
    setTimeout(){},clearTimeout(){}
  });
  return {...window.CMDPlayerLyrics,button,status,field};
}

test('plain lyrics preserve repeats and punctuation while dropping time cues, labels and breaks',()=>{
  const {plainLyrics}=setup();
  const cues=[[1,'[Verse 1]'],[2,'[00:02.00] A line!'],[5,null],[8,'Pre-Chorus:'],
    [9,'Again'],[11,''],[12,'[Final Chorus] Again'],[14,'Outro']];
  assert.equal(plainLyrics(cues),'A line!\nAgain\nAgain');
  assert.equal(plainLyrics(['Intro\r\nVerse 2:\r\nChorus of voices','[Instrumental]']),'Chorus of voices');
});

test('Copy lyrics uses the current sheet and leaves the clipboard alone on an empty sheet',async()=>{
  const writes=[];
  const {bindCopy,button,status,field}=setup(async text=>writes.push(text));
  let rows=[[0,null]];
  bindCopy(button,()=>rows,status,field);
  await button.click();
  assert.equal(status.textContent,'No lyrics to copy.');
  rows=[[1,'[Hook] One'],[3,'One']];
  await button.click();
  assert.deepEqual(writes,['One\nOne']);
  assert.equal(status.textContent,'Lyrics copied.');
  assert.equal(field.hidden,true);
});

test('a delayed clipboard denial cannot reveal the previous recording after a switch',async()=>{
  let deny;
  const {bindCopy,button,status,field}=setup(()=>new Promise((_,reject)=>{deny=reject}));
  let rows=['Old'];
  const reset=bindCopy(button,()=>rows,status,field);
  const pending=button.click();
  rows=['[Verse] New'];
  reset();
  deny();
  await pending;
  assert.equal(field.hidden,true);
  assert.equal(status.textContent,'');
  const current=button.click();
  deny();
  await current;
  assert.equal(field.hidden,false);
  assert.equal(field.selected,true);
  assert.equal(field.value,'New');
});
