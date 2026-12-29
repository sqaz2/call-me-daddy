// Compile the published sheets once per release. The player never scrapes an
// iframe or assigns a set of recording-specific cues to a different version.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {attributes,decodeHTML,routePath} from '../song-social.mjs';
import {EDITORIAL} from '../library/editorial.mjs';
import {LIBRARY_LYRICS} from '../library/lyric-sheets.mjs';
import {loadCatalog} from './sync-song-links.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

// Selected releases have the words in their actual MP3 but no usable
// song-level sheet. Only read the relevant ID3 frames, never audio or artwork.
// Tags can be stale too, so require matching words from the released song.
const checks={
  'big-dick-willy':/big dick willy/i,
  'cheap-to-inform':/you gave me a roof/i,
  'numbness-as-a-trap':/ketamine, take me out/i,
  'will-to-live':/will to live don't leave/i,
  'broke-my-mug-not-my-song':/\bmug\b/i,
  'sqaz-kill-you':/\bkill you\b/i,
  'ashes-in-eastwood':/\bmarshmallows?\b/i,
  'find-your-people':/find your people/i
};
export function embeddedLyrics(file){
  if(!fs.existsSync(file))return '';
  const fd=fs.openSync(file,'r');
  const header=Buffer.alloc(10);
  const size=offset=>header.subarray(offset,offset+4).reduce((a,b)=>a*128+b,0);
  try{
    if(fs.readSync(fd,header,0,10,0)!==10||header.toString('ascii',0,3)!=='ID3')return '';
    const version=header[3],end=10+size(6);
    if(![3,4].includes(version)||header[5]&0xc0)return '';
    for(let at=10;at+10<=end;){
      if(fs.readSync(fd,header,0,10,at)!==10)break;
      const type=header.toString('ascii',0,4);
      const length=version===3?header.readUInt32BE(4):size(4);
      if(!length||!header[0]||at+10+length>end)break;
      if(type==='USLT'&&length>5&&length<65536&&!header[9]){
        const body=Buffer.alloc(length);
        if(fs.readSync(fd,body,0,length,at+10)!==length)break;
        const codec=['latin1','utf-16','utf-16be','utf-8'][body[0]];
        if(!codec)break;
        const tag=new TextDecoder(codec).decode(body.subarray(4));
        const split=tag.indexOf('\0');
        if(split>=0)return tag.slice(split+1).replace(/\0/g,'').trim();
      }
      at+=10+length;
    }
    return '';
  }finally{fs.closeSync(fd)}
}

export function lyricLines(raw=''){
  const text=raw.split(/^(?:# LYRICS|\[Lyrics\])\s*$/im).at(-1);
  const lines=[];
  for(const source of text.split(/\r?\n/)){
    const line=source.replace(/^Verse 1\]/i,'').replace(/\[[^\]]*\]/g,'').trim();
    if(!line||/^(?:tags:|---|song lyrics:|title:|#|“Under Watch”|ONE BRICK$|THE COMMUNITY BOYFRIEND$|I’d Pick You First$)/i.test(line))continue;
    if(/^(?:(?:final|pre)[- ]?)?(?:verse|chorus|intro|outro|bridge|hook|pre|drop(?: \/ hook)?|refrain|instrumental|breakdown)(?:\s*\d+)?\s*[:.]?(?:\s*\(.*\))?$/i.test(line))continue;
    // A few archive sheets store a whole verse on one line. Wrap at word
    // boundaries without rewriting the words.
    let rest=line;
    while(rest.length>76){
      const stop=rest.slice(0,68).search(/[,.!?…]\s+(?!.*[,.!?…]\s)/);
      const cut=stop>25?stop+1:rest.lastIndexOf(' ',68);
      if(cut<1)break;
      lines.push(rest.slice(0,cut));rest=rest.slice(cut).trimStart();
    }
    if(rest)lines.push(rest);
  }
  return lines;
}
function pageSheets(html){
  const raw=html.match(/<script\b[^>]*\bid="releaseLyricsData"[^>]*>([\s\S]*?)<\/script>/i);
  const versions=raw?JSON.parse(raw[1]):{};
  const tag=html.match(/<div\b[^>]*\bid="releaseLyrics"[^>]*>/i);
  const timed=attributes(tag?.[0]||'');
  const cues=[];
  if(timed['data-version']){
    for(const [,button,words] of html.matchAll(/(<button\b[^>]*\bdata-at="[^"]+"[^>]*>)([\s\S]*?)<\/button>/gi)){
      cues.push([Number(attributes(button)['data-at']),decodeHTML(words.replace(/<[^>]+>/g,'')).trim()]);
    }
    for(const t of timed['data-breaks']?.trim().split(/\s+/)||[])cues.push([Number(t),'']);
    cues.sort((a,b)=>a[0]-b[0]);
  }
  return {versions,cues,version:timed['data-version']};
}
export function buildPlayerLyrics(write=true){
  const context={window:{}};
  vm.runInNewContext(read('data/song-lyrics.js'),context);
  const index=Object.create(null);
  for(const song of loadCatalog()){
    const page=song.experience&&path.join(routePath(song.experience),'index.html');
    const html=page&&fs.existsSync(path.join(root,page))?read(page):'';
    const {versions,version,cues}=pageSheets(html);
    const source=context.window.CMDSongLyrics;
    let fallback=LIBRARY_LYRICS[song.id]?.lyrics||source.lyrics(song.id);
    // These archive entries share clip IDs across releases. Exclude text
    // explicitly flagged for review and avoid showing another title's sheet.
    if(song.id==='broke-my-mug-not-my-song'&&fallback===source.lyrics('never-come-back-down'))fallback='';
    if(song.id==='namaste-hamster'&&fallback===source.lyrics('the-loudest-one-in-my-head')){
      const hamster=source.get('will-to-live');
      const clip=source.get(song.id)?.sunoUrl?.split('/').at(-1);
      fallback=hamster?.clipIds?.includes(clip)&&/^Namaste hamster/im.test(hamster.lyrics)?hamster.lyrics:'';
    }
    const variants=song.variants?.length?song.variants:[{id:'main',audio:song.audio}];
    for(const v of variants){
      if(!v.audio||v.collection==='hip-hop-beats'||song.kind==='instrumental')continue;
      const key=new URL(v.audio,'https://local.invalid').pathname;
      // A recording-specific cue sheet takes priority over the full song's lyrics.
      if(v.lyricCues){
        if(!/^content\/sources\/[a-z0-9-]+\.json$/.test(v.lyricCues))throw new Error('Invalid cue path for '+key);
        const rows=JSON.parse(read(v.lyricCues));
        if(!Array.isArray(rows)||!rows.length||!rows.every((row,i)=>
          Array.isArray(row)&&row.length===2&&typeof row[1]==='string'&&Number.isFinite(row[0])&&row[0]>=0&&
          (!i||row[0]>rows[i-1][0])&&(!v.duration||row[0]<=v.duration)
        ))throw new Error('Invalid lyric cues for '+key);
        index[key]={song:song.id,version:v.id,cues:rows};
        continue;
      }
      const exact=version===v.id&&cues.length>0;
      // The spoken preface to Her Story isn't a sung version of the lyric sheet.
      if(song.id==='her-story'&&v.id==='opening')continue;
      const editorial=EDITORIAL[song.id];
      const review=editorial?.variants?.[v.id]?.lyricsReview??editorial?.lyricsReview;
      let text=versions[v.id]||(review?'':fallback)||versions.main;
      const check=checks[song.id];
      if(!exact&&!text&&check){
        const words=embeddedLyrics(path.join(root,decodeURIComponent(key)));
        if(check.test(words))text=words;
      }
      const lines=exact?null:lyricLines(text);
      if(!exact&&!lines.length)continue;
      index[key]={song:song.id,version:v.id,...(exact?{cues}:{lines})};
    }
  }
  if(write){
    const rows=Object.values(index);
    console.log('Player lyrics for %d recordings and %d songs (%d with authored timings).',
      rows.length,new Set(rows.map(r=>r.song)).size,rows.filter(r=>r.cues).length);
  }
  if(write)fs.writeFileSync(path.join(root,'data/player-lyrics.json'),JSON.stringify(index)+'\n');
  return index;
}
if(process.argv[1]===fileURLToPath(import.meta.url))buildPlayerLyrics();
