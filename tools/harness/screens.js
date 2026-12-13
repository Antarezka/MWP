const {launch}=require('./mock');
const assets=process.argv[2];
let failed=0;
const check=(name,ok,extra='')=>{console.log((ok?'PASS ':'FAIL ')+name+(extra?'  '+extra:''));if(!ok)failed++};
(async()=>{
 const {browser,page,errors}=await launch(assets,{dsf:1});
 await page.waitForTimeout(500);
 await page.evaluate(()=>{window.MWPActivePlayerId='tester01';window.MWPEnterHomepage()});
 await page.waitForTimeout(1600);
 const shot=n=>page.screenshot({path:n+'.png'});
 const has=(id)=>page.evaluate(i=>document.getElementById(i).classList.contains('active'),id);
 await shot('1-home');
 // Settings and BGM player
 await page.tap('.mwp-jh-nav[data-home-entry="settings"]');await page.waitForTimeout(700);
 check('settings opens',await has('mwp-settings'));
 check('three BGM records listed',await page.locator('.mwp-audio-track').count()===3);
 await shot('2-settings');
 const calls=()=>page.evaluate(()=>window.__calls.map(c=>c.n+':'+c.a[0]));
 await page.tap('#mwp-audio-toggle');await page.waitForTimeout(1600);
 let c=await calls();check('LOWER NEEDLE plays',c.includes('startAudioPlayback:0')&&await page.textContent('#mwp-audio-toggle')==='LIFT NEEDLE');
 await page.tap('#mwp-audio-next');await page.waitForTimeout(900);
 c=await calls();check('NEXT TRACK selects record 2 with SFX',c.includes('selectAudioTrack:1')&&c.includes('playAudioSfx:placement'));
 await page.locator('.mwp-audio-track').nth(2).tap();await page.waitForTimeout(900);
 check('record rack tap selects record 3',(await calls()).includes('selectAudioTrack:2'));
 await page.evaluate(()=>window.MWPAudioPlayerState({index:2,playing:true,position:500,duration:1000}));
 check('progress bar follows position',await page.evaluate(()=>document.getElementById('mwp-audio-progress').value)===50);
 await page.tap('#mwp-audio-toggle');await page.waitForTimeout(300);
 check('LIFT NEEDLE pauses',(await calls()).some(x=>x.startsWith('pauseAudioPlayback')));
 await page.tap('#mwp-settings-back');await page.waitForTimeout(500);
 check('settings back returns home',await has('homepage-flow'));
 // Game gate
 await page.tap('.mwp-jh-nav[data-home-entry="game"]');await page.waitForTimeout(700);
 check('MERZKAVA RPG opens game login gate',await has('merz-game-gate'));
 await shot('3-gate');
 await page.tap('[data-game-gate-page="login"]');await page.waitForTimeout(900);
 check('login form shows with linked Player ID',await page.inputValue('#merz-game-player-id')==='tester01');
 await shot('4-gate-login');
 await page.fill('#merz-game-password','wrong-passcode');await page.tap('#merz-game-submit');await page.waitForTimeout(400);
 check('wrong game passcode reports an error',/incorrect/i.test(await page.textContent('#merz-game-status')),await page.textContent('#merz-game-status'));
 await page.tap('.game-gate-back-panel');await page.waitForTimeout(800);
 await page.tap('[data-game-gate-page="register"]');await page.waitForTimeout(800);
 check('register form shows',await page.locator('#merz-game-new-ign').count()===1);
 await page.tap('#merz-game-back');await page.waitForTimeout(800);
 check('game gate back returns home',await has('homepage-flow'));
 // Placeholders
 for(const [sel,title,n] of [['.mwp-jh-tile[data-home-entry="daily"]','Daily Login Lounge','5-placeholder'],['.mwp-jh-nav[data-home-entry="grimoire"]','Grimoire']]){
  await page.tap(sel);await page.waitForTimeout(600);
  check('placeholder: '+title,await has('mwp-placeholder')&&await page.textContent('#mwp-placeholder-title')===title);
  if(n)await shot(n);
  await page.tap('#mwp-placeholder-back');await page.waitForTimeout(400);
  check('  back home',await has('homepage-flow')&&!await has('mwp-placeholder'));
 }
 await page.tap('.mwp-jh-nav[data-home-entry="profile"]');await page.waitForTimeout(600);
 check('profile opens',await has('mwp-profile-flow'));
 await page.tap('#mwp-profile-back');await page.waitForTimeout(400);
 check('profile back returns home',await has('homepage-flow'));
 check('no JavaScript errors',!errors.length,errors.join('|'));
 await browser.close();
 console.log(failed?failed+' FAILED':'ALL PASSED');
})().catch(e=>{console.error(e);process.exit(1)});
