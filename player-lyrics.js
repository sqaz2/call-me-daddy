(()=>{
  'use strict';
  // Authored cues include empty intervals for instrumental breaks. A plain
  // sheet uses word-weighted spacing, adjusted by any listener-set anchors.
  function estimate(lines,duration,anchors=[]){
    const weights=[0];
    for(const line of lines)weights.push(weights.at(-1)+Math.max(3,line.split(/\s+/).length)**.72);
    const points=[...anchors,[lines.length,duration]];
    if(points[0][0]!==0)points.unshift([0,Math.min(5,duration*.025,points[0][1]*.5)]);
    let i=0;
    return lines.map((line,n)=>{
      while(points[i+1][0]<=n)i++;
      const [a,start]=points[i],[b,end]=points[i+1];
      return [start+(end-start)*(weights[n]-weights[a])/(weights[b]-weights[a]),line];
    });
  }
  function mark(anchors,n,t){
    return anchors.filter(([i,time])=>i<n?time<t:i>n&&time>t).concat([[n,t]]).sort((a,b)=>a[0]-b[0]);
  }
  // Use the recording's own sheet. The rendered player includes controls,
  // timing labels and other text that should never land on the clipboard.
  function plainLyrics(rows){
    return (rows||[]).map(row=>Array.isArray(row)?row[1]:row).join('\n').split(/\r?\n/)
      .map(line=>line.replace(/^(?:\s*\[[^\]]+\])+/,'').trim())
      .filter(line=>line&&!/^(?:(?:pre|final)[ -]?)?(?:intro|verse|chorus|bridge|outro|hook|refrain|instrumental)(?:\s*\d+)?\s*:?$/i.test(line))
      .join('\n');
  }
  function bindCopy(button,getRows,status,field){
    let attempt=0,timer;
    function clear(){
      attempt++;
      clearTimeout(timer);
      status.textContent='';
      field.hidden=true;field.value='';
    }
    button.addEventListener('click',async()=>{
      clear();
      const id=attempt,text=plainLyrics(getRows());
      if(!text){status.textContent='No lyrics to copy.';return}
      let copied=false;
      try{await navigator.clipboard.writeText(text);copied=true}catch{}
      // A different recording may have started during a permission prompt.
      if(id!==attempt)return;
      if(!copied){
        field.value=text;field.hidden=false;
        field.focus({preventScroll:true});field.select();
        try{copied=document.execCommand?.('copy')===true}catch{}
        if(!copied){status.textContent='Press and hold the selected lyrics, then choose Copy.';return}
        field.hidden=true;field.value='';button.focus({preventScroll:true});
      }
      status.textContent='Lyrics copied.';
      timer=setTimeout(clear,2400);
    });
    return clear;
  }
  function mount(root,seek){
    const q=s=>root.querySelector(s);
    const toggle=q('.cmd-show-lyrics'),panel=q('.cmd-lyric-panel'),lines=q('.cmd-lyric-lines');
    const label=q('.cmd-lyric-mode'),options=q('.cmd-listening-options');
    const match=q('.cmd-match-line'),reset=q('.cmd-reset-lines');
    let index={},path='',sheet=null,cues=[],duration=0,time=0,ended=false;
    let current=-1,buttons=[],anchors=[],editing=false,manualUntil=0,stored=true;
    const copy=q('.cmd-copy-lyrics');
    const clearCopy=copy?bindCopy(copy,()=>cues,q('.cmd-copy-status'),q('.cmd-lyric-copy-field')):()=>{};
    const storage=()=>'cmd-line-sync:v1:'+path;
    function readAnchors(){
      try{
        const list=JSON.parse(localStorage.getItem(storage())||'[]');
        if(Array.isArray(list)&&list.every(([i,t],k)=>Number.isInteger(i)&&i>=0&&i<sheet.lines.length&&
          Number.isFinite(t)&&t>=0&&t<duration&&(!k||(i>list[k-1][0]&&t>list[k-1][1]))))return list;
      }catch{}
      return [];
    }
    function describe(){
      match.hidden=!sheet?.lines;reset.hidden=match.hidden||!anchors.length;
      match.textContent=editing?'Done':'Match lines';
      match.setAttribute('aria-pressed',String(editing));
      label.textContent=editing?'Tap each line as you hear it.':sheet?.cues?'Synced · Tap a line to play':anchors.length?
        (stored?'Adjusted on this device':'Adjusted for this visit')+' · '+anchors.length+' lines timed':'Estimated timing · Tap a line to play';
      toggle.title=sheet?label.textContent:'No lyric sheet for this recording';
    }
    function apply(updated){
      anchors=updated;
      try{
        if(anchors.length)localStorage.setItem(storage(),JSON.stringify(anchors));
        else localStorage.removeItem(storage());
        stored=true;
      }catch{stored=false}
      cues=estimate(sheet.lines,duration,anchors);
      describe();highlight();
    }
    function center(){
      const item=buttons[current];
      if(!item||panel.hidden||editing||Date.now()<manualUntil)return;
      lines.scrollTop=item.offsetTop-(lines.clientHeight-item.offsetHeight)/2;
    }
    function highlight(){
      const next=ended?-1:cues.findLastIndex(cue=>cue[0]<=time);
      if(current!==next){
        buttons[current]?.removeAttribute('aria-current');
        current=next;buttons[current]?.setAttribute('aria-current','true');
        center();
      }
    }
    function renderLines(){
      lines.replaceChildren();
      buttons=cues.map(([,words],i)=>{
        if(!words)return null;
        const row=document.createElement('button');
        row.type='button';row.textContent=words;
        row.addEventListener('click',()=>{
          if(editing){
            if(time>=duration)return;
            apply(mark(anchors,i,time));
            if(row.offsetTop-lines.scrollTop>lines.clientHeight*.6)lines.scrollTop+=row.offsetHeight;
          }else{
            manualUntil=0;seek(cues[i][0]);
          }
        });
        if(i===current)row.setAttribute('aria-current','true');
        lines.appendChild(row);
        return row;
      });
      center();
    }
    function close(){
      clearCopy();
      panel.hidden=true;toggle.setAttribute('aria-expanded','false');
      editing=false;manualUntil=0;
    }
    toggle.addEventListener('click',()=>{
      if(!panel.hidden)return close();
      if(!sheet)return;
      options.open=false;panel.hidden=false;toggle.setAttribute('aria-expanded','true');
      describe();renderLines();
    });
    q('.cmd-sheet-close').addEventListener('click',()=>{close();toggle.focus()});
    match.addEventListener('click',()=>{editing=!editing;manualUntil=0;describe();center()});
    reset.addEventListener('click',()=>{editing=false;manualUntil=0;apply([])});
    for(const event of ['wheel','touchstart','pointerdown','keydown'])
      lines.addEventListener(event,()=>{manualUntil=Date.now()+4500},{passive:true});

    fetch('/data/player-lyrics.json?v=20261231-lyra4',{cache:'no-cache'}).then(r=>r.ok?r.json():{}).then(data=>{
      index=data;window.CMDUniversalPlayer?.refresh();
    }).catch(()=>{toggle.title='Lyrics unavailable offline'});
    function update(track,seconds,length,finished){
      const source=track.audio?new URL(track.audio,location.href):null;
      const key=source?.origin===location.origin?source.pathname:'';
      const record=index[key];
      const next=record&&(record.cues||(length>0&&Number.isFinite(length)))?record:null;
      time=seconds;ended=finished;
      if(key!==path||next!==sheet||(next?.lines&&duration!==length)){
        clearCopy();
        path=key;sheet=next;duration=length;current=-1;buttons=[];anchors=[];editing=false;manualUntil=0;
        cues=[];lines.replaceChildren();toggle.disabled=!sheet;
        if(!sheet){close();describe();return ''}
        if(sheet.lines)anchors=readAnchors();
        cues=sheet.cues||estimate(sheet.lines,duration,anchors);
        describe();if(!panel.hidden)renderLines();
      }
      if(!sheet)return '';
      highlight();
      const words=cues[current]?.[1];
      return words?(sheet.cues?'':'≈ ')+words:'';
    }
    return {update,close,isOpen:()=>!panel.hidden};
  }
  window.CMDPlayerLyrics={mount,estimate,mark,plainLyrics,bindCopy};
})();
