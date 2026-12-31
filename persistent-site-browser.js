(()=>{
  // Lightweight visit memory also covers direct arrivals on song pages.
  if(!window.CMDVisitHistory&&document.createElement&&document.head?.appendChild){
    const visit=document.createElement('script');visit.src='/visit-history.js?v=20260908-latest-1';
    document.head.appendChild(visit);
  }
  const VERSION='20261219-slim-1';
  const CLAIM='cmd:claim-playback';
  const PAUSE='cmd:pause-playback';
  const REFRESH='cmd:refresh-clearance';
  const pauseMedia=el=>{try{const controller=el.__cmdContinuousPlaybackController;if(controller)controller.pause();else el.pause()}catch{}};
  const isAudibleMedia=el=>el instanceof HTMLAudioElement||el?.tagName==='AUDIO'||((el instanceof HTMLVideoElement||el?.tagName==='VIDEO')&&!el.muted);

  if(window.top!==window.self){
    if(window.CMDPersistentSite?.version===VERSION)return;
    const pauseLocal=()=>{
      document.querySelectorAll('audio,video').forEach(el=>{if(!isAudibleMedia(el))return;pauseMedia(el)});
      document.dispatchEvent(new CustomEvent('cmd:persistent-pause'));
    };
    const claimPlayback=()=>{
      const site=topSite();
      if(site?.claimPlayback){site.claimPlayback(window);return}
      try{window.parent.postMessage({type:CLAIM},location.origin)}catch{}
    };
    const refresh=()=>{try{window.parent.postMessage({type:REFRESH},location.origin)}catch{}};
    const topSite=()=>{try{return window.top.location.origin===location.origin?window.top.CMDPersistentSite:null}catch{return null}};
    addEventListener('message',event=>{if(event.origin!==location.origin||event.source!==window.parent)return;if(event.data?.type===PAUSE&&topSite()?.ownsPlayback?.(window)!==true)pauseLocal()});
    document.addEventListener('play',event=>{if(isAudibleMedia(event.target)&&!event.target.paused)claimPlayback()},true);
    window.CMDPersistentSite={
      version:VERSION,setSession:value=>{if(value)claimPlayback()},claimPlayback,refreshClearance:refresh,
      // Never navigate/unload the frame that owns the running audio.
      ownsPlayback:()=>topSite()?.ownsPlayback?.(window)??true,
      open:url=>{const site=topSite();if(site?.open)site.open(url);else location.href=url},
      followTrack:track=>topSite()?.followTrack?.(track),cancelFollow:()=>topSite()?.cancelFollow?.(),
      makeSongLink(container,track,{show=false}={}){
        if(!container)return null;let link=container.querySelector('.cmd-now-song-link');
        if(!link){link=document.createElement('a');link.className='cmd-now-song-link';link.textContent='Open this song →';container.appendChild(link)}
        const href=track?.experience||'';link.hidden=!(show&&href);if(href)link.href=href;return link;
      }
    };
    return;
  }
  if(window.CMDPersistentSite?.version===VERSION)return;
  const originUrl=location.href;
  const initialReferrer=(()=>{try{const u=new URL(document.referrer);return u.origin===location.origin?u.href:''}catch{return''}})();
  let overlay=null,viewFrame=null,ownerWindow=window,session=false,internalNav=false,clearanceRaf=0,clearanceObserver=null,resumePrompt=null;
  let backGuardArmed=false;
  const frames=new Set();
  const PLAYBACK_KEY='cmd:playback-session:v1';
  const readPlaybackSnapshot=()=>{try{const s=JSON.parse(sessionStorage.getItem(PLAYBACK_KEY)||'null');return s&&s.wantsPlayback&&Date.now()-s.updatedAt<12*60*60*1000?s:null}catch{return null}};
  const removeResumePrompt=()=>{resumePrompt?.remove();resumePrompt=null};
  const offerPlaybackResume=()=>{
    const snapshot=readPlaybackSnapshot();if(!snapshot?.page||new URLSearchParams(location.search).get('cmdResume')==='1')return;
    let target;try{target=new URL(snapshot.page,location.origin)}catch{return}
    if(target.pathname===location.pathname&&target.search===location.search)return;
    const mount=()=>{
      if(resumePrompt||playingMediaIn(window))return;
      const style=document.createElement('style');
      style.textContent='.cmd-resume-music{position:fixed;z-index:2147483600;left:max(12px,env(safe-area-inset-left));right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));display:flex;align-items:center;gap:10px;max-width:520px;margin:auto;padding:10px;border:1px solid rgba(255,255,255,.2);border-radius:18px;background:rgba(8,8,8,.94);backdrop-filter:blur(16px);box-shadow:0 12px 38px rgba(0,0,0,.5);color:#f4f0e8;font:800 12px/1.25 system-ui,sans-serif}.cmd-resume-music strong{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cmd-resume-music button{min-height:38px;border:0;border-radius:999px;padding:0 15px;background:#f4f0e8;color:#080808;font:900 12px/1 system-ui,sans-serif;cursor:pointer}.cmd-resume-music .cmd-resume-dismiss{width:34px;padding:0;background:rgba(255,255,255,.1);color:#fff}';
      document.head.appendChild(style);
      resumePrompt=document.createElement('div');resumePrompt.className='cmd-resume-music';resumePrompt.setAttribute('role','region');resumePrompt.setAttribute('aria-label','Resume music');
      const title=document.createElement('strong');title.textContent=`♪ ${snapshot.track?.title||'Your music'}`;
      const resume=document.createElement('button');resume.type='button';resume.textContent='Resume music';resume.addEventListener('click',()=>{target.searchParams.set('cmdResume','1');location.href=target.href});
      const dismiss=document.createElement('button');dismiss.type='button';dismiss.className='cmd-resume-dismiss';dismiss.setAttribute('aria-label','Dismiss resume music');dismiss.textContent='×';dismiss.addEventListener('click',()=>{try{sessionStorage.setItem(PLAYBACK_KEY,JSON.stringify({...snapshot,wantsPlayback:false,updatedAt:Date.now()}))}catch{}removeResumePrompt()});
      resumePrompt.append(title,resume,dismiss);document.body.appendChild(resumePrompt);
    };
    if(document.body)mount();else addEventListener('DOMContentLoaded',mount,{once:true});
  };
  const playerSelectors=[
    '.cmd-universal-player:not([hidden])','.ss-player:not([hidden])',
    '.catalog-player:not([hidden])','.sad-player:not([hidden])','.sad-song-player:not([hidden])',
    '.trilogy-player-shell:not([hidden])','#pickPlayer:not([hidden])','#oftPlayer:not([hidden])',
    '#armandoPlayer:not([hidden])','#wifiPlayer:not([hidden])','.archive-player:not([hidden])','.player:not([hidden])'
  ];
  const sameOriginUrl=value=>{try{const u=new URL(value,location.href);return u.origin===location.origin?u:null}catch{return null}};
  const armBackGuard=()=>{
    if(backGuardArmed||!initialReferrer)return;const target=sameOriginUrl(initialReferrer);if(!target)return;backGuardArmed=true;
    try{const current=history.state&&typeof history.state==='object'?history.state:{};history.replaceState({...current,cmdOwnerBase:true,cmdBackTarget:target.href},'',location.href);history.pushState({cmdOwnerGuard:true,cmdBackTarget:target.href},'',location.href)}catch{}
  };
  const playingMediaIn=win=>{try{return [...win.document.querySelectorAll('audio,video')].find(el=>isAudibleMedia(el)&&!el.paused&&!el.ended)||null}catch{return null}};
  const ownerIsActive=()=>ownerWindow!==window?session:Boolean(playingMediaIn(window)||session);
  const pauseWindow=win=>{
    if(!win)return;
    if(win===window){document.querySelectorAll('audio,video').forEach(el=>{if(!isAudibleMedia(el))return;pauseMedia(el)});document.dispatchEvent(new CustomEvent('cmd:persistent-pause'));return}
    // A frozen frame can receive a duplicate postMessage long after it has
    // regained playback. Use the same-origin handoff or the message, once.
    try{
      win.document.querySelectorAll('audio,video').forEach(el=>{if(isAudibleMedia(el))pauseMedia(el)});
      win.document.dispatchEvent(new CustomEvent('cmd:persistent-pause'));
    }catch{try{win.postMessage({type:PAUSE},location.origin)}catch{}}
  };
  const frameForWindow=win=>[...frames].find(f=>f.contentWindow===win)||null;
  const cleanupFrames=()=>{const ownerFrame=frameForWindow(ownerWindow);[...frames].forEach(frame=>{if(frame===viewFrame||frame===ownerFrame)return;frame.remove();frames.delete(frame)})};
  // Inspect the page in front, not a retained (potentially still playing) owner.
  const viewingDocument=()=>viewFrame?.contentDocument||document;
  function syncVideoMode(){
    const doc=viewingDocument();
    const cinema=doc?.querySelector?.('#cinema:not([hidden]) video');
    const native=[...(doc?.querySelectorAll?.('video[controls]')||[])].some(video=>
      !video.paused&&!video.ended&&video.getClientRects().length);
    const on=Boolean(cinema||native||doc?.fullscreenElement);
    const html=document.documentElement;
    if(html.classList.contains('cmd-video-view')===on)return;
    html.classList[on?'add':'remove']('cmd-video-view');
    if(on){removeResumePrompt();window.CMDUniversalPlayer?.closePanels?.()}
    scheduleClearance();
  }
  function watchVideo(doc){
    const stage=doc?.getElementById?.('cinema');
    if(stage)new MutationObserver(syncVideoMode).observe(stage,{attributes:true,attributeFilter:['hidden']});
    for(const name of ['play','pause','ended','fullscreenchange','emptied'])
      doc?.addEventListener(name,syncVideoMode,true);
    syncVideoMode();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>watchVideo(document),{once:true});
  else watchVideo(document);
  const updatePillState=()=>{
    if(!overlay)return;const pill=overlay.querySelector('.cmd-site-session-pill');if(!pill)return;
    const viewOwns=viewFrame&&viewFrame.contentWindow===ownerWindow;
    // The close button in the dock replaces the duplicate floating badge.
    const dock=document.querySelector('.cmd-universal-player');
    pill.hidden=!overlay.classList.contains('is-open')||!session||Boolean(viewOwns)||
      Boolean(dock&&!dock.hidden)||document.documentElement.classList.contains('cmd-video-view');
  };
  const claimOwner=win=>{
    if(!win)return;removeResumePrompt();
    const previousOwner=ownerWindow;ownerWindow=win;
    if(previousOwner!==win)pauseWindow(previousOwner);
    session=true;if(win===window)armBackGuard();cleanupFrames();updatePillState();scheduleClearance();
  };
  const visibleBottomClearance=(doc,view)=>{
    if(!doc||!view)return 0;const vh=view.innerHeight||document.documentElement.clientHeight||0;let clearance=0;const seen=new Set();
    playerSelectors.forEach(selector=>doc.querySelectorAll(selector).forEach(el=>{if(seen.has(el))return;seen.add(el);const cs=view.getComputedStyle(el),r=el.getBoundingClientRect();if(cs.display==='none'||cs.visibility==='hidden'||Number(cs.opacity)===0)return;if(r.width<40||r.height<24||r.bottom<vh-36||r.top>=vh)return;clearance=Math.max(clearance,Math.max(0,vh-r.top)+10)}));
    return clearance;
  };
  const updatePillClearance=()=>{
    clearanceRaf=0;let clearance=0;
    try{clearance=Math.max(visibleBottomClearance(document,window),visibleBottomClearance(viewFrame?.contentDocument,viewFrame?.contentWindow))}catch{}
    document.documentElement.style.setProperty('--cmd-player-clearance',`${clearance}px`);
    try{viewFrame?.contentDocument?.documentElement?.style.setProperty('--cmd-player-clearance',`${clearance}px`)}catch{}
    const pill=overlay?.querySelector('.cmd-site-session-pill');
    const cap=Math.max(0,(window.innerHeight||0)-100);pill?.style.setProperty('--cmd-player-clearance',`${Math.min(clearance,cap)}px`);updatePillState();
  };
  function scheduleClearance(){if(clearanceRaf)return;clearanceRaf=requestAnimationFrame(updatePillClearance)}
  const watchFrameLayout=()=>{
    clearanceObserver?.disconnect();clearanceObserver=null;
    try{
      const doc=viewFrame?.contentDocument,body=doc?.body;if(!body)return;
      if(doc.head&&doc.createElement&&!doc.getElementById('cmd-frame-player-clearance')){
        const style=doc.createElement('style');style.id='cmd-frame-player-clearance';
        style.textContent='html{scroll-padding-bottom:var(--cmd-player-clearance,0px)}body{padding-bottom:var(--cmd-player-clearance,0px)!important}';doc.head.appendChild(style);
      }
      clearanceObserver=new MutationObserver(scheduleClearance);clearanceObserver.observe(body,{subtree:true,attributes:true,attributeFilter:['class','hidden','style']});
    }catch{}
    scheduleClearance();
  };
  const bindFrame=frame=>{
    try{
      const doc=frame.contentDocument;if(!doc)return;
      watchVideo(doc);
      if(viewFrame===frame&&doc.location?.origin===location.origin&&doc.location.href!==location.href){
        // Keep the address and title action in step after redirects inside the frame.
        history.replaceState({...history.state,cmdView:doc.location.href},'',doc.location.href);
      }
      doc.addEventListener('play',event=>{if(isAudibleMedia(event.target)&&!event.target.paused)claimOwner(frame.contentWindow)},true);
      doc.addEventListener('click',event=>{const a=event.target.closest('a[href]');if(!a||a.target||a.hasAttribute('download'))return;const url=sameOriginUrl(a.href);if(!url)return;const frameUrl=new URL(frame.contentWindow.location.href);if(url.pathname===frameUrl.pathname&&url.search===frameUrl.search&&url.hash)return;event.preventDefault();navigateInside(frame,url)},true);
    }catch{}
  };
  const makeFrame=url=>{
    ensureOverlay();const frame=document.createElement('iframe');frame.className='cmd-site-frame';frame.allowFullscreen=true;frame.title='Call Me Daddy site';frame.style.zIndex=String(1+frames.size);overlay.insertBefore(frame,overlay.querySelector('.cmd-site-session-pill'));frames.add(frame);viewFrame=frame;
    frame.addEventListener('load',()=>{bindFrame(frame);watchFrameLayout();updatePillState();try{if(frame===viewFrame)document.title=frame.contentDocument.title}catch{}window.CMDUniversalPlayer?.refresh?.()});
    frame.src=url.href;cleanupFrames();return frame;
  };
  const ensureOverlay=()=>{
    if(overlay)return;const style=document.createElement('style');
    style.textContent=`
      .cmd-site-view{position:fixed;inset:0;z-index:2147482000;background:#070707;display:none}
      .cmd-site-view.is-open{display:block}
      .cmd-site-frame{position:absolute;inset:0;width:100%;height:100%;border:0;background:#080808}
      .cmd-site-session-pill{position:absolute;z-index:2147483000;right:max(12px,env(safe-area-inset-right));bottom:calc(max(12px,env(safe-area-inset-bottom)) + var(--cmd-player-clearance,0px));display:flex;align-items:center;gap:8px;min-height:40px;padding:0 12px;border:1px solid rgba(255,255,255,.18);border-radius:999px;background:rgba(8,8,8,.86);backdrop-filter:blur(14px);box-shadow:0 10px 35px rgba(0,0,0,.38);color:#f4f0e8;font:800 12px/1 system-ui,sans-serif;letter-spacing:.04em;transition:bottom .18s ease}
      .cmd-site-session-pill[hidden]{display:none!important}
      .cmd-site-session-pill button{width:28px;height:28px;border:0;border-radius:50%;background:rgba(255,255,255,.1);color:#fff;font:700 16px/1 system-ui;cursor:pointer}
      .cmd-now-song-link{display:inline-flex;align-items:center;justify-content:center;margin-top:10px;min-height:34px;padding:0 12px;border:1px solid rgba(255,255,255,.16);border-radius:999px;background:rgba(255,255,255,.045);color:#f4f0e8;text-decoration:none;font:850 11px/1 system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase}
      .cmd-now-song-link[hidden]{display:none!important}`;
    document.head.appendChild(style);overlay=document.createElement('div');overlay.className='cmd-site-view';overlay.innerHTML='<div class="cmd-site-session-pill" hidden><span>♪ music continues</span><button type="button" aria-label="Pause music and close player">×</button></div>';document.body.appendChild(overlay);overlay.querySelector('button').addEventListener('click',()=>{
      if(window.CMDUniversalPlayer?.dismiss)window.CMDUniversalPlayer.dismiss();
      else{pauseWindow(ownerWindow);endSession()}
    });
  };
  function endSession(){
    session=false;
    removeResumePrompt();
    const saved=readPlaybackSnapshot();
    if(saved)try{sessionStorage.setItem(PLAYBACK_KEY,JSON.stringify({...saved,wantsPlayback:false}))}catch{}
    updatePillState();scheduleClearance();
  }
  const openView=(url,{push=true}={})=>{
    ensureOverlay();overlay.classList.add('is-open');document.documentElement.style.overflow='hidden';if(push&&!internalNav)history.pushState({cmdView:url.href},'',url.href);internalNav=false;
    if(viewFrame&&viewFrame.contentWindow!==ownerWindow)viewFrame.src=url.href;else makeFrame(url);updatePillState();scheduleClearance();
  };
  function openBackTarget(url){ensureOverlay();overlay.classList.add('is-open');document.documentElement.style.overflow='hidden';try{history.pushState({cmdView:url.href,cmdBackView:true},'',url.href)}catch{}makeFrame(url);updatePillState();scheduleClearance()}
  function returnToOwner(){
    if(ownerWindow===window){closeView();return}const ownerFrame=frameForWindow(ownerWindow);if(!ownerFrame)return;[...frames].forEach(frame=>{if(frame!==ownerFrame){frame.remove();frames.delete(frame)}});viewFrame=ownerFrame;ownerFrame.style.zIndex='1';
    try{history.pushState({cmdView:ownerWindow.location.href},'',ownerWindow.location.href)}catch{}
    syncVideoMode();updatePillState();watchFrameLayout();
  }
  function closeView({historyBack=false}={}){
    if(!overlay)return;if(ownerWindow!==window){returnToOwner();return}overlay.classList.remove('is-open');document.documentElement.style.overflow='';clearanceObserver?.disconnect();clearanceObserver=null;[...frames].forEach(f=>f.remove());frames.clear();viewFrame=null;syncVideoMode();scheduleClearance();
    if(!historyBack){internalNav=true;history.pushState({cmdHome:true},'',originUrl);internalNav=false}
  }
  function navigateInside(fromFrame,url){history.pushState({cmdView:url.href},'',url.href);if(fromFrame.contentWindow===ownerWindow)makeFrame(url);else{viewFrame=fromFrame;fromFrame.src=url.href}updatePillState()}
  document.addEventListener('play',event=>{if(isAudibleMedia(event.target)&&!event.target.paused)claimOwner(window)},true);
  document.addEventListener('click',event=>{
    if(!ownerIsActive())return;const a=event.target.closest('a[href]');if(!a||a.target||a.hasAttribute('download'))return;const url=sameOriginUrl(a.href);if(!url)return;const here=new URL(location.href);if(url.pathname===here.pathname&&url.search===here.search&&url.hash)return;event.preventDefault();openView(url);
  },true);
  addEventListener('message',event=>{
    if(event.origin!==location.origin)return;const frame=[...frames].find(f=>f.contentWindow===event.source);if(!frame)return;
    if(event.data?.type===CLAIM&&playingMediaIn(frame.contentWindow))claimOwner(frame.contentWindow);else if(event.data?.type===REFRESH)scheduleClearance();
  });
  addEventListener('resize',scheduleClearance,{passive:true});addEventListener('orientationchange',scheduleClearance,{passive:true});
  addEventListener('popstate',event=>{
    const overlayOpen=Boolean(overlay?.classList.contains('is-open'));
    if(!overlayOpen){if(session&&ownerWindow===window&&event.state?.cmdOwnerBase){const url=sameOriginUrl(event.state.cmdBackTarget||initialReferrer);if(url){openBackTarget(url);return}}return}
    const target=event.state?.cmdView;if(target){const url=sameOriginUrl(target);if(url)openView(url,{push:false})}else if(ownerWindow===window)closeView({historyBack:true});else returnToOwner();
  });
  window.CMDPersistentSite={
    ownsPlayback:(source=window)=>ownerWindow===source,
    version:VERSION,open:url=>{const u=sameOriginUrl(url);if(u)openView(u)},
    setSession:value=>{session=Boolean(value);if(value)claimOwner(window);updatePillState()},
    claimPlayback:source=>{if(source&&source!==window&&!frameForWindow(source))return;const owner=source||window;if(ownerWindow!==owner||!session)claimOwner(owner)},
    refreshClearance:scheduleClearance,endSession,viewingDocument,
    followTrack:track=>window.CMDUniversalPlayer?.followTrack?.(track),cancelFollow:()=>window.CMDUniversalPlayer?.cancelFollow?.(),
    makeSongLink(container,track,{show=false}={}){if(!container)return null;let link=container.querySelector('.cmd-now-song-link');if(!link){link=document.createElement('a');link.className='cmd-now-song-link';link.textContent='Open this song →';container.appendChild(link)}const href=track?.experience||'';link.hidden=!(show&&href);if(href)link.href=href;return link}
  };
  offerPlaybackResume();
})();

