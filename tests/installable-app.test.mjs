import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import siteWorker, { addAppShell } from '../worker/site.mjs';

const installSource=fs.readFileSync(new URL('../app/install.js',import.meta.url),'utf8');
const installHtml=fs.readFileSync(new URL('../app/index.html',import.meta.url),'utf8');
function installHarness(profile={}){
  const events={},registered=[],buttonEvents={};
  const node=()=>({textContent:'',hidden:false,open:false,focused:false,focus(){this.focused=true;}});
  const button={...node(),addEventListener:(name,fn)=>buttonEvents[name]=fn};
  const status=node(),recommendation=node(),androidStatus=node(),help=node();
  const guides=Object.fromEntries([...installHtml.matchAll(/<details[^>]*\sid="([^"]+)"/g)].map(([,id])=>[id,node()]));
  const window={isSecureContext:true,matchMedia:()=>({matches:profile.standalone===true}),addEventListener:(name,fn)=>events[name]=fn};window.top=window;window.self=window;
  const document={readyState:'complete',querySelector:selector=>({'[data-install-app]':button,'[data-install-status]':status,'[data-device-recommendation]':recommendation,'[data-android-status]':androidStatus}[selector]||null),getElementById:id=>id==='install-help'?help:guides[id]};
  const navigator={serviceWorker:{register:(...args)=>{registered.push(args);return Promise.resolve()}},...profile};
  vm.runInNewContext(installSource,{window,document,navigator});
  return {events,registered,window,button,status,recommendation,androidStatus,help,guides,click:()=>buttonEvents.click()};
}

test('app shell is idempotent and preserves song identity and page body',()=>{
  const input='<html><head><title>Exact song version</title><link rel="icon" href="/song-cover.jpg"><link rel="canonical" href="https://example.test/song/?version=2"></head><body><audio src="/song.mp3"></audio><script src="/universal-player.js?v=old"></script></body></html>';
  const output=addAppShell(input);
  assert.equal(addAppShell(output),output);
  assert.ok(output.includes('<link rel="icon" href="/song-cover.jpg">'));
  assert.ok(output.includes('version=2'));
  assert.ok(output.includes('<audio src="/song.mp3"></audio>'));
  assert.equal(output.split('</head>')[1],input.split('</head>')[1]);
  assert.equal((output.match(/rel="manifest"/g)||[]).length,1);
});
test('installation manifest launches the music site with real square PNG icons',()=>{
  const manifest=JSON.parse(fs.readFileSync(new URL('../manifest.webmanifest',import.meta.url),'utf8'));
  assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'/');assert.equal(manifest.start_url,'/?source=app');
  for(const size of [192,512]){
    const icon=manifest.icons.find(icon=>icon.sizes===`${size}x${size}`);assert.ok(icon);
    const bytes=fs.readFileSync(new URL('..'+icon.src,import.meta.url));
    assert.equal(bytes.subarray(1,4).toString(),'PNG');assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);
  }
});

test('existing page share scripts refresh without changing their other attributes or song data',()=>{
  const input='<html><head></head><body><script src="/share.js?v=old" data-short-links-only defer></script><a href="/music/?song=keep-moving&version=trap-mix">Song</a></body></html>';
  const html=addAppShell(input);
  assert.match(html,/src="\/share.js\?v=20261229-playme-1" data-short-links-only defer/);
  assert.match(html,/song=keep-moving&version=trap-mix/);assert.equal(addAppShell(html),html);
});
test('share code revalidates on subsequent page loads',async()=>{
  const env={ASSETS:{fetch:async()=>new Response('/* share code */',{headers:{'content-type':'text/javascript','cache-control':'public, max-age=86400'}})}};
  for(const file of ['/share.js?v=old','/universal-player.js?v=old','/song-video.js','/song-video.css','/data/songs.js?v=old']){
    const response=await siteWorker.fetch(new Request('https://callmedaddy.musicsubject.com'+file),env);
    assert.equal(response.headers.get('cache-control'),'no-cache');assert.equal(await response.text(),'/* share code */');
  }
});
test('service worker never intercepts media, range requests or scripts',async()=>{
  const events={},offline=new Response('Offline page'),stored=[];
  const self={addEventListener:(name,fn)=>events[name]=fn};
  vm.runInNewContext(fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8'),{self,Response,fetch:()=>Promise.reject(Error('offline')),caches:{open:async()=>({add:async path=>stored.push(path)}),match:async()=>offline}});
  let install;events.install({waitUntil:value=>install=value});await install;assert.deepEqual(stored,['/app/offline.html']);
  for(const request of [{method:'GET',mode:'cors',url:'/media/song.mp3',headers:{range:'bytes=0-1024'}},{method:'GET',mode:'no-cors',url:'/universal-player.js'},{method:'POST',mode:'navigate'}]){
    events.fetch({request,respondWith(){assert.fail('non-navigation must go straight to network')}});
  }
  let result;events.fetch({request:{method:'GET',mode:'navigate'},respondWith:value=>result=value});assert.equal(await result,offline);
});
test('installation requires a click, consumes each browser prompt once, and never reloads playback',async()=>{
  const {events,registered,window,button,help,click}=installHarness();
  let prompts=0,prevented=0;events.beforeinstallprompt({preventDefault(){prevented++;},prompt:async()=>prompts++,userChoice:Promise.resolve({outcome:'dismissed'})});
  assert.equal(prevented,1);assert.equal(prompts,0);assert.equal(window.CMDInstall.available(),true);
  assert.match(button.textContent,/Add website to this device/);
  await click();assert.equal(prompts,1);assert.equal(window.CMDInstall.available(),false);
  await click();assert.equal(prompts,1);assert.equal(help.focused,true);
  assert.equal(window.CMDInstall.installed(),false);
  assert.equal(registered[0][0],'/sw.js');events.appinstalled();assert.equal(window.CMDInstall.installed(),true);assert.equal(button.hidden,true);
});

test('device suggestions select usable manual instructions, including iPad desktop mode and ChromeOS',async t=>{
  const profiles=[
    ['iPad with desktop Safari',{userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',platform:'MacIntel',maxTouchPoints:5},'ios'],
    ['Mac without touch',{userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',platform:'MacIntel',maxTouchPoints:0},'mac'],
    ['Chromebook reporting a Linux platform',{userAgent:'Mozilla/5.0 (X11; CrOS x86_64 16093.68.0) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',platform:'Linux x86_64'},'chromeos'],
    ['ChromeOS client hint',{userAgent:'Mozilla/5.0 AppleWebKit/537.36 Chrome/141.0.0.0 Safari/537.36',userAgentData:{platform:'Chrome OS'},platform:'Linux x86_64'},'chromeos'],
    ['Windows',{userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/141.0.0.0 Safari/537.36'},'windows'],
    ['Linux',{userAgent:'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/141.0.0.0 Safari/537.36'},'linux'],
  ];
  for(const [name,profile,expected]of profiles)await t.test(name,async()=>{
    const {guides,help,click}=installHarness(profile);
    await click();
    assert.ok(guides[expected],`installation page must contain ${expected} instructions`);
    assert.equal(guides[expected].open,true);assert.equal(guides[expected].focused,true);
    assert.equal(help.focused,false);
    assert.deepEqual(Object.keys(guides).filter(id=>guides[id].open&&id!=='browser-options'),[expected]);
  });
});

test('Fire and TV devices use the compatibility fallback instead of ordinary Android instructions',async t=>{
  const profiles=[
    ['Fire tablet','Mozilla/5.0 (Linux; Android 9; KFMAWI) AppleWebKit/537.36 Silk/124.3.2 like Chrome/124.0.0.0 Safari/537.36'],
    ['Android TV','Mozilla/5.0 (Linux; Android 11; SHIELD Android TV Build/RQ1A.210105.003) AppleWebKit/537.36 Chrome/90.0.4430.210 Safari/537.36'],
    ['Samsung TV','Mozilla/5.0 (SMART-TV; Linux; Tizen 7.0) AppleWebKit/537.36 SamsungBrowser/5.0 TV Safari/537.36'],
  ];
  for(const [name,userAgent]of profiles)await t.test(name,async()=>{
    const {guides,help,click}=installHarness({userAgent});
    await click();assert.equal(help.focused,true);
    assert.deepEqual(Object.keys(guides).filter(id=>guides[id].open&&id!=='browser-options'),[]);
  });
});

test('Android always offers the real app, including an existing home-screen shortcut',async t=>{
  const userAgent='Mozilla/5.0 (Linux; Android 16; Pixel 9 Pro) AppleWebKit/537.36 Chrome/141.0.0.0 Mobile Safari/537.36';
  for(const standalone of [false,true])await t.test(`standalone=${standalone}`,async()=>{
    const {events,window,button,recommendation}=installHarness({userAgent,standalone});
    let prompts=0,prevented=0;
    events.beforeinstallprompt({preventDefault(){prevented++},prompt:async()=>prompts++,userChoice:Promise.resolve()});
    assert.equal(prevented,1);
    assert.equal(window.CMDInstall.available(),false);
    assert.equal(await window.CMDInstall.install(),false);
    assert.equal(prompts,0);
    assert.equal(button.hidden,true);
    assert.match(recommendation.textContent,/Download Android app/);
  });
  const download=installHtml.match(/<a class="download-apk"[^>]*>/)[0];
  assert.match(download,/href="\/app\/downloads\/MusicSubject-[\d.]+\.apk"/);
  assert.match(download,/ download>/);
  assert.ok(installHtml.indexOf('class="download-apk"')<installHtml.indexOf('id="browser-options"'));
  assert.doesNotMatch(installHtml,/<details id="android"/);
});

test('Android in-app browsers explain how to reach the APK download',async t=>{
  for(const [name,userAgent]of [
    ['Facebook','Mozilla/5.0 (Linux; Android 16; Pixel 9 Pro) AppleWebKit/537.36 [FBAN/FB4A;FBAV/535.0.0.0]'],
    ['Android WebView','Mozilla/5.0 (Linux; Android 16; Pixel 9 Pro Build/BP2A; wv) AppleWebKit/537.36 Version/4.0 Chrome/141.0.0.0 Mobile Safari/537.36'],
  ])await t.test(name,async()=>{
    const {androidStatus,button}=installHarness({userAgent});
    assert.match(androidStatus.textContent,/inside another app/);
    assert.match(androidStatus.textContent,/Download Android app/);
    assert.equal(button.hidden,true);
  });
});

test('iOS in-app browsers offer Safari steps without Android download instructions',async t=>{
  for(const app of ['[FBAN/FBIOS;FBAV/535.0]','Instagram 350.0'])await t.test(app,async()=>{
    const {androidStatus,recommendation,button,guides,status,click}=installHarness({userAgent:`Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 ${app}`});
    assert.doesNotMatch(androidStatus.textContent,/Download Android app/);
    assert.match(recommendation.textContent,/another app/);
    assert.equal(button.hidden,false);
    await click();
    assert.equal(guides.ios.open,true);
    assert.equal(guides['browser-options'].open,true);
    assert.match(status.textContent,/browser first/);
  });
});

test('a rejected desktop browser prompt opens manual installation help',async()=>{
  const {events,guides,window,click}=installHarness({userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'});
  events.beforeinstallprompt({preventDefault(){},prompt:async()=>{throw Error('prompt unavailable')},userChoice:Promise.resolve()});
  await click();assert.equal(guides.windows.open,true);assert.equal(guides['browser-options'].open,true);assert.equal(window.CMDInstall.available(),false);
});

test('the public Android installer matches the release version and downloadable checksum',()=>{
  const dir=new URL('../app/downloads/',import.meta.url);
  const versions=fs.readdirSync(dir).filter(f=>/^MusicSubject-\d+\.\d+\.\d+\.apk$/.test(f));
  const latest=versions.sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).at(-1);
  const file=latest.slice(0,-4);
  const version=file.slice('MusicSubject-'.length);
  const apk=fs.readFileSync(new URL(file+'.apk',dir));
  const checksum=fs.readFileSync(new URL(file+'.sha256',dir),'utf8').trim();
  assert.ok(installHtml.includes('href="/app/downloads/'+file+'.apk" download'));
  assert.ok(installHtml.includes('href="/app/downloads/'+file+'.sha256" download'));
  assert.ok(installHtml.includes('Free beta '+version));
  assert.equal(apk.subarray(0,4).toString('hex'),'504b0304');
  assert.equal(checksum,createHash('sha256').update(apk).digest('hex')+'  '+file+'.apk');
});

test('the home, listening and album headers lead to the public Android download',()=>{
  for(const page of ['index.html','music/index.html','gimme-a-minute/index.html']){
    const html=fs.readFileSync(new URL('../'+page,import.meta.url),'utf8');
    const header=html.match(/<header\b[^>]*>[\s\S]*?<\/header>/)[0];
    assert.match(header,/<a [^>]*href="\/app\/"[^>]*>.*Android app<\/a>/,page);
  }
});
