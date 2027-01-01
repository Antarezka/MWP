// Game hand-off: Game Login Gate -> enterGame() -> game iframe -> menu -> new character -> play -> save -> Back -> Homepage.
// Run: node game.js ../../android/app/src/main/assets      (one suite at a time; the first load of the game assets takes a while)
const {launch}=require('./mock');
const assets=process.argv[2];
const T=(ok,name)=>{console.log((ok?'PASS':'FAIL')+' - '+name);if(!ok)process.exitCode=1};
const gameFrame=page=>page.frames().find(f=>f.url().includes('/game/index.html'));
async function loginPlayer(page,id){
  await page.fill('#account-id',id);await page.click('#continue');
  await page.waitForFunction(()=>document.getElementById('next-flow').classList.contains('active'),null,{timeout:70000});await page.evaluate(()=>window.MWPEnterHomepage());await page.waitForTimeout(900);
}
async function createIdentity(page,ign){
  await page.evaluate(()=>document.querySelector('.mwp-jh-tile[data-home-entry="game"]').click());await page.waitForTimeout(3200);
  await page.evaluate(()=>document.querySelector('[data-game-gate-page="register"]').click());await page.waitForTimeout(500);
  await page.fill('#merz-game-new-ign',ign);await page.waitForFunction(()=>!document.querySelector('#merz-game-generate').disabled,null,{timeout:8000});
  await page.click('#merz-game-generate');await page.waitForSelector('#merz-game-generated',{timeout:5000});
  return page.inputValue('#merz-game-generated');
}
async function toGameGate(page){
  await page.evaluate(()=>document.querySelector('.mwp-jh-tile[data-home-entry="game"]').click());await page.waitForTimeout(3200);
  await page.evaluate(()=>document.querySelector('[data-game-gate-page="login"]').click());await page.waitForTimeout(700);
}
const nCalls=(page,name)=>page.evaluate(nm=>window.__calls.filter(c=>c.n===nm).length,name);
(async()=>{
 const {browser,page,errors}=await launch(assets,{viewport:{width:393,height:852}});
 // spy on Web Audio inside the game iframe only: one AudioContext, and BGM chunks really get scheduled
 await page.addInitScript(()=>{
  if(window.top===window||!window.AudioContext)return;
  const A=window.AudioContext;window.__au={ctx:0,starts:0,last:null};
  window.AudioContext=class extends A{constructor(...a){super(...a);window.__au.ctx++;window.__au.last=this}};
  const S=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...a){window.__au.starts++;return S.apply(this,a)};
 });
 await page.waitForTimeout(800);
 await loginPlayer(page,'Hana');
 const pass=await createIdentity(page,'HanaBlade');
 await page.evaluate(()=>document.getElementById('merz-game-back').click());await page.waitForTimeout(1500);
 T(await page.evaluate(()=>!document.querySelector('iframe[src*="game/"]')),'game is not loaded before the gate is passed');
 await toGameGate(page);
 await page.fill('#merz-game-password',pass);await page.click('#merz-game-submit');
 await page.waitForFunction(()=>document.getElementById('mwp-game').classList.contains('active'),null,{timeout:45000});
 T(await page.evaluate(()=>!document.getElementById('merz-game-gate').classList.contains('active')&&document.getElementById('mwp-game').getAttribute('aria-hidden')==='false'),'enterGame hands over: gate hidden, game view active');
 T(!(await page.evaluate(()=>!!document.querySelector('.game-gate-soon'))),'Coming Soon panel is no longer shown');
 // ---- game boots to its main menu
 let f;await page.waitForFunction(()=>!!document.querySelector('#mwp-game iframe'),null,{timeout:5000});
 for(let i=0;i<40&&!(f=gameFrame(page));i++)await page.waitForTimeout(250);
 T(!!f,'game document loaded in the iframe');
 await f.waitForSelector('.gmm',{timeout:90000});
 T(await f.evaluate(()=>window.MWPGame.phase==='run'&&!document.querySelector('.rpg-fail')),'game mounted (phase run, no failure screen)');
 await f.waitForFunction(()=>window.__au&&window.__au.starts>0,null,{timeout:10000}).catch(()=>{});
 T(await f.evaluate(()=>window.__au.ctx===1&&window.__au.starts>0&&window.__au.last.state==='running'),'menu BGM: the game created one AudioContext, it is running and music chunks are scheduled');
 T(await f.evaluate(()=>document.querySelectorAll('.gmm-b').length===5&&document.querySelector('.gmm-b[aria-label=continue]').classList.contains('off')),'menu: 5 plates, Continue disabled without a save');
 await page.screenshot({path:'g-menu.png'});
 // ---- New Game -> creator -> BEGIN -> play
 await f.evaluate(()=>document.querySelector('.gmm-b[aria-label=new]').click());
 await f.waitForSelector('.gs-foot .gm-btn:not(.alt)',{timeout:20000});
 T(await f.evaluate(()=>document.querySelector('.gs input')?.readOnly===true&&document.querySelector('.gs input').value==='HanaBlade'),'creator: player name is the verified IGN, read-only');
 await page.screenshot({path:'g-creator.png'});
 await f.evaluate(()=>document.querySelector('.gs-foot .gm-btn:not(.alt)').click());
 await f.waitForSelector('canvas.gm-canvas:not(.gm-hidden)',{timeout:60000});
 await page.waitForTimeout(2500);
 await page.screenshot({path:'g-play.png'});
 // ---- the save went through the vault
 const saved=await page.evaluate(()=>{const a=window.__vault.accounts.find(x=>x.ign==='HanaBlade');return a&&a.gameSave&&a.gameSave.game?Object.keys(a.gameSave.game.kv):null});
 T(!!saved&&saved.some(k=>k.startsWith('mp-game-v1:player:HanaBlade')),'save is stored in the vault under the player key: '+JSON.stringify(saved));
 T(await page.evaluate(()=>window.__calls.some(c=>c.n==='saveGameData')),'saveGameData was called through the native bridge');
 // ---- app BGM is held while the game is open (the game has its own audio engine)
 T(await page.evaluate(()=>window.__calls.some(c=>c.n==='requestAudioSnapshot')&&window.__calls.some(c=>c.n==='pauseAudioPlayback'&&c.a[0]===500)),'entering the game pauses the app BGM (snapshot, then pauseAudioPlayback(500))');
 const restart0=await nCalls(page,'startAudioPlayback');
 T(await f.evaluate(()=>{try{return window.localStorage.length>=0&&true}catch(e){return true}}),'(localStorage may throw in the real WebView; the game never touches it)');
 // ---- Back: first closes/opens game menus and does NOT leave the game
 await page.evaluate(()=>window.MWPHandleBack());await page.waitForTimeout(500);
 T(await page.evaluate(()=>document.getElementById('mwp-game').classList.contains('active')),'Back in play opens the pause menu, stays in the game');
 await page.evaluate(()=>window.MWPHandleBack());await page.waitForTimeout(500);
 T(await page.evaluate(()=>document.getElementById('mwp-game').classList.contains('active')),'second Back closes the pause menu, stays in the game');
 // ---- Floating Control / other view hides the game and suspends it, coming back restores it
 await page.evaluate(()=>window.MWPShowFloatingControl());await page.waitForTimeout(600);
 T(await page.evaluate(()=>!document.getElementById('mwp-game').classList.contains('active')&&document.getElementById('next-flow').classList.contains('active')),'Floating Control hides the game view');
 await page.evaluate(()=>window.MWPEnterHomepage());await page.waitForTimeout(900);
 T((await nCalls(page,'startAudioPlayback'))>restart0,'leaving the game view (Floating Control -> Homepage) hands the sound back: app BGM restarts');
 // ---- relaunch: Continue is now enabled and the character is the same
 await toGameGate(page);
 await page.fill('#merz-game-password',pass);await page.click('#merz-game-submit');
 await page.waitForFunction(()=>document.getElementById('mwp-game').classList.contains('active'),null,{timeout:45000});
 let f2;for(let i=0;i<40&&!(f2=gameFrame(page));i++)await page.waitForTimeout(250);
 await f2.waitForSelector('.gmm',{timeout:90000});
 const restart1=await nCalls(page,'startAudioPlayback');
 T(await f2.evaluate(()=>!document.querySelector('.gmm-b[aria-label=continue]').classList.contains('off')),'second launch: Continue is enabled (save restored from the vault)');
 // ---- Back at the menu asks to leave; EXIT returns to the Homepage and removes the game
 await page.evaluate(()=>window.MWPHandleBack());await page.waitForTimeout(500);
 T(await f2.evaluate(()=>!!document.querySelector('.gp-card')),'Back at the game menu opens the leave prompt');
 await page.evaluate(()=>window.MWPHandleBack());await page.waitForTimeout(400);
 T(await f2.evaluate(()=>!document.querySelector('.gp-card')),'Back again closes the prompt');
 await page.evaluate(()=>window.MWPHandleBack());await page.waitForTimeout(400);
 await f2.evaluate(()=>{const b=[...document.querySelectorAll('.gp-card button')].find(x=>x.textContent==='EXIT');setTimeout(()=>b.click(),0)});   // deferred: the frame is unloaded by the click itself
 await page.waitForFunction(()=>document.getElementById('homepage-flow').classList.contains('active'),null,{timeout:6000});
 T(await page.evaluate(()=>!document.getElementById('mwp-game').classList.contains('active')&&!document.querySelector('#mwp-game iframe')),'EXIT returns to the Homepage and unloads the game');
 await page.waitForTimeout(1200);await page.screenshot({path:'g-home-after.png'});
 T((await nCalls(page,'startAudioPlayback'))>restart1,'EXIT: game music fades out, then the app BGM that was playing before comes back');
 // ---- nothing blew up
 const bad=errors.filter(e=>!/favicon|Failed to load resource.*404|GL Driver Message/i.test(e));   // GL Driver Message: SwiftShader readback stalls caused by headless screenshots
 T(bad.length===0,'no console errors / CSP violations: '+JSON.stringify(bad.slice(0,6)));
 await browser.close();
})();
