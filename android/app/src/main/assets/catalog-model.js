(function(root){
  const SITE='https://callmedaddy.musicsubject.com';
  function url(value){
    if(typeof value!=='string'||!value.trim())return '';
    try{
      const u=new URL(value,SITE);
      return u.origin===SITE&&u.protocol==='https:'&&!u.username&&!u.password?u.href:'';
    }catch{return ''}
  }
  const isAlbum=song=>song?.albumMode==='random';
  function variants(song){
    const choices=song?.variants?.some(v=>v?.audio)?song.variants:song?.audio?[{id:'main',label:song.kind||'Original',audio:song.audio}]:[];
    const used=new Set();
    return choices.filter(v=>{const audio=url(v?.audio);if(!audio||used.has(audio))return false;used.add(audio);return true});
  }
  function versionInfo(song,current={}){
    const choices=variants(song);
    // The playing source wins when IDs or cached catalogue metadata disagree.
    const index=current.audio?choices.findIndex(v=>url(v.audio)===url(current.audio)):choices.findIndex(v=>(v.id||'main')===(current.variantId||'main'));
    return {index,count:choices.length,number:index<0?0:index+1,variant:choices[index]||null};
  }
  // Formatting a row, opening a story and refreshing the catalogue never draw.
  function track(song,variant){
    const choices=variants(song);
    const v=variant||choices.find(item=>url(item.audio)===url(song.audio))||choices[0];
    if(!v||!url(v.audio))return null;
    const version=v.id||'main';
    const fallback=`/now-playing/?song=${encodeURIComponent(song.id)}&version=${encodeURIComponent(version)}`;
    const story=new URL(url(v.experience||song.experience)||url(fallback));
    story.searchParams.set('version',version);
    const share=new URL(url(v.shareUrl||song.shareUrl)||story.href);
    share.searchParams.set('version',version);
    const info=versionInfo(song,{audio:v.audio});
    return {id:`${song.id}:${version}`,songId:song.id,variantId:version,variantIndex:info.index,variantCount:info.count,
      title:isAlbum(song)?v.label||song.title:song.title||'Untitled',artist:song.artist||'MusicSubject × Call Me Daddy',
      label:isAlbum(song)?song.title:v.label||song.kind||'',audio:url(v.audio),cover:url(v.cover||song.cover)||url('/app/icon-512.png'),
      experience:story.href,shareUrl:share.href};
  }
  const playable=songs=>songs.filter(s=>variants(s).length);
  function pick(song,variantId){
    const choices=variants(song);
    if(!choices.length)return null;
    if(variantId){
      const exact=choices.find(v=>(v.id||'main')===variantId);
      return exact?track(song,exact):null;
    }
    return track(song,isAlbum(song)?choices[Math.floor(Math.random()*choices.length)]:undefined);
  }
  function latest(songs){
    return [...playable(songs)].sort((a,b)=>String(b.date||`${b.year||0}-01-01`).localeCompare(String(a.date||`${a.year||0}-01-01`))).map(s=>pick(s)).filter(Boolean);
  }
  function selectedQueue(songs,songId,variantId){
    const song=songs.find(s=>s.id===songId);if(!song)return[];
    const first=pick(song,variantId);
    return first?[first,...latest(songs.filter(s=>s.id!==songId))]:[];
  }
  function radio(songs,cycle){
    // Radio already picked the recording. Resolve by source and keep the
    // native queue compact instead of sending the complete variants array.
    return (cycle?.build?.(songs,{intent:'surprise',seed:cycle.createSeed(),ignoreHistory:false})||[])
      .map(t=>{
        const song=songs.find(s=>s.id===(t.songId||t.id));
        const {variant}=versionInfo(song,t);
        if(variant)return track(song,variant);
        return {...t,audio:url(t.audio),cover:url(t.cover)||url('/app/icon-512.png'),
          experience:url(t.experience)||url(`/now-playing/?song=${encodeURIComponent(t.songId||t.id)}&version=${encodeURIComponent(t.variantId||'main')}`),
          shareUrl:url(t.shareUrl||t.experience)||url('/music/')};
      }).filter(t=>t?.audio).slice(0,500);
  }
  const api={SITE,url,isAlbum,variants,versionInfo,track,pick,playable,latest,selectedQueue,radio};root.CatalogModel=api;
  if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
