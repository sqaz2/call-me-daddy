(()=>{
  const M=CatalogModel,$=id=>document.getElementById(id);
  let songs=[],filter='all',state={queue:[],track:{}},loader=null,pendingLoader=null,lastRefresh=0,loading=false,lastAudio='',lastMode='',queueKey='',seeking=false;
  const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
  let saved=new Set(read('saved-songs',[]));
  let switchSound=read('version-switch-sound',true)!==false;
  const send=(type,data={})=>{if(window.MusicSubjectNative)MusicSubjectNative.postMessage(JSON.stringify({type,...data}));else window.showError('This preview needs the Android app to play music.')};
  const time=value=>{const s=Math.max(0,Math.floor(Number(value)||0));return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`};
  window.showError=message=>{$('notice').querySelector('span').textContent=message;$('notice').hidden=false};
  $('notice').querySelector('button').onclick=()=>$('notice').hidden=true;
  function putImage(img,src){img.onerror=()=>{img.onerror=null;img.src='icon.png'};img.src=src||'icon.png'}
  const wantsPlayback=()=>!!state.wantsPlayback&&!state.ended&&!state.error;
  function versionInfo(track=state.track){
    const song=songs.find(s=>s.id===track?.songId),info=M.versionInfo(song,track);
    return song?info:{index:track?.variantIndex??-1,number:track?.variantIndex>=0?track.variantIndex+1:0,count:track?.variantCount||0};
  }
  function versionText(track=state.track){const info=versionInfo(track);return info.number?`${info.number} of ${info.count}`:''}
  function tapSong(song){
    if(state.track.songId!==song.id)return playSong(song);
    if(!wantsPlayback()&&!state.ended)return send('toggle');
    if(state.ended)return playSong(song);
    const info=versionInfo();
    if(info.count<2)return;
    const next=M.isAlbum(song)?M.pick(song):M.track(song,M.variants(song)[(info.index+1)%info.count]);
    send('selectVersion',{track:next,cue:switchSound,restart:true});
  }
  function tapCurrent(){
    const song=songs.find(s=>s.id===state.track.songId);
    if(song)tapSong(song);else if(!wantsPlayback())send('toggle');
  }
  function matches(song){
    const text=[song.title,song.kind,song.description,...M.variants(song).map(v=>v.label)].join(' ').toLowerCase();
    const q=$('search').value.trim().toLowerCase();
    return (!q||text.includes(q))&&(filter==='all'||filter==='saved'&&saved.has(song.id)||filter==='jokes'&&(song.shareCategory==='jokes'||/satir|comedy|parody/i.test(song.kind||''))||filter==='dubstep'&&/dubstep/i.test(text)||filter==='hiphop'&&/hip.?hop|\brap\b/i.test(text));
  }
  function render(){
    const visible=songs.filter(matches);$('songs').replaceChildren();$('count').textContent=`${visible.length} songs`;$('empty').hidden=!!visible.length;
    $('listTitle').textContent=filter==='saved'?'Your saved songs':'The catalogue';
    for(const song of visible){
      const row=document.createElement('article');row.className='song'+(state.track.songId===song.id?' active':'');row.dataset.song=song.id;
      const active=state.track.songId===song.id,n=M.variants(song).length,album=M.isAlbum(song);
      const start=document.createElement('button');start.className='song-start';start.setAttribute('aria-label',active&&wantsPlayback()&&n>1?album?`Play a random track from ${song.title}`:`Next version of ${song.title}, ${versionText()}`:active&&wantsPlayback()?`${song.title} is playing`:`${active?'Resume':'Play'} ${song.title}`);
      const img=document.createElement('img');img.alt='';img.loading='lazy';putImage(img,active?state.track.cover:M.track(song)?.cover);
      const copy=document.createElement('span');copy.className='song-copy';const title=document.createElement('strong');title.textContent=song.title;
      const label=document.createElement('small');
      if(album)label.textContent=active?`${versionText()} · ${state.track.title}`:`${n} songs · Random song`;
      else label.textContent=active?`${versionText() ? versionText()+' · ' : ''}${state.track.label||song.kind||'MusicSubject'}${n>1&&wantsPlayback()?' · Tap to switch':''}`:`${song.kind||'MusicSubject'} · ${n} ${n===1?'version':'versions'}`;
      copy.append(title,label);start.append(img,copy);start.onclick=()=>tapSong(song);
      const more=document.createElement('button');more.className='more';more.textContent='⋯';more.setAttribute('aria-label',`${album?'Tracks':'Versions'} and options for ${song.title}`);more.onclick=()=>showVersions(song);
      row.append(start,more);$('songs').append(row);
    }
  }
  function playQueue(queue){if(!queue.length){window.showError('No recordings are available yet. Refresh the catalogue.');return}send('play',{queue:queue.slice(0,500),index:0})}
  function playSong(song,variant,{watch=false}={}){
    if(variant&&state.track.songId===song.id){
      const track=M.track(song,variant);
      if(track.audio===state.track.audio){
        if(!watch||!wantsPlayback())send('toggle');
        return;
      }
      send('selectVersion',{track,cue:switchSound&&!watch});
    }
    else playQueue(M.selectedQueue(songs,song.id,variant?.id));
  }
  function storyTrack(song){
    if(state.track.songId!==song?.id)return song?M.track(song):state.track;
    const variant=M.versionInfo(song,state.track).variant;
    return variant?M.track(song,variant):state.track;
  }
  const stories=StoryPanel({getState:()=>state,findSong:id=>songs.find(s=>s.id===id),send,playSong,putImage,time});
  function openStory(song){
    const chosen=storyTrack(song);
    if($('versionPicker').open)$('versionPicker').close();
    if(chosen)stories.open(song,chosen);
  }
  function showVersions(song){
    $('versionList').replaceChildren();
    const choices=M.variants(song);$('versionPickerTitle').textContent=`${choices.length} ${M.isAlbum(song)?'songs':choices.length===1?'version':'versions'}`;
    for(const [index,variant] of choices.entries()){const button=document.createElement('button');button.textContent=`${index+1} of ${choices.length} · ${variant.label||variant.id||'Original'}`;if(M.url(variant.audio)===state.track.audio)button.setAttribute('aria-current','true');button.onclick=()=>{playSong(song,variant);$('versionPicker').close()};$('versionList').append(button)}
    const save=document.createElement('button');save.textContent=saved.has(song.id)?'♥ Remove from saved':'♡ Save song';save.onclick=()=>{toggleSaved(song.id);$('versionPicker').close()};$('versionList').append(save);
    const story=document.createElement('button');story.textContent=M.isAlbum(song)?'Open album and videos':'Read the song story';story.onclick=()=>openStory(song);$('versionList').append(story);
    $('versionPicker').showModal();
  }
  function toggleSaved(id){if(!id)return;if(saved.has(id))saved.delete(id);else saved.add(id);localStorage.setItem('saved-songs',JSON.stringify([...saved]));$('saveTrack').textContent=saved.has(state.track.songId)?'♥':'♡';render()}
  function installCatalogue(list,cached=false){
    songs=M.playable(list).sort((a,b)=>String(b.date||b.year||'').localeCompare(String(a.date||a.year||'')));
    render();updateVersionControls();$('catalogStatus').textContent=cached?'Saved catalogue · reconnect to check for new songs':`${songs.length} songs · updated just now`;
    $('playLatest').disabled=!songs.length;
    if(!cached){try{localStorage.setItem('catalog',JSON.stringify(list))}catch{}}
  }
  function refresh(){
    if(loading)return;loading=true;$('refresh').disabled=true;$('radio').disabled=true;$('catalogStatus').textContent='Checking for new songs…';
    const frame=document.createElement('iframe');frame.className='loader-frame';frame.title='Song catalogue';frame.src='catalog.html?refresh='+Date.now();pendingLoader=frame;document.body.append(frame);
  }
  addEventListener('message',event=>{
    if(event.origin!==location.origin||event.source!==pendingLoader?.contentWindow)return;
    if(!['catalog-ready','catalog-error'].includes(event.data?.type))return;
    loading=false;$('refresh').disabled=false;
    if(event.data.type==='catalog-ready'){
      loader?.remove();loader=pendingLoader;pendingLoader=null;lastRefresh=Date.now();installCatalogue(event.data.songs);$('radio').disabled=false;
    }else{pendingLoader.remove();pendingLoader=null;$('radio').disabled=!loader;$('catalogStatus').textContent=songs.length?'Could not refresh · showing saved songs':'Unable to load songs. Check your connection and tap ↻.'}
  });
  window.refreshIfStale=()=>{if(Date.now()-lastRefresh>120000)refresh()};
  $('refresh').onclick=refresh;$('playLatest').onclick=()=>playQueue(M.latest(songs));
  $('radio').onclick=()=>{const q=M.radio(songs,loader?.contentWindow.CMDCatalogCycle);if(q.length)playQueue(q);else window.showError('Connect and refresh to start a new mix.')};
  $('search').oninput=()=>{$('clearSearch').hidden=!$('search').value;render()};$('clearSearch').onclick=()=>{$('search').value='';$('clearSearch').hidden=true;render()};
  document.querySelectorAll('[data-filter]').forEach(button=>button.onclick=()=>{filter=button.dataset.filter;document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));render()});
  for(const id of ['miniPlay','play'])$(id).onclick=()=>send('toggle');for(const id of ['miniNext','next'])$(id).onclick=()=>send('next');$('previous').onclick=()=>send('previous');
  $('expand').onclick=()=>$('player').showModal();$('collapse').onclick=()=>$('player').close();$('closeVersions').onclick=()=>$('versionPicker').close();
  $('cycleTrack').onclick=$('miniCycle').onclick=tapCurrent;
  function updateSound(){ $('switchSound').setAttribute('aria-pressed',String(switchSound));$('switchSound').textContent=`Switch sound: ${switchSound?'On':'Off'}` }
  $('switchSound').onclick=()=>{switchSound=!switchSound;try{localStorage.setItem('version-switch-sound',JSON.stringify(switchSound))}catch{}updateSound()};updateSound();
  $('seek').oninput=()=>{seeking=true;$('position').textContent=time($('seek').value)};$('seek').onchange=()=>{send('seek',{seconds:Number($('seek').value)});seeking=false};
  $('saveTrack').onclick=()=>toggleSaved(state.track.songId);$('story').onclick=()=>openStory(songs.find(s=>s.id===state.track.songId));$('share').onclick=()=>{const track=storyTrack(songs.find(s=>s.id===state.track.songId));send('share',{url:track.shareUrl||track.experience,title:track.title})};
  $('versions').onclick=()=>{const song=songs.find(s=>s.id===state.track.songId);if(song)showVersions(song)};
  $('website').onclick=()=>send('open',{url:M.SITE});$('showQueue').onclick=()=>{$('queue').hidden=!$('queue').hidden};
  window.closePanel=()=>{if(stories.back())return true;if($('versionPicker').open){$('versionPicker').close();return true}if($('player').open){$('player').close();return true}return false};
  function updateVersionControls(){
    const track=state.track||{},info=versionInfo(track),text=versionText(track),label=[text,track.label].filter(Boolean).join(' · ');
    $('version').textContent=label;
    $('versionCount').textContent=text;$('versionCount').hidden=!text;
    $('miniVersionCount').textContent=info.number?`${info.number}/${info.count}`:'';$('miniVersionCount').hidden=!info.number;
    const album=M.isAlbum(songs.find(s=>s.id===track.songId));
    $('story').textContent=album?'Album & videos':'Song story';
    $('versions').textContent=album?`${info.count} songs`:info.count?`${info.count} ${info.count===1?'version':'versions'}`:'Versions';
    const action=wantsPlayback()?album?'Tap artwork for a random track':info.count>1?'Tap artwork for the next version':'One version available':'Tap artwork to resume';
    $('cycleHint').textContent=action;
    for(const id of ['cycleTrack','miniCycle'])$(id).setAttribute('aria-label',`${track.title||'Current song'}${text?`, ${text}`:''}. ${action}`);
  }
  window.receivePlayback=next=>{
    state={...next,track:next.track||{},queue:next.queue||[]};
    // Older installations saved the album title and a default version. Use
    // the restored audio to resolve its real row without changing the queue.
    const song=songs.find(s=>s.id===state.track.songId);
    if(M.isAlbum(song))state.track=storyTrack(song);
    stories.update();
    const track=state.track;
    $('dock').hidden=!track.audio;
    if(!track.audio)return;
    if(track.audio!==lastAudio||$('title').textContent!==track.title){lastAudio=track.audio;putImage($('miniCover'),track.cover);putImage($('cover'),track.cover);
      $('miniTitle').textContent=track.title;$('title').textContent=track.title;$('artist').textContent=track.artist;
      $('saveTrack').textContent=saved.has(track.songId)?'♥':'♡';try{loader?.contentWindow.CMDCatalogCycle?.remember(track)}catch{}
    }
    const mode=`${wantsPlayback()}:${track.audio}`;if(mode!==lastMode){lastMode=mode;render();updateVersionControls()}
    const buttonText=state.error?'↻':state.wantsPlayback&&!state.ended?'Ⅱ':'▶︎';
    for(const id of ['play','miniPlay']){$(id).textContent=buttonText;$(id).setAttribute('aria-label',state.error?'Retry playback':state.wantsPlayback&&!state.ended?'Pause':'Play')}
    $('miniLabel').textContent=[versionText(track),state.error?'Tap retry to reconnect':state.buffering?'Loading audio…':track.label||track.artist].filter(Boolean).join(' · ');
    $('playStatus').textContent=state.error|| (state.buffering?'Loading audio…':state.ended?'Queue finished':state.duration-state.position<=5&&state.queue[state.index+1]?`Up next: ${state.queue[state.index+1].title}`:'');
    $('miniProgress').style.width=`${state.duration?Math.min(100,state.position/state.duration*100):0}%`;
    if(!seeking){$('seek').max=state.duration||0;$('seek').value=state.position||0;$('position').textContent=time(state.position)}
    $('duration').textContent=time(state.duration);$('seek').disabled=!state.duration;
    $('next').disabled=$('miniNext').disabled=state.index>=state.queue.length-1;
    const nextKey=state.queue.map(t=>t.audio).join('|')+state.index;
    if(nextKey!==queueKey){queueKey=nextKey;$('queue').replaceChildren();state.queue.forEach((t,i)=>{const row=document.createElement('button');row.className='queue-row'+(i===state.index?' current':'');row.textContent=`${i===state.index?'▶︎':i+1}  ${t.title}`;const label=document.createElement('small');label.textContent=[versionText(t),t.label||t.artist].filter(Boolean).join(' · ');row.append(label);row.onclick=()=>i===state.index?tapCurrent():send('jump',{index:i});$('queue').append(row)})}
  };
  $('radio').disabled=true;const cached=read('catalog',[]);if(cached.length)installCatalogue(cached,true);refresh();send('ready');
})();
