import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../worker/site.mjs';
import links from '../worker/song-links-data.mjs';
const load = (host,path,method='GET') => worker.fetch(new Request('https://'+host+path,{method}), {});
const root = 'playme.here';
test('PlayMe redirects every song slot without sharing the wrong version',async()=>{
  const cfg=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url)));
  // Wrangler uses the first hostname as the local asset and preview origin.
  assert.equal(cfg.routes[0].pattern,new URL(links.origin).hostname);
  for(const pattern of [root,'music.'+root,'movies.'+root]) assert.ok(cfg.routes.some(r=>r.pattern===pattern&&r.custom_domain));
  for(const row of links.rows){
    const slot='/'+row.number+(row.slot===1?'':'/'+row.slot);
    for(const [host,path] of [[root,'/music'+slot],['music.'+root,slot],['music.'+root,'/music'+slot+'/']]){
      const r=await load(host,path+'?version=untrusted');
      assert.equal(r.status,302);
      assert.equal(r.headers.get('location'),new URL(row.target,links.origin).href);
    }
  }
});
test('movies, show pages, episodes, channel selection and both roots',async()=>{
  for(const [path,target] of [
    ['/','/'],['/movies/','/movie/'],['/movies/the-big-lebowski-1998','/movie/the-big-lebowski-1998/'],
    ['/actor/john-cusack','/actor/john-cusack/'],['/genre/sci-fi','/genre/sci-fi/'],['/watch/sample','/#watch/sample'],
    ['/shows/vikings/s01e01','/vikings/#watch/s01e01'],['/shows/trailer-park-boys/tpb-jail-s01e01','/trailer-park-boys/#watch/tpb-jail-s01e01'],
    ['/shows/gimme-a-minute','/gimme-a-minute/'],['/shows/gimme-a-minute/the-other-a','/gimme-a-minute/the-other-a/'],
    ['/tv/OPA.cr','/tv.html#channel=OPA.cr'],['/books/1984','/books/1984/']
  ])for(const host of [root,'movies.'+root]){
    const r=await load(host,path+'?url=https://example.org','HEAD');
    assert.equal(r.status,302);
    assert.equal(r.headers.get('location'),'https://movies.loan'+target);
    assert.equal(r.body,null);
  }
  for(const url of ['https://music.playme.here/','https://playme.here/music/']){
    const r=await worker.fetch(new Request(url),{});assert.equal(r.headers.get('location'),links.origin+'/');
  }
});
test('PlayMe fails closed for invalid routes and disallows writes',async()=>{
  for(const path of ['/music/0','/music/9999999','/music/81/9999999','/music/1/t','/shows/unrelated','/movies/invalid%2fslug','//example.net','/movie//x','/bad','/movies/foo/bar','/tv/https:','/music/02','/movies/https://evil.example']){
    const r=await load(root,path);assert.equal(r.status,404,path);assert.equal(r.headers.get('location'),null);
  }
  assert.equal((await load(root,'/movies/film','POST')).status,405);
});
test('a shared timestamp survives the redirect and the slot determines the recording',async()=>{
  const link=await load(root,'/music/81/2?t=83&version=main&song=wrong');
  assert.equal(link.headers.get('location'),links.origin+'/music/?song=time-after-time&version=video-mix&t=83&share=1');
});
