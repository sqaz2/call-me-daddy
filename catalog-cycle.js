(()=>{
  if(window.CMDCatalogCycle)return;

  const HISTORY_STORAGE='cmd-radio-history-v1';
  const LAST_STORAGE='cmd-radio-last-track-v1';
  const BREAK_STORAGE='cmd-song-breaks-v1';
  const ROTATION_STORAGE='cmd-optional-rotation-v1';
  // Optional archive recordings require their own deliberate choice. Likes,
  // listening intentions and playing a shared link never enable them implicitly.
  const rotationHost=()=>{try{if(window.top&&window.top.location?.origin===location.origin)return window.top}catch{}return window;};
  const rotationSong=value=>{
    const id=typeof value==='string'?value:value?.songId||value?.id;
    return (window.CMD_SONGS||[]).find(song=>song.id===id)||(typeof value==='object'?value:null);
  };
  function rotationChoices(){
    if(rotationHost().__cmdOptionalRotationOnly)return rotationHost().__cmdOptionalRotation||{};
    try{
      const value=JSON.parse(localStorage.getItem(ROTATION_STORAGE)||'{}');
      return value&&typeof value==='object'&&!Array.isArray(value)?value:{};
    }catch{return rotationHost().__cmdOptionalRotation||{};}
  }
  function isRotationAllowed(value){
    const song=rotationSong(value);
    return song?.rotation!=='opt-in'||rotationChoices()[song.songId||song.id]===true;
  }
  const rotationSignature=()=>{const choices=rotationChoices();return JSON.stringify(Object.keys(choices).filter(id=>choices[id]===true).sort());};
  function setRotationEnabled(value,enabled){
    const song=rotationSong(value);
    if(song?.rotation!=='opt-in')return {enabled:false,persistent:false};
    const id=song.songId||song.id,choices={...rotationChoices()};
    if(enabled)choices[id]=true;else delete choices[id];
    rotationHost().__cmdOptionalRotation=choices;
    let persistent=true;
    try{localStorage.setItem(ROTATION_STORAGE,JSON.stringify(choices))}catch{persistent=false;rotationHost().__cmdOptionalRotationOnly=true;}
    const result={songId:id,enabled:!!enabled,persistent};
    for(const target of new Set([window,rotationHost()])){
      try{target.dispatchEvent(new CustomEvent('cmd:rotation-change',{detail:result}))}catch{}
    }
    return result;
  }
  let memoryHistory=[],memoryBreaks={};
  function readBreaks(){try{return JSON.parse(localStorage.getItem(BREAK_STORAGE)||'{}')||{}}catch{return memoryBreaks}}
  function isOnBreak(songId){return Number(readBreaks()[songId])>Date.now()}
  function takeBreak(songId){
    if(!songId)return;
    memoryBreaks={...readBreaks(),[songId]:Date.now()+30*86400000};
    try{localStorage.setItem(BREAK_STORAGE,JSON.stringify(memoryBreaks))}catch{}
  }
  function undoBreak(songId){
    memoryBreaks={...readBreaks()};delete memoryBreaks[songId];
    try{localStorage.setItem(BREAK_STORAGE,JSON.stringify(memoryBreaks))}catch{}
  }
  const config=window.CMD_RADIO_CONFIG||{};
  const settings=config.settings||{};
  const profiles=config.profiles||{};
  const intentList=Array.isArray(config.intents)?config.intents:[];
  const intentIds=new Set(intentList.map(intent=>intent.id));
  const defaultIntent=intentIds.has(config.defaultIntent)?config.defaultIntent:(intentList[0]?.id||'surprise');

  const variants=song=>{
    const list=Array.isArray(song?.variants)?song.variants.filter(variant=>variant?.audio):[];
    if(list.length)return list;
    return song?.audio?[{id:'main',label:song.kind||'Main version',audio:song.audio,cover:song.cover||''}]:[];
  };
  const count=songs=>(songs||[]).reduce((total,song)=>total+variants(song).length,0);
  const normalizeIntent=value=>intentIds.has(value)?value:defaultIntent;
  const cleanSeed=value=>String(value||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,48);

  function hash(value){
    let result=2166136261;
    const text=String(value);
    for(let index=0;index<text.length;index+=1){
      result^=text.charCodeAt(index);
      result=Math.imul(result,16777619);
    }
    return result>>>0;
  }

  function randomFrom(seed){
    let state=hash(seed)||0x6d2b79f5;
    return ()=>{
      state+=0x6d2b79f5;
      let value=state;
      value=Math.imul(value^(value>>>15),value|1);
      value^=value+Math.imul(value^(value>>>7),value|61);
      return ((value^(value>>>14))>>>0)/4294967296;
    };
  }

  function createSeed(){
    try{
      const values=new Uint32Array(2);
      crypto.getRandomValues(values);
      return `${values[0].toString(36)}${values[1].toString(36)}`;
    }catch{
      return `${Date.now().toString(36)}${Math.floor(Math.random()*0xffffffff).toString(36)}`;
    }
  }

  const sharedRequest=(()=>{
    try{
      const query=new URLSearchParams(location.search);
      const songId=query.get('song')||'';
      if(!songId)return null;
      return {songId,variantId:query.get('version')||''};
    }catch{return null;}
  })();
  let sharedConsumed=false;

  function readHistory(){
    try{
      const history=JSON.parse(localStorage.getItem(HISTORY_STORAGE)||'[]');
      return Array.isArray(history)?history.filter(Boolean):[];
    }catch{return memoryHistory;}
  }

  function remember(track){
    const songId=typeof track==='string'?track:(track?.songId||track?.id||'');
    if(!songId)return;
    const limit=Math.max(8,Number(settings.recentWindow)||8)*2;
    const history=readHistory().filter(id=>id!==songId);
    history.unshift(songId);
    memoryHistory=history.slice(0,limit);
    try{localStorage.setItem(HISTORY_STORAGE,JSON.stringify(history.slice(0,limit)))}catch{}
    try{
      const payload={
        songId,
        title:track?.title||'',
        cover:track?.cover||'',
        intent:track?.radioIntent||'',
        at:Date.now()
      };
      localStorage.setItem(LAST_STORAGE,JSON.stringify(payload));
    }catch{}
  }

  function timestamp(song){
    if(song?.date){
      const exact=Date.parse(song.date);
      if(Number.isFinite(exact))return exact;
    }
    const year=Number(song?.year);
    const month=Math.min(12,Math.max(1,Number(song?.month)||1));
    return Number.isFinite(year)?Date.UTC(year,month-1,1):0;
  }

  function tasteMultiplier(songId,variantId){
    try{
      if(window.CMDListenerTaste?.weightMultiplier){
        return window.CMDListenerTaste.weightMultiplier(songId,variantId);
      }
    }catch{}
    return 1;
  }

  function variantIsKilled(songId,variantId){
    try{
      if(window.CMDListenerTaste?.isKilled){
        return !!window.CMDListenerTaste.isKilled(songId,variantId);
      }
    }catch{}
    return false;
  }

  function livingVariants(song){
    return variants(song).filter(variant=>!variantIsKilled(song.id,variant.id||''));
  }

  function songFullyKilled(song){
    const list=variants(song);
    if(!list.length)return true;
    return livingVariants(song).length===0;
  }

  function weightFor(song,{intent,selected,lastSongId,history,newestTimestamp,rng}){
    const fit=Math.max(0,Math.min(100,Number(profiles[song.id]?.[intent])||50))/100;
    let weight=0.08+Math.pow(fit,2)*0.92;
    const recencyBias=Number(settings.recencyBoost?.[intent])||0;
    const windowDays=Math.max(1,Number(settings.recencyWindowDays)||730);
    const ageDays=Math.max(0,(newestTimestamp-timestamp(song))/86400000);
    const freshness=Math.max(0,1-ageDays/windowDays);
    weight*=recencyBias>=0?1+recencyBias*freshness:1+Math.abs(recencyBias)*(1-freshness);

    const previous=selected[selected.length-1];
    if(previous?.project&&song.project&&previous.project===song.project){
      weight*=Math.max(0.05,Number(settings.sameProjectPenalty)||0.34);
    }
    if(lastSongId&&song.id===lastSongId){
      weight*=Math.max(0.001,Number(settings.immediateRepeatPenalty)||0.025);
    }
    const historyIndex=history.indexOf(song.id);
    if(historyIndex>=0){
      const window=Math.max(1,Number(settings.recentWindow)||8);
      const floor=Math.max(0.01,Math.min(1,Number(settings.historyFloor)||0.16));
      const recovery=Math.min(1,historyIndex/window);
      weight*=floor+(1-floor)*recovery;
    }
    weight*=tasteMultiplier(song.id);
    return Math.max(0.000001,weight*(0.82+rng()*0.36));
  }

  function weightedOrder(songs,context){
    const pool=[...songs];
    const selected=[];
    while(pool.length){
      const weights=pool.map(song=>weightFor(song,{...context,selected}));
      const total=weights.reduce((sum,value)=>sum+value,0);
      let target=context.rng()*total;
      let chosen=pool.length-1;
      for(let index=0;index<pool.length;index+=1){
        target-=weights[index];
        if(target<=0){chosen=index;break;}
      }
      selected.push(pool.splice(chosen,1)[0]);
    }
    return selected;
  }

  function protectedTracks(songs,intent,rng){
    const byId=new Map(songs.map(song=>[song.id,song]));
    const protectedList=[];
    const used=new Set();
    (config.sequences||[]).forEach(sequence=>{
      if(sequence?.placement!=='start'||!sequence.intents?.includes(intent))return;
      const chance=Number.isFinite(Number(sequence.chance))?Number(sequence.chance):1;
      if(rng()>chance)return;
      (sequence.tracks||[]).forEach(songId=>{
        const song=byId.get(songId);
        if(!song||used.has(songId))return;
        protectedList.push({...song,radioSequence:sequence.id});
        used.add(songId);
      });
    });
    return {protectedList,used};
  }

  // An album occupies a single slot. Draw independently of the radio seed,
  // then keep the exact source through the preview, pause and history.
  function selectVariant(song,{seed='',cycleNumber=1,forcedVariantId=''}={}){
    const all=variants(song);
    const list=livingVariants(song);
    if(!list.length)return null;
    let index=song.albumMode==='random'&&!forcedVariantId?Math.floor(Math.random()*list.length):
      (hash(`${seed}|${song.id}`)+Math.max(0,cycleNumber-1))%list.length;
    // Some releases keep an editorial opener until trustworthy audience data
    // exists. Device history, random seeds and a few repeat plays cannot elect it.
    // Explicit version links still take precedence, including bonus recordings.
    if(song.openerPolicy?.mode==='editorial'&&!forcedVariantId){
      const eligible=new Set(song.openerPolicy.eligibleVersions||[]);
      const preferred=list.findIndex(v=>v.id===song.openerPolicy.defaultVersion&&eligible.has(v.id)&&!v.bonus);
      index=preferred>=0?preferred:list.findIndex(v=>eligible.has(v.id)&&!v.bonus);
      if(index<0)return null;
    }
    if(forcedVariantId){
      const forcedLiving=list.findIndex(variant=>String(variant.id||'')===forcedVariantId);
      if(forcedLiving>=0){
        index=forcedLiving;
      }else{
        // Forced variant killed — fall through to a living version when possible.
        const forcedAll=all.findIndex(variant=>String(variant.id||'')===forcedVariantId);
        if(forcedAll>=0&&!variantIsKilled(song.id,all[forcedAll].id||'')){
          /* unreachable when living filter works */
        }
      }
    }
    const variant=list[index];
    return {
      ...song,
      ...(song.albumMode==='random'?{...variant,id:song.id}:variant.title?{title:variant.title}:{}),
      audio:variant.audio,
      cover:variant.cover||song.cover||'',
      variantId:variant.id||String(index),
      variantLabel:variant.edition||variant.label||song.kind||'Version',
      variantCount:all.length,
      songId:song.id
    };
  }

  function intentLabel(intent){
    return intentList.find(item=>item.id===intent)?.label||intent;
  }

  function explainTrack(track,{intent,history,newestTimestamp,index}){
    const why=[];
    const songId=track.songId||track.id;
    const variantId=track.variantId||'';
    const fit=Math.max(0,Math.min(100,Number(profiles[songId]?.[intent])||50));
    const tasteApi=window.CMDListenerTaste||null;
    const taste=(()=>{
      try{return tasteApi?.get?.(songId,variantId)||null}catch{return null}
    })();
    const cluster=(()=>{
      try{return window.CMDTasteClusters?.clusterFor?.(songId)||null}catch{return null}
    })();
    const clusterWhy=(()=>{
      try{
        if(window.CMDTasteClusters?.explainClusterWhy){
          return window.CMDTasteClusters.explainClusterWhy(songId,tasteApi,intent,variantId)||[];
        }
      }catch{}
      return [];
    })();

    if(track.radioSequence){
      why.push('story sequence');
    }
    if(fit>=78){
      why.push(`strong ${intentLabel(intent)} fit`);
    }else if(fit>=60){
      why.push(`${intentLabel(intent)} lean`);
    }
    const ageDays=Math.max(0,(newestTimestamp-timestamp(track))/86400000);
    if(ageDays<=45)why.push('recent drop');
    else if(ageDays>=900)why.push('deep catalog pull');

    const historyIndex=history.indexOf(songId);
    if(historyIndex<0)why.push('not recently played here');
    else if(historyIndex>=6)why.push('back after a while');

    if(taste==='killed')why.push('Second skip — parked this version');
    else if(taste==='like')why.push('you liked this');
    clusterWhy.forEach(reason=>{
      if(reason&&!why.includes(reason))why.push(reason);
    });
    if(cluster&&!clusterWhy.length&&taste!=='dislike'&&taste!=='killed'){
      /* surface lane when taste has not spoken yet */
    }
    if(index>0&&index%5===0)why.push('variety break');

    try{
      const intensity=window.CMDContentIntensity;
      if(intensity?.isRaw?.(songId)){
        const guard=intensity.whyGuardCopy?.({intent})||'';
        if(guard&&!why.includes(guard))why.push(guard);
      }
    }catch{}

    if(!why.length)why.push('controlled chaos');

    const whyText=why.length===1
      ? `Why this song: ${why[0]}.`
      : `Why this song: ${why.slice(0,3).join(' · ')}.`;

    return {why,whyText,clusterId:cluster?.id||'',clusterLabel:cluster?.label||''};
  }

  function intensityPolicy(intent,options={}){
    return {
      intent,
      includeHeavy:options.includeHeavy,
      unlockedByTaste:options.unlockedByTaste
    };
  }

  function vibeAllowed(songId,intent,options={}){
    try{
      if(window.CMDContentIntensity?.isAllowed){
        return !!window.CMDContentIntensity.isAllowed(songId,intensityPolicy(intent,options));
      }
    }catch{}
    return true;
  }

  function build(songs,options={}){
    const intent=normalizeIntent(options.intent);
    const seed=cleanSeed(options.seed)||createSeed();
    const cycleNumber=Math.max(1,Number(options.cycleNumber)||1);
    const excluded=new Set(options.excludeIds||[]);
    try{window.CMDContentIntensity?.syncTasteUnlock?.()}catch{}
    const playable=(songs||[]).filter(song=>song&&!excluded.has(song.id)&&(isRotationAllowed(song)||options.explicitPick||(!sharedConsumed&&sharedRequest?.songId===song.id))&&(!isOnBreak(song.id)||options.explicitPick||(!sharedConsumed&&sharedRequest?.songId===song.id))&&variants(song).length&&!songFullyKilled(song)&&vibeAllowed(song.id,intent,options));
    const rng=randomFrom(`${seed}|${intent}|${cycleNumber}`);
    const history=options.ignoreHistory?[]:readHistory();
    const newestTimestamp=Math.max(0,...playable.map(timestamp));
    const {protectedList,used}=protectedTracks(playable,intent,rng);
    const remainder=weightedOrder(playable.filter(song=>!used.has(song.id)),{
      intent,
      lastSongId:options.lastSongId||null,
      history,
      newestTimestamp,
      rng
    });
    // Keep curated story sequences intact; ordinary radio gives unheard-in-this-
    // browser songs a full turn before returning to the recent listening window.
    const recent=new Set(history.slice(0,Math.max(1,Number(settings.recentWindow)||8)));
    let ordered=[...protectedList,...remainder.filter(song=>!recent.has(song.id)),...remainder.filter(song=>recent.has(song.id))];
    const shared=!sharedConsumed?sharedRequest:null;
    if(shared){
      const sharedIndex=ordered.findIndex(song=>song.id===shared.songId);
      if(sharedIndex>0)ordered=[ordered[sharedIndex],...ordered.slice(0,sharedIndex),...ordered.slice(sharedIndex+1)];
      sharedConsumed=true;
    }
    if(!shared&&options.lastSongId&&ordered.length>1&&ordered[0]?.id===options.lastSongId){
      const swapIndex=ordered.findIndex((song,index)=>index>0&&song.id!==options.lastSongId);
      if(swapIndex>0)[ordered[0],ordered[swapIndex]]=[ordered[swapIndex],ordered[0]];
    }
    return ordered.map((song,index)=>{
      const forcedVariantId=shared&&song.id===shared.songId?shared.variantId:'';
      const track=selectVariant(song,{seed,cycleNumber,forcedVariantId});
      if(!track)return null;
      const explained=explainTrack(track,{intent,history,newestTimestamp,index});
      return {
        ...track,
        radioIntent:intent,
        radioSeed:seed,
        radioCycle:cycleNumber,
        radioSequence:song.radioSequence||track.radioSequence||'',
        why:explained.why,
        whyText:explained.whyText,
        clusterId:explained.clusterId||'',
        clusterLabel:explained.clusterLabel||''
      };
    }).filter(Boolean);
  }

  window.CMDCatalogCycle={
    build,
    variants,
    livingVariants,
    selectVariant,
    count,
    remember,
    readHistory,
    isOnBreak,takeBreak,undoBreak,
    isRotationAllowed,setRotationEnabled,rotationSignature,rotationStorageKey:ROTATION_STORAGE,
    createSeed,
    cleanSeed,
    normalizeIntent,
    vibeAllowed,
    intensityPolicy,
    historyKey:HISTORY_STORAGE,
    lastTrackKey:LAST_STORAGE,
    intents:intentList.map(intent=>({...intent}))
  };
  // Already-installed native clients fetch this engine before copying the
  // catalogue into their bundled newest-first player. Keep optional recordings
  // out of that older client too; website choices belong to the website origin.
  if(location.origin==='https://appassets.androidplatform.net'){
    const songs=(window.CMD_SONGS||[]).filter(isRotationAllowed);
    const releases=window.CMDReleaseIndex?.(songs,window.CMD_BRIEFING?.entries);
    // Both installed app builds sort on date and choose the cut matching
    // song.audio. Adapt only their copy; leave saved queues and slot order alone.
    window.CMD_SONGS=!releases?songs:songs.sort(releases.compare).map(song=>{
      const published=releases.dates.get(song.id);
      const result=published?{...song,date:new Date(published).toISOString()}:{...song};
      const pick=releases.pick(song);
      const cut=pick?.variantId && song.variants.find(v=>v.id===pick.variantId && v.audio);
      if(!cut)return result;
      result.audio=cut.audio;
      result.cover=cut.cover||song.cover;
      const label=cut.edition||cut.label;
      if(label && !/^(main( version)?|original|song)$/i.test(label)){
        // Older app rows show kind. Retain genre words for their text filters.
        const kind=song.kind||'';
        result.kind=kind && !/^\d+ versions?$/i.test(kind) && !label.toLowerCase().includes(kind.toLowerCase())
          ? label+' · '+kind : label;
      }
      return result;
    });
  }
})();
