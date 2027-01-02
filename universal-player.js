(()=>{
  if(window.CMDUniversalPlayer)return;

  const VERSION='1.5.0';
  const CONTACT_URL='https://facebook.com/callmedaddy';
  const FALLBACK_COVER=window.CMD_ARTWORK?.fallbackCover||'/media/site/image-coming-soon.jpg';
  const adapters=new Map();
  const mediaOwners=new WeakMap();
  const coreHandles=new WeakMap();
  const routeCache=new Map();
  let active=null,root=null,nodes=null,stopCoreObserver=null;
  let followKey='',followGeneration=0,followPending=null,lastMediaKey='',lastBreak=null;
  const features=new Map();
  function loadFeature(name,src){
    if(window[name])return Promise.resolve(window[name]);
    if(features.has(name))return features.get(name);
    const ready=new Promise(resolve=>{
      const script=document.createElement('script');script.src=src;
      script.addEventListener('load',()=>resolve(window[name]||null),{once:true});
      script.addEventListener('error',()=>{features.delete(name);resolve(null)},{once:true});
      document.head.appendChild(script);
    });
    features.set(name,ready);return ready;
  }

  const absolute=value=>{if(!value)return'';try{return new URL(value,location.href).href}catch{return String(value)}};
  const samePage=value=>{try{const u=new URL(value,location.href);return u.pathname===location.pathname&&u.search===location.search}catch{return false}};
  const mediaSource=media=>absolute(media?.getAttribute?.('src')||media?.src||media?.currentSrc||'');
  const formatTime=value=>{const s=Number(value);if(!Number.isFinite(s)||s<0)return'0:00';const h=Math.floor(s/3600),m=Math.floor(s%3600/60),r=String(Math.floor(s%60)).padStart(2,'0');return h?`${h}:${String(m).padStart(2,'0')}:${r}`:`${m}:${r}`};
  const mediaList=value=>{const list=typeof value==='function'?value():value;return(Array.isArray(list)?list:[list]).filter(Boolean)};
  const catalogTrackFor=media=>{
    const source=mediaSource(media);
    if(!source)return null;
    for(const song of [window.CMD_SONGS,window.CMD_ARCHIVE_CATALOG].filter(Array.isArray).flat()){
      const variant=[...(Array.isArray(song?.variants)?song.variants:[]),song].find(item=>absolute(item?.audio||item?.src||item?.expectedPath)===source);
      if(variant)return {...song,...variant,id:variant!==song?`${song.id}:${variant.id||'main'}`:song.id,songId:song.id,variantId:variant!==song?variant.id||'main':'main',variantLabel:variant.label||song.kind||'',variantCount:Math.max(1,(song.variants||[]).filter(item=>item?.audio||item?.src||item?.expectedPath).length),title:song.title,artist:song.artist,project:song.project,cover:variant.cover||song.cover||'',audio:variant.audio||variant.src||variant.expectedPath||song.audio||'',experience:song.experience||''};
    }
    return null;
  };
  const normalizeTrack=(track,media)=>{
    const source=mediaSource(media);
    const catalog=source?catalogTrackFor(media):null;
    const reportedId=track?.songId||String(track?.id||'').split(':')[0];
    // A legacy adapter may still supply its first track after changing audio.src.
    // Never pair that old identity/artwork/story with a different recording.
    const stale=Boolean(source&&track?.audio&&absolute(track.audio)!==source)
      ||Boolean(catalog&&reportedId&&reportedId!==catalog.songId);
    const resolved=stale?(catalog||{audio:source,title:'Uncatalogued recording'}):(track||catalog||{});
    return {...resolved,title:resolved.title||media?.dataset?.title||'Call Me Daddy',artist:resolved.artist||'MusicSubject × Call Me Daddy',cover:resolved.cover||catalog?.cover||FALLBACK_COVER,audio:resolved.audio||source};
  };
  // A retained owner frame may still run an older adapter. Reconcile its report
  // here as well, at the document that actually renders the shared dock.
  const activeTrack=()=>active?normalizeTrack(active.track(),active.media()):null;
  const trackKey=track=>absolute(track?.audio)||`${track?.songId||track?.id||''}:${track?.variantId||'main'}`;
  const fallbackRoute=track=>{
    const url=new URL('/now-playing/',location.origin);
    url.searchParams.set('song',track?.songId||String(track?.id||'').split(':')[0]);
    url.searchParams.set('version',track?.variantId||'main');
    return `${url.pathname}${url.search}`;
  };
  const routePath=value=>new URL(value,location.origin).pathname.replace(/index\.html$/,'').replace(/\/$/,'')||'/';
  async function resolveRoute(track){
    const fallback=fallbackRoute(track);
    if(!track?.experience)return fallback;
    let target;try{target=new URL(track.experience,location.origin)}catch{return fallback}
    if(target.origin!==location.origin)return fallback;
    if(track.variantCount>1&&track.variantId)target.searchParams.set('version',track.variantId);
    if(samePage(target.href))return `${target.pathname}${target.search}${target.hash}`;
    const key=target.pathname;
    if(!routeCache.has(key)){
      const check=(async()=>{
        if(typeof fetch!=='function')return false;
        const abort=typeof AbortController==='function'?new AbortController():null;
        const timeout=setTimeout(()=>abort?.abort(),4000);
        try{
          const response=await fetch(target.href,{credentials:'same-origin',signal:abort?.signal});
          if(!response.ok||!(response.headers.get('content-type')||'').includes('text/html'))return false;
          if(response.url&&(new URL(response.url).origin!==location.origin||routePath(response.url)!==routePath(target.href)))return false;
          const html=await response.text();
          // Reject soft-404/homepage fallbacks returned with HTTP 200.
          if(typeof DOMParser==='function'){
            const doc=new DOMParser().parseFromString(html,'text/html');
            const canonical=doc.querySelector('link[rel="canonical"]')?.getAttribute('href')||doc.querySelector('meta[property="og:url"]')?.getAttribute('content');
            if(canonical&&routePath(canonical)!==routePath(target.href))return false;
            if(/^\s*(404|not found|page not found)\b/i.test(doc.title||''))return false;
          }
          return true;
        }catch{return false}finally{clearTimeout(timeout)}
      })();
      routeCache.set(key,check);
    }
    const available=await routeCache.get(key);
    // Do not permanently cache an outage: a story can become live later.
    if(!available)routeCache.delete(key);
    return available?`${target.pathname}${target.search}${target.hash}`:fallback;
  }
  function cancelFollow(){followGeneration+=1;followKey='';followPending=null}
  const stationView=()=>{try{return /^\/winhamp\/?$/.test((window.top&&window.top.location.origin===location.origin?window.top.location:location).pathname)}catch{return false}};
  async function followTrack(track){
    if(stationView()||document.visibilityState==='hidden'||!track||!(track.songId||track.id)||!active?.playing()||active.followPages===false)return false;
    const key=trackKey(track);
    const front=window.CMDPersistentSite?.viewingDocument?.();
    // Keep albums and live version selectors on the current page. Following a
    // second copy in a frame would cover the controls and reset scroll.
    if((track.albumMode==='random'||front?.body?.dataset?.liveVersions==='true')&&track.songId&&track.variantId&&front?.body?.dataset?.songId===track.songId){
      const url=new URL(location.href);
      if(url.searchParams.get('version')!==track.variantId){
        url.searchParams.set('version',track.variantId);
        const state=history.state;
        history.replaceState(state?.cmdView?{...state,cmdView:url.href}:state,'',url);
      }
      followKey=key;
      return false;
    }
    if(track.songId&&front?.body?.dataset?.songId===track.songId&&front.querySelector('#cinema:not([hidden])')){
      followKey=key;
      return false;
    }
    if(!key||key===followKey||followPending?.key===key)return false;
    const generation=++followGeneration;
    followPending={key,generation};
    try{
      const route=await resolveRoute(track);
      if(stationView()||document.visibilityState==='hidden'||generation!==followGeneration||!active?.playing()||trackKey(activeTrack())!==key)return false;
      if(!samePage(route)){
        if(!window.CMDPersistentSite?.open)return false;
        window.CMDPersistentSite.open(route);
      }
      followKey=key;return true;
    }finally{if(followPending?.generation===generation)followPending=null}
  }
  async function openCurrentTrack(){
    const track=activeTrack();if(!track)return;
    const key=trackKey(track),route=await resolveRoute(track);
    if(!active||trackKey(activeTrack())!==key||samePage(route))return;
    if(window.CMDPersistentSite?.open)window.CMDPersistentSite.open(route);
    else location.assign(route);
  }
  function recordingIdentity(){
    const track=activeTrack(),catalog=active&&catalogTrackFor(active.media());
    return {songId:catalog?.songId||track?.songId||String(track?.id||'').split(':')[0],variantId:catalog?.variantId||track?.variantId||'main'};
  }

  let dismissed=false,lyricDisplay=null;
  function closePanels(){
    if(nodes?.options)nodes.options.open=false;
    lyricDisplay?.close();
  }
  function dismiss(){
    dismissed=true;
    window.CMDSongVideo?.close();
    cancelFollow();
    closePanels();
    active?.pause();
    if(root)root.hidden=true;
    document.body.classList.remove('cmd-universal-open');
    window.CMDPersistentSite?.endSession?.();
    window.CMDPersistentSite?.refreshClearance?.();
  }
  function injectStyles(){
    if(document.getElementById('cmd-universal-player-style'))return;
    const style=document.createElement('style');style.id='cmd-universal-player-style';
    style.textContent=`
      .cmd-universal-replaced,.cmd-universal-player[hidden],.cmd-universal-player [hidden],
      html.cmd-video-view .cmd-universal-player,html.cmd-video-view .cmd-site-session-pill,html.cmd-video-view .cmd-resume-music{display:none!important}
      body.cmd-universal-open{padding-bottom:var(--cmd-player-clearance,108px)!important}
      .cmd-universal-player{--accent:#d5efaf;--surface:#141619;--muted:#bebfc4;position:fixed;inset:auto 0 0;z-index:2147483500;isolation:isolate;margin:0;padding:0 0 env(safe-area-inset-bottom);width:100%;max-width:none;border:0;border-top:1px solid #ffffff24;background:var(--surface);color:#fff;box-shadow:0 -5px 24px #0003;font:500 14px/1.3 system-ui,sans-serif;text-align:left;letter-spacing:normal;text-transform:none}
      .cmd-universal-player *{box-sizing:border-box;letter-spacing:normal}
      .cmd-universal-shell{position:relative;display:grid;align-items:center;grid-template-columns:44px minmax(160px,1.25fr) auto minmax(100px,1fr) auto repeat(5,44px);grid-template-areas:"art copy transport seek time like share words more close";gap:6px;max-width:1680px;margin:auto;padding:7px max(14px,env(safe-area-inset-right)) 7px max(14px,env(safe-area-inset-left))}
      .cmd-universal-player button,.cmd-universal-player summary{appearance:none;display:inline-grid;place-items:center;align-content:center;min-height:0;margin:0;padding:0;line-height:1;cursor:pointer;border:0;border-radius:50%;color:inherit;background:none;box-shadow:none;font:inherit;text-transform:none}
      .cmd-universal-player :is(button,summary,a):hover{background-color:#ffffff16;color:#fff}
      .cmd-universal-player :focus-visible{outline:2px solid var(--accent);outline-offset:1px}
      .cmd-universal-player button:disabled{cursor:default;opacity:.4}
      .cmd-universal-player .cmd-universal-art{grid-area:art;position:relative;width:44px;height:44px;overflow:hidden;border-radius:6px;background:#292b2f}
      .cmd-universal-art img{width:100%;height:100%;object-fit:cover;display:block;position:absolute;inset:0}
      .cmd-universal-art span{position:absolute;inset:0;place-items:center;display:grid;background:#0008;opacity:0}
      .cmd-universal-art:is(:hover,:focus-visible) span{opacity:1}
      .cmd-universal-copy,.cmd-universal-art{touch-action:pan-y;user-select:none}
      .cmd-universal-copy{grid-area:copy;min-width:0;padding-inline:5px}
      .cmd-universal-player .cmd-universal-title,.cmd-universal-player .cmd-universal-detail{display:block;max-width:100%;width:100%;background:none;border-radius:0;text-overflow:ellipsis;overflow:hidden;white-space:nowrap;text-align:left;line-height:1.35}
      .cmd-universal-player .cmd-universal-title{font-weight:750;font-size:15px}
      .cmd-universal-player .cmd-universal-title:hover{text-decoration:underline}
      .cmd-universal-player .cmd-universal-detail{font-size:13px;color:var(--muted);margin-top:2px}
      .cmd-universal-controls{display:contents}
      .cmd-transport{grid-area:transport;display:flex;align-items:center;gap:3px}
      .cmd-universal-controls button,.cmd-universal-player .cmd-close,.cmd-universal-player .cmd-show-lyrics,.cmd-universal-player summary{width:44px;height:44px;font-size:20px;line-height:1}
      .cmd-universal-controls .cmd-universal-toggle{background:#f7f8f6;color:#111;font-size:16px;font-weight:900}
      .cmd-universal-controls .cmd-universal-toggle,.cmd-universal-controls .cmd-universal-share:not(.is-copy-link){font-size:0}
      .cmd-universal-toggle::before{content:"";width:15px;height:17px;background:currentColor;clip-path:polygon(12% 0,100% 50%,12% 100%)}
      .cmd-universal-toggle[aria-label="Pause"]::before{clip-path:none;background:linear-gradient(90deg,currentColor 34%,transparent 34% 66%,currentColor 66%)}
      .cmd-universal-controls .cmd-universal-share:not(.is-copy-link)::before{content:"";width:16px;height:16px;background:currentColor;clip-path:polygon(20% 0,100% 0,100% 80%,87% 80%,87% 22%,9% 100%,0 91%,78% 13%,20% 13%)}
      .cmd-listening-options:not([open]) .cmd-menu{display:none}
      .cmd-universal-controls .cmd-universal-toggle:hover{background:var(--accent);color:#111}
      .cmd-universal-controls .cmd-universal-like{grid-area:like;font-size:24px}
      .cmd-universal-controls .cmd-universal-like[aria-pressed=true],.cmd-universal-player .cmd-show-lyrics[aria-expanded=true],.cmd-listening-options[open] summary{color:var(--accent)}
      .cmd-universal-controls .cmd-universal-share{grid-area:share}
      .cmd-universal-controls .cmd-universal-share.is-copy-link{font-size:11px;line-height:1.1}
      .cmd-universal-player .cmd-show-lyrics{grid-area:words;width:100%;font-size:12px;font-weight:700}
      .cmd-universal-player .cmd-close{grid-area:close;font-size:24px;color:var(--muted)}
      .cmd-universal-progress{grid-area:seek;position:relative;height:32px;margin:0 8px;touch-action:none;user-select:none;cursor:pointer}
      .cmd-universal-progress::before,.cmd-universal-progress span,.cmd-universal-thumb{position:absolute;left:0;top:50%;transform:translateY(-50%);height:5px;border-radius:10px;background:var(--accent);pointer-events:none}
      .cmd-universal-progress::before{content:"";width:100%;background:#ffffff40}
      .cmd-universal-progress span{width:0}
      .cmd-universal-thumb{transform:translate(-50%,-50%);width:11px;height:11px;background:#fff}
      .cmd-universal-progress:is(:hover,:focus-visible,.is-scrubbing) .cmd-universal-thumb{width:15px;height:15px}
      .cmd-universal-times{grid-area:time;display:flex;gap:4px;font-variant-numeric:tabular-nums;font-size:12px;white-space:nowrap;color:var(--muted)}
      .cmd-universal-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
      .cmd-listening-options{grid-area:more;position:static;display:block;margin:0;padding:0;border:0;background:none;box-shadow:none}
      .cmd-universal-player .cmd-listening-options summary{list-style:none;font-size:0}
      .cmd-universal-player .cmd-listening-options summary::before{content:"•••";font:700 16px/1 system-ui;letter-spacing:1px}
      .cmd-listening-options summary::-webkit-details-marker,.cmd-listening-options summary::after{display:none}
      .cmd-menu,.cmd-lyric-panel{position:absolute;bottom:100%;right:8px;width:min(390px,calc(100% - 16px));max-height:calc(100dvh - 130px - env(safe-area-inset-bottom));padding:16px;background:#17191c;border:1px solid #ffffff29;border-radius:16px 16px 0 0;box-shadow:0 -12px 48px #0006;overflow:auto;overscroll-behavior:contain;text-align:left}
      .cmd-listening-options .cmd-menu{font-size:14px;line-height:1.35}
      .cmd-menu p{margin:8px 0;color:var(--muted);font:inherit}
      .cmd-menu .cmd-listening-next{font-weight:750;color:#f5f5f5}
      .cmd-universal-player .cmd-menu :is(a,button),.cmd-universal-player .cmd-sheet-head button{display:inline-flex;align-items:center;gap:6px;min-height:42px;padding:8px 11px;margin:3px 0;border-radius:9px;background:#ffffff0d;font-size:14px;color:#fafafa;text-decoration:none}
      .cmd-menu .cmd-universal-context,.cmd-lyric-mode{color:var(--accent);font-size:13px;font-weight:650}
      .cmd-menu .cmd-moment-copy{width:100%;margin:4px 0;padding:9px;background:#111;color:white;border:1px solid #aaa}
      .cmd-lyric-panel{width:min(850px,calc(100% - 16px));left:0;right:0;margin:auto;overflow:hidden;display:flex;flex-direction:column;padding:0}
      .cmd-sheet-head .cmd-lyric-mode,.cmd-sheet-head .cmd-copy-status{flex:1 1 128px;color:var(--accent);font-size:13px;font-weight:650}
      .cmd-sheet-head .cmd-copy-status:empty,.cmd-sheet-head .cmd-copy-status:not(:empty)+.cmd-lyric-mode{display:none}
      .cmd-lyric-copy-field{width:95%;font-size:16px;user-select:text;-webkit-user-select:text;margin:6px auto;min-height:70px;color:white;background:#191919}
      .cmd-universal-player .cmd-sheet-head .cmd-sheet-close{min-width:42px;justify-content:center;font-size:20px}
      .cmd-universal-player .cmd-sheet-head button[aria-pressed=true]{background:var(--accent);color:#111}
      .cmd-sheet-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 8px;padding:4px 16px;border-bottom:1px solid #ffffff21}
      .cmd-lyric-lines{position:relative;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;height:min(56dvh,540px);padding:10px 12px 16px}
      .cmd-universal-player .cmd-lyric-lines button{display:block;width:100%;padding:9px;border-radius:8px;text-align:center;font-size:clamp(18px,2.3vw,32px);font-weight:700;line-height:1.35;color:#a8a8a8;white-space:normal;text-wrap:balance}
      .cmd-universal-player .cmd-lyric-lines button[aria-current=true]{color:var(--accent);background:#c7eea40c}
      @media(min-width:1400px){.cmd-universal-shell{gap:10px}.cmd-universal-player .cmd-universal-detail,.cmd-universal-times{font-size:15px}.cmd-universal-player .cmd-universal-title{font-size:17px}}
      @media(max-width:1000px){.cmd-universal-shell{gap:2px;padding-inline:6px;grid-template-columns:44px minmax(140px,1.35fr) auto minmax(72px,1fr) auto repeat(5,44px)}}
      @media(max-width:760px){
        .cmd-sheet-head{padding:4px 8px;gap:0 4px}.cmd-universal-player .cmd-sheet-head button{font-size:12px;padding:6px 8px}
        .cmd-universal-shell{grid-template-columns:40px 1fr 1fr repeat(5,38px);grid-template-areas:"art copy copy like share words more close" "transport transport seek seek seek seek time time";gap:1px 0;padding:5px 5px 4px}
        .cmd-universal-player .cmd-universal-art{width:39px;height:39px}
        .cmd-universal-player .cmd-universal-title{font-size:14px}
        .cmd-universal-player .cmd-universal-detail{font-size:12px}
        .cmd-universal-controls button,.cmd-universal-player .cmd-close,.cmd-universal-player summary{width:38px;height:42px}
        .cmd-transport{gap:2px}
        .cmd-universal-times{justify-content:center;font-size:11px;gap:2px}
        .cmd-universal-player .cmd-show-lyrics{font-size:11px}
        .cmd-universal-progress{margin:0 12px}
      }
      @media(max-width:405px){.cmd-universal-shell{grid-template-columns:40px 92px minmax(0,1fr) repeat(5,35px)}.cmd-universal-controls button,.cmd-universal-player .cmd-close,.cmd-universal-player summary{width:35px}}
      .cmd-universal-player .cmd-transport button{width:44px;height:44px}
      @media(max-width:440px){.cmd-transport{gap:0}}
      @media(max-width:510px){.cmd-sheet-head .cmd-lyric-mode,.cmd-sheet-head .cmd-copy-status{flex-basis:100%;padding:4px 0 2px}.cmd-universal-player .cmd-sheet-head .cmd-sheet-close{margin-left:auto}}
      @media(max-height:470px){.cmd-lyric-lines{height:40dvh}.cmd-universal-player .cmd-lyric-lines button{font-size:17px;padding:6px}}
    `;
    document.head.appendChild(style);
  }
  function mount(){
    if(root)return root;if(!document.body)return null;injectStyles();
    root=document.createElement('section');root.className='cmd-universal-player';root.hidden=true;root.setAttribute('aria-label','Site-wide music player');
    root.innerHTML=`<div class="cmd-universal-shell">
      <button class="cmd-universal-art" type="button" aria-label="Play or pause"><img alt=""><span aria-hidden="true">▶</span></button>
      <div class="cmd-universal-copy"><button class="cmd-universal-title" type="button">Choose a song</button><span class="cmd-universal-detail">Ready</span></div>
      <div class="cmd-universal-controls" role="group" aria-label="Playback controls"><div class="cmd-transport"><button class="cmd-universal-prev" type="button" aria-label="Previous song"><svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M3 3h2v14H3zm14 0L6 10l11 7z"/></svg></button><button class="cmd-universal-toggle" type="button" aria-label="Play">▶</button><button class="cmd-universal-next" type="button" aria-label="Next song"><svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M15 3h2v14h-2zM3 3l11 7-11 7z"/></svg></button></div><button class="cmd-universal-like" type="button" aria-label="Like current song" aria-pressed="false" disabled>♡</button><button class="cmd-universal-share" type="button" aria-label="Share current song">↗</button></div>
      <div class="cmd-universal-progress" role="slider" tabindex="0" aria-label="Seek through song" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span><i class="cmd-universal-thumb" aria-hidden="true"></i></div>
      <div class="cmd-universal-times"><span class="cmd-universal-current">0:00</span><span>/</span><span class="cmd-universal-duration">0:00</span></div>
      <button class="cmd-show-lyrics" type="button" aria-expanded="false" aria-controls="cmd-lyrics" disabled>Lyrics</button>
      <div class="cmd-lyric-panel" id="cmd-lyrics" hidden data-no-swipe>
        <div class="cmd-sheet-head"><span class="cmd-copy-status" role="status"></span><span class="cmd-lyric-mode"></span><button type="button" class="cmd-copy-lyrics">Copy lyrics</button><button type="button" class="cmd-match-line" hidden>Match lines</button><button type="button" class="cmd-reset-lines" hidden>Reset</button><button type="button" class="cmd-sheet-close" aria-label="Hide lyrics">×</button></div>
        <textarea readonly hidden aria-label="Lyrics to copy" class="cmd-lyric-copy-field"></textarea>
        <div class="cmd-lyric-lines" tabindex="0" role="region" aria-label="Song lyrics"></div>
      </div>
      <details class="cmd-listening-options"><summary title="Up next &amp; listening options">Up next &amp; listening options</summary><div class="cmd-menu"><small class="cmd-universal-context">Play the site</small><p class="cmd-listening-next"></p><a class="cmd-universal-story" href="/music/">Browse music →</a> <a href="https://xmas.jokes.win/heist" target="_blank" rel="noopener">Christmas puzzle</a> <a class="cmd-my-music" href="/my-music/">My Music</a> <button class="cmd-share-moment" type="button" disabled>Share this moment · 0:00</button><p class="cmd-moment-status" role="status"></p><input class="cmd-moment-copy" aria-label="Song moment link — select and copy" type="url" readonly hidden><p>Swipe the artwork or title left for next, right for previous. Tap the title to return to the playing song.</p><button class="cmd-song-break" type="button">Take a break from this song</button><p>Skips this song and its versions for 30 days on this browser. You can still choose it directly.</p><p class="cmd-break-message" role="status"></p><button class="cmd-undo-break" type="button" hidden>Undo song break</button></div></details>
      <button class="cmd-close" type="button" aria-label="Pause music and close player" title="Pause and close">×</button><span class="cmd-universal-live" aria-live="polite"></span></div>`;
    document.body.appendChild(root);
    const q=s=>root.querySelector(s);
    nodes={art:q('.cmd-universal-art'),image:q('img'),icon:q('.cmd-universal-art span'),context:q('.cmd-universal-context'),title:q('.cmd-universal-title'),detail:q('.cmd-universal-detail'),story:q('.cmd-universal-story'),previous:q('.cmd-universal-prev'),toggle:q('.cmd-universal-toggle'),next:q('.cmd-universal-next'),share:q('.cmd-universal-share'),progress:q('.cmd-universal-progress'),bar:q('.cmd-universal-progress span'),thumb:q('.cmd-universal-thumb'),current:q('.cmd-universal-current'),duration:q('.cmd-universal-duration'),live:q('.cmd-universal-live'),options:q('.cmd-listening-options'),upcoming:q('.cmd-listening-next'),songBreak:q('.cmd-song-break'),breakMessage:q('.cmd-break-message'),undoBreak:q('.cmd-undo-break')};
    nodes.options.addEventListener('toggle',()=>{
      if(nodes.options.open)lyricDisplay?.close();
      window.CMDPersistentSite?.refreshClearance?.();
    });
    // The dock survives story navigation and could cover the new page's controls.
    nodes.story.addEventListener('click',closePanels);
    q('.cmd-close')?.addEventListener('click',dismiss);
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&(nodes.options.open||lyricDisplay?.isOpen())){
        const key=nodes.options.open?q('summary'):q('.cmd-show-lyrics');
        closePanels();key?.focus();
      }
    });
    document.addEventListener('pointerdown',event=>{
      if(nodes.options.open&&!nodes.options.contains(event.target))nodes.options.open=false;
    },true);
    if(q('.cmd-show-lyrics')&&!parentPlayer()){
      loadFeature('CMDPlayerLyrics','/player-lyrics.js?v=20261231-lyra4').then(feature=>{
        if(!feature)return;
        lyricDisplay=feature.mount(root,seconds=>{
          if(!active)return;
          active.seek(seconds);
          if(!active.playing())active.play();
          render();
        });
        render();
      });
    }
    nodes.shareMoment=q('.cmd-share-moment');nodes.momentStatus=q('.cmd-moment-status');nodes.momentCopy=q('.cmd-moment-copy');
    const copySong=document.createElement('button');copySong.className='cmd-copy-song-link';copySong.type='button';copySong.textContent='Copy song link';
    (q('.cmd-menu')||nodes.options).insertBefore(copySong,nodes.options.querySelector('.cmd-share-moment'));
    copySong.addEventListener('click',()=>void shareActive(true));
    nodes.shareMoment?.addEventListener('click',()=>void shareMoment());
    nodes.like=q('.cmd-universal-like');
    nodes.like.addEventListener('click',()=>{
      const identity=recordingIdentity(),taste=window.CMDListenerTaste;
      if(!identity.songId||!taste)return;
      taste.like(identity.songId,identity.variantId);render();
    });
    loadFeature('CMDSwipeNav','/swipe-nav.js?v=20260911-player').then(swipe=>swipe?.attach({
      target:root,ignore:'.cmd-close, .cmd-show-lyrics, .cmd-universal-controls, .cmd-universal-progress, details, a, input, textarea, select, [data-no-swipe]',
      onNext:()=>active?.next?.(),onPrev:()=>{if(active?.previous){active.seek(0);active.previous()}}
    }));
    if(typeof ResizeObserver==='function')new ResizeObserver(()=>window.CMDPersistentSite?.refreshClearance?.()).observe(root);
    nodes.songBreak.addEventListener('click',()=>{
      const track=activeTrack(),engine=active?.ownerWindow?.CMDCatalogCycle||window.CMDCatalogCycle;
      if(!track||!engine?.takeBreak)return;
      const songId=track.songId||String(track.id||'').split(':')[0];
      engine.takeBreak(songId);lastBreak={songId,title:track.title,engine};
      nodes.breakMessage.textContent=`Taking a 30-day break from ${track.title}.`;
      nodes.undoBreak.hidden=false;
      if(active.next)active.next();else active.pause();
      render();
    });
    nodes.undoBreak.addEventListener('click',()=>{if(!lastBreak)return;lastBreak.engine.undoBreak(lastBreak.songId);nodes.breakMessage.textContent=`${lastBreak.title} can play again.`;lastBreak=null;nodes.undoBreak.hidden=true;render()});
    nodes.art.addEventListener('click',()=>active?.toggle?.());nodes.toggle.addEventListener('click',()=>active?.toggle?.());
    nodes.previous.addEventListener('click',()=>active?.previous?.());nodes.next.addEventListener('click',()=>active?.next?.());nodes.share.addEventListener('click',()=>shareActive());
    nodes.title.addEventListener('click',()=>void openCurrentTrack());
    let scrubbing=false;const seekFromPointer=event=>{if(!active)return;const duration=active.duration(),rect=nodes.progress.getBoundingClientRect(),x=event.clientX;if(!Number.isFinite(duration)||duration<=0||rect.width<=0||typeof x!=='number')return;active.seek(Math.max(0,Math.min(duration,(x-rect.left)/rect.width*duration)))};nodes.progress.addEventListener('pointerdown',event=>{if(!active||(event.button!=null&&event.button!==0))return;scrubbing=true;nodes.progress.classList.add('is-scrubbing');try{nodes.progress.setPointerCapture(event.pointerId)}catch{}seekFromPointer(event);event.preventDefault()});nodes.progress.addEventListener('pointermove',event=>{if(!scrubbing)return;seekFromPointer(event);event.preventDefault()});const endScrub=event=>{if(!scrubbing)return;scrubbing=false;nodes.progress.classList.remove('is-scrubbing');try{if(event&&event.pointerId!=null)nodes.progress.releasePointerCapture(event.pointerId)}catch{}};nodes.progress.addEventListener('pointerup',endScrub);nodes.progress.addEventListener('pointercancel',endScrub);nodes.progress.addEventListener('click',event=>{if(scrubbing)return;seekFromPointer(event)});nodes.progress.addEventListener('keydown',event=>{if(!active||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;const duration=active.duration();if(!Number.isFinite(duration)||duration<=0)return;active.seek(event.key==='Home'?0:event.key==='End'?duration:Math.max(0,Math.min(duration,active.time()+(event.key==='ArrowRight'?5:-5))));event.preventDefault()});
    return root;
  }
  function defaultShare(track,copyOnly=false){
    if(window.CMDShare?.shareTrack)return window.CMDShare.shareTrack(track,{copyOnly});
    if(!track)return false;if(window.CMDPlaylistRadio?.share)return window.CMDPlaylistRadio.share(track);
    const url=window.CMDShortLinks?.forTrack(track)||track.shareUrl||track.experience||fallbackRoute(track),detail=track.variantCount>1&&track.variantLabel?` — ${track.variantLabel}`:'';
    const data={title:`${track.title}${detail}`,text:`Listen to ${track.title}${detail}.`,url:absolute(url)};
    try{if(navigator.share)return navigator.share({title:data.title,text:window.CMDShortLinks?.prepareShare(data).text||[data.text,data.url].filter(Boolean).join('\n')});return navigator.clipboard?.writeText(`${data.text}\n${data.url}`)}catch{return false}
  }
  function shareActive(copyOnly=false){
    if(!active)return false;
    const reported=active.track(),track={...activeTrack(),...recordingIdentity()};
    // Sharing belongs to the visible document, not an older, hidden audio owner.
    if(window.CMDShare?.shareTrack)return defaultShare(track,copyOnly);
    if(copyOnly)return loadFeature('CMDShare','/share.js?v=20261229-playme-1').then(share=>share?.shareTrack(track,{copyOnly:true}));
    const songId=value=>value?.songId||String(value?.id||'').split(':')[0];
    if(trackKey(reported)!==trackKey(track)||songId(reported)!==songId(track)||reported?.title!==track.title)return defaultShare(track);
    return active.share?.();
  }
  async function shareMoment(){
    if(!active||!window.CMDSongMoments)return false;
    const track={...activeTrack(),...recordingIdentity()},media=active.media();
    if(nodes.momentCopy)nodes.momentCopy.hidden=true;
    if(nodes.momentStatus)nodes.momentStatus.textContent='';
    const result=await window.CMDSongMoments.share(track,media?.currentTime??active.time());
    if(nodes.momentStatus)nodes.momentStatus.textContent=result.status==='copied'?'Moment link copied.':result.status==='shared'?'Moment ready to share.':result.status==='copy'?'Select and copy this moment link:':'';
    if(result.status==='copy'&&nodes.momentCopy){nodes.momentCopy.value=result.url;nodes.momentCopy.hidden=false;nodes.momentCopy.focus();nodes.momentCopy.select()}
    window.CMDPersistentSite?.refreshClearance?.();return result;
  }
  // Android associates a Media Session with the frame that owns the audio.
  // The top-level dock can control a retained frame, but cannot own its session.
  function mediaContext(adapter){
    try{return adapter.ownerWindow?.navigator?adapter.ownerWindow:null}catch{return null}
  }
  function configureMediaSession(adapter){
    const nav=mediaContext(adapter)?.navigator||navigator;
    if('audioSession'in nav){try{nav.audioSession.type='playback'}catch{}}
    if(!('mediaSession'in nav))return;
    const handlers={play:adapter.play,pause:adapter.pause,stop:adapter.pause,previoustrack:adapter.previous,nexttrack:adapter.next,seekbackward:d=>adapter.seek(Math.max(0,adapter.time()-(d.seekOffset||10))),seekforward:d=>adapter.seek(Math.min(adapter.duration()||Infinity,adapter.time()+(d.seekOffset||10))),seekto:d=>{if(typeof d.seekTime==='number')adapter.seek(d.seekTime)}};
    Object.entries(handlers).forEach(([action,handler])=>{try{nav.mediaSession.setActionHandler(action,typeof handler==='function'?handler:null)}catch{}});
  }
  function parentPlayer(){try{return window.top&&window.top!==window.self&&window.top.location.origin===location.origin?window.top.CMDUniversalPlayer:null}catch{return null}}
  function render(message=''){
    if(!active||!mount())return;
    // One visible dock in the top document controls the actual owner frame.
    const parent=parentPlayer();
    if(parent?.adopt?.(active,window)){root.hidden=true;return}
    if(parent&&!active.playing()){root.hidden=true;return}
    const media=active.media(),track=activeTrack(),playing=active.playing(),duration=active.duration(),time=active.time();
    window.CMDSongVideo?.update(root,media);
    try{window.CMDMyMusic?.rememberPlayback?.({track,media,playing,queue:active.queue?.()||[track],index:active.queueIndex?.()||0})}catch{}
    try{window.CMDQuietTip?.observe?.({track,media,playing})}catch{}
    const ratio=Number.isFinite(duration)&&duration>0?Math.max(0,Math.min(1,time/duration)):0;
    if(nodes.image.src!==absolute(track.cover||FALLBACK_COVER))nodes.image.src=track.cover||FALLBACK_COVER;
    nodes.image.alt=`${track.title} artwork`;nodes.image.onerror=()=>{if(nodes.image.src!==absolute(FALLBACK_COVER))nodes.image.src=FALLBACK_COVER};
    nodes.title.textContent=track.title;nodes.title.setAttribute('aria-label',track.experience&&samePage(track.experience)?`${track.title}, current song page`:`Open ${track.title} song page`);
    nodes.context.textContent=active.context(track);
    const upcoming=active.upcoming?.();
    nodes.upcoming.textContent=upcoming?`Up next: ${upcoming.title}${upcoming.variantCount>1&&upcoming.variantLabel?' — '+upcoming.variantLabel:''}`:'More music follows this song.';
    nodes.songBreak.disabled=!(active.ownerWindow?.CMDCatalogCycle||window.CMDCatalogCycle)?.takeBreak;

    const identity=recordingIdentity(),taste=window.CMDListenerTaste;
    if(nodes.shareMoment){nodes.shareMoment.disabled=!identity.songId||!window.CMDSongMoments;nodes.shareMoment.textContent=`Share this moment · ${formatTime(media?.currentTime??time)}`}
    const liked=Boolean(identity.songId&&taste?.get(identity.songId,identity.variantId)==='like');
    nodes.like.disabled=!identity.songId||!taste;nodes.like.textContent=liked?'♥':'♡';
    nodes.like.setAttribute('aria-pressed',String(liked));nodes.like.setAttribute('aria-label',`${liked?'Unlike':'Like'} ${track.title}`);
    const detail=message||active.status()||(playing?(upcoming?`Next: ${upcoming.title}`:'Playing'):media?.ended?'Loading next…':media?.paused?'Paused':'Ready');
    const words=!root.hidden&&lyricDisplay?.update(track,time,duration,media?.ended);
    const subtitle=words&&!message&&!active.status()?words:detail;
    if(nodes.detail.textContent!==subtitle)nodes.detail.textContent=subtitle;
    const spoken=`${track.title}. ${playing?'Playing':detail}`;if(nodes.live.textContent!==spoken)nodes.live.textContent=spoken;
    nodes.icon.textContent=playing?'❚❚':'▶';nodes.toggle.textContent=playing?'❚❚':'▶';nodes.toggle.setAttribute('aria-label',playing?'Pause':'Play');nodes.art.setAttribute('aria-label',playing?`Pause ${track.title}`:`Play ${track.title}`);
    nodes.previous.disabled=typeof active.previous!=='function';nodes.next.disabled=typeof active.next!=='function';nodes.share.disabled=typeof active.share!=='function';
    const copyInFacebook=Boolean(window.CMDShare?.isFacebookBrowser?.());
    nodes.share.classList[copyInFacebook?'add':'remove']('is-copy-link');nodes.share.textContent=copyInFacebook?'Copy post':'↗';
    nodes.share.setAttribute('aria-label',copyInFacebook?'Copy current song post':'Share current song');
    nodes.bar.style.width=`${ratio*100}%`;nodes.progress.style.setProperty?.('--progress',`${ratio*100}%`);if(nodes.thumb)nodes.thumb.style.left=`${ratio*100}%`;nodes.progress.setAttribute('aria-valuenow',String(Math.round(ratio*100)));nodes.current.textContent=formatTime(time);nodes.duration.textContent=formatTime(duration);
    nodes.progress.setAttribute('aria-valuetext',duration>0?`${formatTime(time)} of ${formatTime(duration)}`:'Duration unavailable');
    nodes.story.classList.remove('is-coming');
    if(track.experience){nodes.story.href=track.experience;nodes.story.target='';nodes.story.rel='';nodes.story.textContent=samePage(track.experience)?'You’re on this song’s page':'Open song story →'}
    else{nodes.story.href=CONTACT_URL;nodes.story.target='_blank';nodes.story.rel='noopener';nodes.story.classList.add('is-coming');nodes.story.textContent='Story coming soon · ask me about this song ↗'}
    const key=trackKey(track);
    const owner=mediaContext(active),nav=owner?.navigator||navigator;
    const Metadata=owner?.MediaMetadata||(typeof MediaMetadata!=='undefined'?MediaMetadata:null);
    if('mediaSession'in nav){
      configureMediaSession(active);
      if((key!==lastMediaKey||nav.mediaSession.metadata?.title!==track.title)&&Metadata)try{nav.mediaSession.metadata=new Metadata({title:track.title,artist:track.artist,album:track.project||'Play the site',artwork:track.cover?[{src:absolute(track.cover)}]:[]});lastMediaKey=key}catch{}
      try{nav.mediaSession.playbackState=playing?'playing':'paused';if(Number.isFinite(duration)&&duration>0)nav.mediaSession.setPositionState({duration,playbackRate:media?.playbackRate||1,position:Math.min(time,duration)})}catch{}
    }
    if(playing&&!dismissed)void followTrack(track);
  }
  function activate(adapter,{show=true,message='',passive=false}={}){
    if(!adapter)return;
    // Idle setup/time events from another player must not steal the dock.
    if(dismissed){
      if(passive&&!adapter.playing())return;
      dismissed=false;
    }
    if(passive&&active&&active!==adapter&&!adapter.playing())return;
    active=adapter;if(!parentPlayer())configureMediaSession(adapter);
    if(show&&!parentPlayer()&&mount()){root.hidden=false;document.body.classList.add('cmd-universal-open');window.CMDPersistentSite?.refreshClearance?.()}
    render(message);
  }
  function connect(options={}){
    const id=String(options.id||`player-${adapters.size+1}`),listed=mediaList(options.media||options.audio);
    if(adapters.has(id)){
      const previous=adapters.get(id);
      if(previous.media()===listed[0])return previous.handle;
      previous.handle.destroy();
    }
    const dynamicMedia=()=>options.getMedia?.()||listed.find(item=>!item.paused&&!item.ended)||listed[0]||null;
    let trackOverride=options.track||null,statusOverride='',playingOverride=null,disposed=false;
    const adapter={id,ownerWindow:window,followPages:options.followPages!==false,media:dynamicMedia,
      track:()=>normalizeTrack(options.getTrack?.()||trackOverride,dynamicMedia()),
      playing:()=>playingOverride===null?Boolean(dynamicMedia()&&!dynamicMedia().paused&&!dynamicMedia().ended):Boolean(playingOverride),
      time:()=>Number(options.getTime?.()??dynamicMedia()?.currentTime)||0,duration:()=>Number(options.getDuration?.()??dynamicMedia()?.duration)||0,
      context:track=>String(options.getContext?.(track)||options.context||[track.variantLabel,track.project,track.artist].filter(Boolean).slice(0,2).join(' · ')||'Play the site'),status:()=>String(options.getStatus?.()||statusOverride||''),
      play:options.play||(()=>dynamicMedia()?.play?.()),pause:options.pause||(()=>dynamicMedia()?.pause?.()),toggle:options.toggle||(()=>{const media=dynamicMedia();return media?.paused?media.play?.():media?.pause?.()}),seek:options.seek||(time=>{const media=dynamicMedia();if(media)media.currentTime=time}),
      upcoming:()=>options.getUpcoming?.()||null,queue:()=>options.getQueue?.()||[adapter.track()],queueIndex:()=>Number(options.getQueueIndex?.())||0,previous:typeof options.previous==='function'?options.previous:null,next:typeof options.next==='function'?options.next:null,share:options.share||(()=>defaultShare(adapter.track()))};
    const events=['play','playing','pause','timeupdate','durationchange','loadstart','loadedmetadata','waiting','stalled','ended','error'];
    const onMediaEvent=event=>{
      if(disposed||mediaOwners.get(event.target)!==adapter)return;
      if(event.type==='play'||event.type==='playing'){playingOverride=null;statusOverride='';activate(adapter,{show:true})}
      else if(active===adapter){if(event.type==='waiting'||event.type==='stalled')statusOverride='Buffering…';else if(event.type==='error')statusOverride='Playback needs a tap';else if(event.type!=='timeupdate')statusOverride='';render()}
    };
    listed.forEach(media=>{mediaOwners.set(media,adapter);events.forEach(type=>media.addEventListener?.(type,onMediaEvent))});
    if(options.replaceElement)options.replaceElement.classList?.add('cmd-universal-replaced');
    const handle={id,activate:()=>{if(!disposed)activate(adapter,{show:true})},
      update:(update={})=>{if(disposed)return;if(update.track!==undefined)trackOverride=update.track;if(update.status!==undefined)statusOverride=String(update.status||'');if(update.playing!==undefined)playingOverride=update.playing===null?null:Boolean(update.playing);activate(adapter,{show:update.show!==false,message:update.message||'',passive:true})},
      refresh:()=>!disposed&&active===adapter&&render(),
      destroy:()=>{disposed=true;if(active===adapter){if(root)root.hidden=true;document.body.classList.remove('cmd-universal-open');active=null}adapters.delete(id);listed.forEach(media=>{events.forEach(type=>media.removeEventListener?.(type,onMediaEvent));if(mediaOwners.get(media)===adapter)mediaOwners.delete(media)})}};
    adapter.handle=handle;adapters.set(id,adapter);if(options.activate)activate(adapter,{show:Boolean(options.show)});return handle;
  }
  function connectCore(event){
    const controller=event?.controller;if(!controller)return;
    let handle=coreHandles.get(controller);
    if(!handle){
      // A replacement controller can reuse its audio element. Its adapter must
      // close over the new controller for metadata, Next and Previous.
      adapters.get(`core:${event.id}`)?.handle.destroy();
      const localCount=Number(event.options?.localCount??event.options?.tracks?.length??Infinity);
      handle=connect({id:`core:${event.id}`,audio:event.audio,getTrack:()=>controller.current(),getUpcoming:()=>controller.peekNext?.(),getQueue:()=>controller.getQueue?.()||[controller.current()],getQueueIndex:()=>controller.getState().index,getContext:track=>[track?.variantLabel,controller.getState().index>=localCount?'Play the site':track?.project,track?.artist].filter(Boolean).slice(0,2).join(' · '),play:()=>controller.play(),pause:()=>controller.pause(),toggle:()=>controller.toggle(),previous:()=>controller.previous(),next:()=>controller.next('universal-next'),seek:time=>{event.audio.currentTime=time},replaceElement:event.options?.replacePlayer||null,followPages:event.options?.followPages});coreHandles.set(controller,handle)}
    const remaining=Number(event.state?.secondsRemaining),upcoming=event.state?.nextTrack;
    const upNext=event.type==='time'&&upcoming&&remaining>0&&remaining<=5?`Up next in ${Math.max(1,Math.ceil(remaining))} · ${upcoming.title||'another song'}`:'';
    const status=upNext||(event.state?.status==='waiting'||event.state?.status==='stalled'?'Buffering…':event.state?.status==='error'?'Skipping unavailable track…':'');
    handle.update({track:event.track,status,show:Boolean(event.state?.hasPlayed)});
  }
  function observeContinuous(playback){if(stopCoreObserver||!playback?.subscribe)return;stopCoreObserver=playback.subscribe(connectCore)}
  function adopt(adapter,sourceWindow){
    try{
      if(sourceWindow===window||sourceWindow.location.origin!==location.origin)return false;
      if(![...document.querySelectorAll('iframe')].some(frame=>frame.contentWindow===sourceWindow))return false;
      if(active!==adapter&&!adapter.playing())return false;
      if(adapter.playing())window.CMDPersistentSite?.claimPlayback?.(sourceWindow);
      activate(adapter,{show:true,passive:true});return true;
    }catch{return false}
  }
  window.CMDUniversalPlayer={version:VERSION,dismiss,closePanels,connect,observeContinuous,adopt,followTrack,cancelFollow,resolveRoute,fallbackRoute,openCurrentTrack,getActive:()=>active?.handle||null,getTrack:activeTrack,getMedia:()=>active?.media()||null,control:(action,...args)=>{if(action==='share')return shareActive();if(action==='shareMoment')return shareMoment();if(['play','pause','toggle','next','previous','seek'].includes(action))return active?.[action]?.(...args)},refresh:()=>render(),contactUrl:CONTACT_URL};
  loadFeature('CMDSongVideo','/song-video.js?v=20270102-1').then(()=>render());
  loadFeature('CMDListenerTaste','/listener-taste.js?v=20260926-library-1').then(()=>render());
  loadFeature('CMDSongMoments','/song-moments.js?v=20261229-playme-1').then(()=>render());
  loadFeature('CMDShare','/share.js?v=20261229-playme-1').then(()=>render());
  loadFeature('CMDMyMusic','/my-music/library.js?v=20260926-library-1').then(()=>render());
  loadFeature('CMDQuietTip','/quiet-tip.js?v=20260926-tip-1').then(()=>render());
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='hidden')render()});
  window.addEventListener?.('cmd:taste-change',()=>render());
  window.addEventListener?.('storage',event=>{if(!event.key||event.key==='cmd-listener-taste-v2')render()});
  observeContinuous(window.CMDContinuousPlayback);
  document.addEventListener('play',event=>{const media=event.target;if(!media||mediaOwners.has(media)||media.muted||media.__cmdContinuousPlaybackController)return;connect({id:`native:${media.id||adapters.size+1}`,media,track:catalogTrackFor(media),activate:true,show:true})},true);
  const queued=Array.isArray(window.CMDUniversalPlayerQueue)?window.CMDUniversalPlayerQueue.splice(0):[];queued.forEach(callback=>{try{callback(window.CMDUniversalPlayer)}catch{}});
})();
