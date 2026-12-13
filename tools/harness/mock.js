// Playwright harness: serves the repo's assets at the real WebViewAssetLoader origin
// and injects a fake MWPNative bridge that records every call.
const fs=require('fs'),path=require('path');
const {chromium}=require('playwright');
const ORIGIN='https://appassets.androidplatform.net';
const TYPES={'.html':'text/html; charset=utf-8','.json':'application/json','.webp':'image/webp','.mp3':'audio/mpeg','.ogg':'audio/ogg','.webp':'image/webp','.js':'text/javascript','.png':'image/png','.css':'text/css'};
async function launch(assets,opts={}){
  const browser=await chromium.launch({args:opts.args||[]});
  const context=await browser.newContext({viewport:opts.viewport||{width:393,height:852},isMobile:true,hasTouch:true,deviceScaleFactor:opts.dsf||1,reducedMotion:opts.reducedMotion||'no-preference',...(opts.video?{recordVideo:{dir:opts.video,size:opts.viewport||{width:393,height:852}}}:{})});
  await context.route(ORIGIN+'/**',route=>{
    const u=new URL(route.request().url());
    const file=path.join(assets,decodeURIComponent(u.pathname.replace(/^\/assets\//,'')));
    if(!fs.existsSync(file))return route.fulfill({status:404,body:'nf'});
    route.fulfill({status:200,contentType:TYPES[path.extname(file)]||'application/octet-stream',body:fs.readFileSync(file)});
  });
  await context.addInitScript(cfg=>{
    const top=window.top;
    if(window!==top){window.MWPNative=top.MWPNative;return}
    window.__calls=[];
    window.__cfg=cfg;
    const log=(n,a)=>window.__calls.push({n,a,t:Math.round(performance.now())});
    const send=(id,obj,ms=60)=>setTimeout(()=>window.MWPNativeResult(id,JSON.stringify(obj)),ms);
    const code=c=>({ok:c==='OK',code:c});
    const V=window.__vault={players:['hana'],accounts:[]};
    window.MWPNative={
      bootstrap:()=>JSON.stringify({rememberedDeveloperId:''}),
      submit:(action,role,id,pw,rem,cb)=>{log('submit',[action,role,id]);const c=window.__cfg.loginCode||'OK';if(c==='OK'){if(action==='register'&&role==='player')V.players.push(id.toLowerCase());window.__devVerified=action==='login'&&role==='developer'}send(cb,code(c))},
      checkPlayerInternet:cb=>{log('checkPlayerInternet',[]);send(cb,code(window.__cfg.netCode||'OK'),20)},
      floatingStatus:cb=>send(cb,{ok:true,overlay:true,notifications:true,batteryExempt:true,serviceRunning:false,bubbleVisible:false}),
      enterHomepage:cb=>{log('enterHomepage',[]);setTimeout(()=>{const ok=window.MWPEnterHomepage()===true;send(cb,{ok,code:ok?'HOMEPAGE_OPENED':'HOME_ROUTE_UNAVAILABLE'})},50)},
      startAudioPlayback:(p,i,m,s,f)=>{log('startAudioPlayback',[i,m,s,f]);
        setTimeout(()=>window.MWPAudioPlayerState(JSON.stringify({index:i,playing:false,preparing:true})),30);
        setTimeout(()=>{window.__ap={index:i,playing:true,preparing:false};window.MWPAudioPlayerState(JSON.stringify({index:i,playing:true,preparing:false,duration:1000,position:1}))},200)},
      pauseAudioPlayback:f=>{log('pauseAudioPlayback',[f]);window.__ap={index:0,playing:false,preparing:false};setTimeout(()=>window.MWPAudioPlayerState(JSON.stringify({index:0,playing:false,preparing:false})),30)},
      stopAudioPlayback:f=>log('stopAudioPlayback',[f]),
      selectAudioTrack:i=>log('selectAudioTrack',[i]),
      setAudioVolumes:(m,s)=>log('setAudioVolumes',[m,s]),
      playAudioSfx:n=>log('playAudioSfx',[n]),
      requestAudioSnapshot:()=>{log('requestAudioSnapshot',[]);setTimeout(()=>window.MWPAudioPlayerState&&window.MWPAudioPlayerState(JSON.stringify(window.__ap||{index:0,playing:false,preparing:false})),20)},
      checkGameIgn:(ign,cb)=>send(cb,{ok:true,available:!V.accounts.some(a=>a.ign.toLowerCase()===ign.toLowerCase())}),
      createGameAccount:(id,ign,pass,cb)=>{log('createGameAccount',[id,ign]);const dev=window.__devVerified;const ok=!V.accounts.some(a=>a.playerId.toLowerCase()===id.toLowerCase())&&(V.players.includes(id.toLowerCase())||(dev&&id.toLowerCase()==='kōrzova'));if(ok)V.accounts.push({playerId:id,ign,pass,createdAt:Date.now()});send(cb,{ok,code:ok?'OK':'CREATE_FAILED'})},
      authenticateGameAccount:(id,p,cb)=>{log('authenticateGameAccount',[id]);const a=V.accounts.find(x=>x.playerId.toLowerCase()===id.toLowerCase());const ok=!!a&&a.pass===p;send(cb,{ok,code:ok?'OK':'AUTH_FAILED'})},
      rememberGameCredentials:(id,p,r,cb)=>send(cb,{ok:true,code:'OK'}),
      rememberedGameCredentials:(id,cb)=>send(cb,{ok:true,credentials:{remembered:false}}),
      gameProfile:(id,cb)=>{const a=V.accounts.find(x=>x.playerId.toLowerCase()===id.toLowerCase());send(cb,{ok:true,profile:a?{playerId:a.playerId,ign:a.ign,createdAt:a.createdAt,gameSave:a.gameSave||{schema:1}}:null})},
      saveGameData:(id,json,cb)=>{const a=V.accounts.find(x=>x.playerId.toLowerCase()===id.toLowerCase());let ok=!!a;if(ok){try{a.gameSave=JSON.parse(json)}catch(e){ok=false}}log('saveGameData',[id,String(json).length,ok]);send(cb,{ok,code:ok?'OK':'SAVE_FAILED'})},
      listGameProfiles:cb=>{log('listGameProfiles',[]);send(cb,window.__devVerified?{ok:true,profiles:V.accounts.map(a=>({playerId:a.playerId,ign:a.ign,createdAt:a.createdAt,developer:a.playerId.toLowerCase()==='kōrzova'}))}:{ok:false,code:'DEVELOPER_ONLY'})},
    };
  },opts.cfg||{});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push('pageerror: '+e.message));
  page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errors.push(m.type()+': '+m.text().slice(0,300))});
  await page.goto(ORIGIN+'/assets/index.html',{waitUntil:'load'});
  return {browser,context,page,errors};
}
module.exports={launch};
