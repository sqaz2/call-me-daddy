import {LIBRARY_LYRICS} from './lyric-sheets.mjs';
import {EDITORIAL} from './editorial.mjs';
import {LIBRARY_IDENTITIES,LIBRARY_REDIRECTS} from './identities.mjs';
import {buildCatalog} from './model.mjs';
import {ARCHIVE_SONGS,ARCHIVE_VARIANTS} from './archive.mjs';
import {LIBRARY_RELEASES} from './releases.mjs';
export function buildLibraryCatalog(songs,star,context={}){
 const lyrics={...(context.lyrics||{}),...LIBRARY_LYRICS};
 const identified=songs.filter(s=>!LIBRARY_REDIRECTS[s.id]).map(s=>LIBRARY_IDENTITIES[s.id]?{...s,...LIBRARY_IDENTITIES[s.id],aliases:[...(s.aliases||[]),...LIBRARY_IDENTITIES[s.id].aliases]}:s);
 const expanded=identified.map(s=>ARCHIVE_VARIANTS[s.id]?{...s,variants:[...(s.variants||[]),...ARCHIVE_VARIANTS[s.id]]}:s);
 // A new artist release can share its ID with an older archive family.
 // Resolve the old tracks separately to preserve their artwork, credits and rotation policy.
 const ids=new Set(expanded.map(s=>s.id));
 const standalone=ARCHIVE_SONGS.filter(s=>!ids.has(s.id));
 const earlier=ARCHIVE_SONGS.filter(s=>ids.has(s.id));
 const catalog=buildCatalog([...expanded,...standalone,...LIBRARY_RELEASES].map(s=>({...s,searchLyrics:EDITORIAL[s.id]?.lyricsReview?'':lyrics[s.id]?.search||''})),star,{...context,lyrics});
 for(const archive of buildCatalog(earlier,[],{...context,lyrics})){
  const song=catalog.find(s=>s.id===archive.id);
  song.tracks.push(...archive.tracks.filter(t=>!song.tracks.some(v=>v.variantId===t.variantId)));
  song.groups=[...new Set([...song.groups,...archive.groups])];
 }
 return catalog;
}
