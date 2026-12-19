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

export function lyricLines(raw=''){
  const text=raw.split(/^(?:# LYRICS|\[Lyrics\])\s*$/im).at(-1);
  const lines=[];
  for(const source of text.split(/\r?\n/)){
    const line=source.replace(/\[[^\]]*\]/g,'').trim();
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
      const exact=version===v.id&&cues.length>0;
      // The spoken preface to Her Story isn't a sung version of the lyric sheet.
      if(song.id==='her-story'&&v.id==='opening')continue;
      const editorial=EDITORIAL[song.id];
      const review=editorial?.variants?.[v.id]?.lyricsReview??editorial?.lyricsReview;
      const lines=exact?null:lyricLines(versions[v.id]||(review?'':fallback)||versions.main);
      if(!exact&&!lines.length)continue;
      index[key]={song:song.id,version:v.id,...(exact?{cues}:{lines})};
    }
  }
  if(write)fs.writeFileSync(path.join(root,'data/player-lyrics.json'),JSON.stringify(index)+'\n');
  return index;
}
if(process.argv[1]===fileURLToPath(import.meta.url))buildPlayerLyrics();
