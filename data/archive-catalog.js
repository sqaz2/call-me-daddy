(()=>{
  if(!Array.isArray(window.CMD_SONGS))return;
  const songs=window.CMD_SONGS;
  const love=songs.find(s=>s.id==='i-need-love');
  if(love){
    Object.assign(love,{
      skaPunkSunoUrl:'https://suno.com/s/UvNslBjOSmZlYvMM',
      fullSkaPunkSunoUrl:'https://suno.com/s/UYd1sMawQK5ZKPHz',
      dubstepSunoUrl:'https://suno.com/s/KRMqFJ8HBgSB4lPL'
    });
  }
})();