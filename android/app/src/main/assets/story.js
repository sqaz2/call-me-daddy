// The Media3 session remains the only source of album audio. The story view
// observes its clock and sends transport commands only on explicit taps.
function StoryPanel({getState,findSong,send,playSong,putImage,time}){
  const M=CatalogModel,$=id=>document.getElementById(id);
  const panel=$('storyPanel'),page=$('storyPage'),album=$('albumView'),rows=$('albumRows');
  const screen=$('screen'),film=$('picture'),joining=$('joining'),seek=$('storySeek');
  let song,selected,watching,following=false,dragging=false;
  const playing=s=>s.wantsPlayback&&!s.error&&!s.ended;
  const advancing=s=>s.playing&&!s.buffering&&playing(s);
  const clock=s=>(s.position||0)+(advancing(s)&&s.sampledAt?Math.max(0,Date.now()-s.sampledAt)/1000:0);

  function closeVideo(){
    if(!watching)return;
    clearTimeout(watching.timeout);
    if(watching.frame!=null)film.cancelVideoFrameCallback(watching.frame);
    watching=null;
    screen.classList.remove('expanded');
    screen.hidden=true;
    film.pause();
    film.removeAttribute('src');
    film.load();
  }
  function failed(){
    closeVideo();
    $('pictureError').hidden=false;
  }
  function startFilm(session){
    if(session.starting||!film.paused)return;
    session.starting=true;
    film.play().catch(e=>{
      if(session===watching&&e.name!=='AbortError')failed();
    }).finally(()=>{session.starting=false});
  }
  function inspectFrame(session){
    if(!film.requestVideoFrameCallback||session.frame!=null||joining.hidden)return;
    session.frame=film.requestVideoFrameCallback((_,frame)=>{
      session.frame=null;
      if(session!==watching)return;
      const state=getState();
      if(!film.seeking&&state.track.audio===session.audio&&Math.abs(frame.mediaTime-clock(state))<.12){
        joining.hidden=true;
      }else inspectFrame(session);
    });
  }
  function syncVideo(){
    const session=watching;
    if(!session)return;
    const s=getState();
    if(document.hidden)return film.pause();
    if(s.track.audio!==session.audio){
      // An explicit Watch on another row has to wait for native confirmation.
      if(session.confirmed)closeVideo();
      return;
    }
    session.confirmed=true;
    clearTimeout(session.timeout);
    if(s.ended||s.error)return closeVideo();
    if(!advancing(s))film.pause();
    if(film.readyState>=1&&!film.seeking){
      const position=clock(s);
      const lag=position-film.currentTime;
      if(Math.abs(lag)>(advancing(s) ? .20 : .06)){
        joining.hidden=false;
        film.currentTime=Math.min(position,film.duration);
        film.playbackRate=1;
      }else{
        film.playbackRate=1+Math.max(-.16,Math.min(.16,lag*1.5));
        if((!film.requestVideoFrameCallback||!advancing(s))&&Math.abs(lag)<.1&&film.readyState>=2)joining.hidden=true;
      }
    }
    inspectFrame(session);
    if(advancing(s)&&!film.ended)startFilm(session);
  }
  function watch(variant){
    const audio=M.url(variant.audio),s=getState();
    if(s.track.audio!==audio||!playing(s))playSong(song,variant,{watch:true});
    if(watching?.audio!==audio){
      closeVideo();
      $('pictureError').hidden=true;
      const session=watching={audio,confirmed:false};
      session.timeout=setTimeout(()=>{if(watching===session&&!session.confirmed)failed()},15000);
      screen.hidden=false;joining.hidden=false;
      film.muted=film.defaultMuted=true;
      film.setAttribute('aria-label',variant.label+' music video');
      // This stream has no audio track, so it cannot claim audio focus.
      film.src=M.url(variant.video).replace(/\.mp4$/,'.picture.mp4');
      if(s.track.audio===audio)film.currentTime=clock(s);
      startFilm(session);
      syncVideo();
    }
    screen.scrollIntoView({block:'nearest'});
  }
  function renderAlbum(){
    const list=M.variants(song);
    putImage($('albumCover'),M.url(song.cover));
    $('albumTitle').textContent=song.title;
    $('albumKind').textContent=song.kind||'Album';
    const videos=list.filter(v=>M.url(v.video)).length;
    $('albumCount').textContent=list.length+' songs'+(videos?' · '+videos+' videos':'');
    $('albumDraw').onclick=$('albumShuffle').onclick=()=>{
      const picked=M.pick(song);
      if(!picked)return;
      closeVideo();
      if(getState().track.songId===song.id)send('selectVersion',{track:picked,restart:true});
      else playSong(song,M.versionInfo(song,picked).variant);
    };
    for(const [index,variant] of list.entries()){
      const li=document.createElement('li'),cut=document.createElement('button');
      cut.className='cut';cut.dataset.audio=M.url(variant.audio);
      cut.setAttribute('aria-label','Play '+variant.label);
      const icon=document.createElement('span'),title=document.createElement('strong'),length=document.createElement('small');
      icon.textContent='▶︎';title.textContent=variant.label;
      length.textContent='Track '+(index+1)+(variant.duration?' · '+time(Math.round(variant.duration)):'');
      cut.append(icon,title,length);
      cut.onclick=()=>{if(watching?.audio!==cut.dataset.audio)closeVideo();playSong(song,variant)};
      li.append(cut);
      if(M.url(variant.video).endsWith('.mp4')){
        const button=document.createElement('button'),poster=document.createElement('img');
        button.className='watch';button.dataset.watch=variant.id;
        button.setAttribute('aria-label','Watch '+variant.label);
        poster.alt='';poster.loading='lazy';putImage(poster,M.url(variant.poster||variant.cover));
        button.append(poster,'Watch');
        button.onclick=()=>watch(variant);
        li.append(button);
      }
      rows.append(li);
    }
  }
  function update(){
    if(!panel.open)return;
    const s=getState(),track=s.track;
    // Stories opened from the player follow native next/previous, including
    // headset and lock screen commands. Browsing another release stays silent.
    if(following&&track.audio&&selected.audio!==track.audio){
      if(!album.hidden&&song.id===track.songId)selected=track;
      else show(findSong(track.songId),track);
    }
    if(selected.audio===track.audio||(!album.hidden&&song.id===track.songId))following=true;
    $('storyDock').hidden=!track.audio;
    $('storyPlaying').textContent=track.title||'';
    $('storyTime').textContent=time(s.position)+' / '+time(s.duration);
    $('storyToggle').textContent=playing(s)?'Ⅱ':'▶︎';
    $('storyToggle').setAttribute('aria-label',playing(s)?'Pause':'Play');
    $('storyNext').disabled=s.index>=s.queue.length-1;
    if(!dragging){seek.max=s.duration||0;seek.value=s.position||0;seek.disabled=!s.duration}
    if(!album.hidden){
      for(const cut of rows.querySelectorAll('.cut')){
        const active=cut.dataset.audio===track.audio;
        const changed=active&&cut.getAttribute('aria-pressed')!=='true';
        cut.setAttribute('aria-pressed',String(active));
        cut.setAttribute('aria-label',(active&&playing(s)?'Pause ':'Play ')+cut.querySelector('strong').textContent);
        if(changed&&!watching)cut.scrollIntoView({block:'nearest'});
        cut.firstChild.textContent=active&&playing(s)?'Ⅱ':'▶︎';
      }
      syncVideo();
    }
  }
  function show(item,track){
    closeVideo();
    page.replaceChildren();
    rows.replaceChildren();
    song=item;selected=track;
    const isAlbum=M.isAlbum(song);
    $('storyHeading').textContent=isAlbum?'Album':track.title;
    album.hidden=!isAlbum;page.hidden=isAlbum;
    $('pictureError').hidden=true;
    if(isAlbum)renderAlbum();
    else{
      // A site document stays on its own origin, outside the app bridge.
      const frame=document.createElement('iframe');
      frame.title='Song story';
      frame.setAttribute('sandbox','allow-scripts allow-same-origin');
      frame.src=M.url(track.experience)||M.url('/now-playing/?song='+encodeURIComponent(track.songId)+'&version='+encodeURIComponent(track.variantId||'main'));
      page.replaceChildren(frame);
    }
    album.scrollTop=0;
  }
  function open(item,track){
    following=false;
    show(item,track);
    panel.showModal();
    update();
  }
  function close(){
    closeVideo();
    page.replaceChildren();
    rows.replaceChildren();
    dragging=false;
    panel.close();
  }
  function back(){
    if(!panel.open)return false;
    if(screen.classList.contains('expanded'))screen.classList.remove('expanded');
    else if(watching)closeVideo();
    else close();
    return true;
  }
  $('storyShare').onclick=()=>{
    const live=getState().track;
    const exact=M.isAlbum(song)&&live.songId===song.id?M.versionInfo(song,live).variant:null;
    const track=exact?M.track(song,exact):selected;
    send('share',{url:track.shareUrl||track.experience,title:track.title});
  };
  $('backStory').onclick=close;
  panel.addEventListener('cancel',event=>{event.preventDefault();back()});
  $('storyToggle').onclick=film.onclick=()=>send('toggle');
  $('storyNext').onclick=()=>{closeVideo();send('next')};
  seek.oninput=()=>{dragging=true;$('storyTime').textContent=time(seek.value)};
  seek.onchange=()=>{dragging=false;send('seek',{seconds:Number(seek.value)})};
  seek.onpointercancel=seek.onblur=()=>{dragging=false};
  $('closePicture').onclick=closeVideo;
  $('expandPicture').onclick=()=>screen.classList.toggle('expanded');
  for(const event of ['loadedmetadata','playing','seeked','canplay'])film.addEventListener(event,syncVideo);
  film.addEventListener('error',()=>{if(watching&&film.error)failed()});
  document.addEventListener('visibilitychange',syncVideo);
  return {open,update,back};
}
