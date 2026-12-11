const {launch}=require('./mock');
const assets=process.argv[2];
const T=(ok,name)=>{console.log((ok?'PASS':'FAIL')+' - '+name);if(!ok)process.exitCode=1};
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
(async()=>{
 // ---- card tap switches role, and swipe still works
 let {browser,page,errors}=await launch(assets,{viewport:{width:393,height:852}});
 await page.waitForTimeout(800);
 const txt=await page.evaluate(()=>[...document.querySelectorAll('.flip-hint')].map(e=>e.textContent));
 T(txt.join('|')==='Switch to Developer ⇆|Switch to Player ⇆','card hints replace FLIP IT: '+txt.join(' | '));
 await page.touchscreen.tap(196,320);await page.waitForTimeout(900);
 T(await page.evaluate(()=>document.getElementById('panel-heading').textContent)==='DEVELOPER ACCESS','tap on card switches to Developer');
 await page.touchscreen.tap(196,320);await page.waitForTimeout(900);
 T(await page.evaluate(()=>document.getElementById('panel-heading').textContent)==='PLAYER ACCESS','second tap switches back to Player');
 await page.focus('#card-stage');await page.keyboard.press('Enter');await page.waitForTimeout(500);
 T(await page.evaluate(()=>document.getElementById('panel-heading').textContent)==='DEVELOPER ACCESS','Enter key switches role');
 await browser.close();

 // ---- player flow
 ({browser,page,errors}=await launch(assets,{viewport:{width:393,height:852}}));
 await page.waitForTimeout(800);
 await loginPlayer(page,'Hana');
 T(await page.evaluate(()=>getComputedStyle(document.querySelector('.mwp-jh-tile[data-home-entry="database"]')).display)==='none','player: Database tile hidden');
 T(await page.evaluate(()=>document.querySelector('.mwp-jh-profile .mwp-jh-tile-title').textContent)==='Profile for Player','player: profile tile title');
 await page.evaluate(()=>document.querySelector('.mwp-jh-nav[data-home-entry="profile"]').click());await page.waitForTimeout(500);
 T((await page.textContent('#mwp-profile-records')).includes('No in-game name yet'),'player: empty profile invites registration');
 await page.click('#mwp-profile-register');await page.waitForTimeout(900);
 T(await page.evaluate(()=>document.getElementById('merz-game-gate').classList.contains('active')&&!!document.getElementById('merz-game-new-ign')),'player: register button opens IGN form in gate');
 await page.evaluate(()=>document.getElementById('merz-game-back').click());await page.waitForTimeout(1500);
 const pass=await createIdentity(page,'HanaBlade');
 T(pass.length===18,'player: identity created, passcode length 18');
 await page.evaluate(()=>document.getElementById('merz-game-back').click());await page.waitForTimeout(1500);
 await page.evaluate(()=>document.querySelector('.mwp-jh-nav[data-home-entry="profile"]').click());await page.waitForTimeout(600);
 const prof=await page.textContent('#mwp-profile-records');
 T(prof.includes('HanaBlade')&&prof.includes('Hana')&&prof.includes('Player'),'player: profile shows IGN, linked id, role');
 T(await page.evaluate(()=>!!document.getElementById('mwp-korz-export')),'player: .Korz export offered');
 await page.screenshot({path:'f-profile-player.png'});
 await page.evaluate(()=>document.getElementById('mwp-profile-back').click());await page.waitForTimeout(400);
 await page.evaluate(()=>document.querySelector('.mwp-jh-tile[data-home-entry="game"]').click());await page.waitForTimeout(3200);
 await page.evaluate(()=>document.querySelector('[data-game-gate-page="login"]').click());await page.waitForTimeout(700);
 await page.fill('#merz-game-password','wrong-passcode-xx');await page.click('#merz-game-submit');await page.waitForTimeout(500);
 T(!(await page.evaluate(()=>!!document.querySelector('.game-gate-soon')))&&(await page.textContent('#merz-game-status')).includes('incorrect'),'player: wrong passcode stays on login with error');
 await page.fill('#merz-game-password',pass);await page.click('#merz-game-submit');await page.waitForFunction(()=>document.getElementById('mwp-game').classList.contains('active'),null,{timeout:6000});
 T(await page.evaluate(()=>!document.querySelector('.game-gate-soon')&&!!document.querySelector('#mwp-game iframe')&&!document.getElementById('merz-game-gate').classList.contains('active')),'player: correct passcode hands over to the game (no Coming Soon panel)');
 await page.waitForTimeout(500);
 await page.evaluate(()=>window.MWPExitGame());await page.waitForTimeout(700);
 T(await page.evaluate(()=>document.getElementById('homepage-flow').classList.contains('active')&&!document.querySelector('#mwp-game iframe')),'player: leaving the game returns to the Homepage and unloads it');
 await page.evaluate(()=>document.querySelector('.mwp-jh-nav[data-home-entry="profile"]').click());await page.waitForTimeout(600);
 T(await page.evaluate(()=>document.getElementById('mwp-profile-flow').classList.contains('active')),'player: profile still opens after a game session');
 await page.evaluate(()=>document.getElementById('mwp-profile-back').click());await page.waitForTimeout(400);
 await page.evaluate(()=>document.querySelector('.mwp-jh-tile[data-home-entry="game"]').click());await page.waitForTimeout(2500);
 T(await page.evaluate(()=>!!document.querySelector('[data-game-gate-page="login"]')&&!document.querySelector('.game-gate-soon')),'gate resets to start screen after leaving');
 await page.evaluate(()=>document.getElementById('merz-game-back').click());await page.waitForTimeout(1500);
 const dbCalls=await page.evaluate(()=>window.MWPCallNative('listGameProfiles'));
 T(dbCalls.ok===false&&dbCalls.code==='DEVELOPER_ONLY','player: native listGameProfiles refuses');
 console.log('player errors',errors);
 await browser.close();

 // ---- developer flow
 ({browser,page,errors}=await launch(assets,{viewport:{width:393,height:852}}));
 await page.waitForTimeout(800);
 await page.evaluate(()=>{window.__vault.accounts.push({playerId:'Hana',ign:'HanaBlade',pass:'x',createdAt:Date.now()-86400000})});
 await page.touchscreen.tap(196,320);await page.waitForTimeout(900);
 await page.fill('#account-id','Kōrzova');await page.fill('#account-password','secret');await page.click('#continue');
 await page.waitForFunction(()=>document.getElementById('next-flow').classList.contains('active'),null,{timeout:70000});await page.evaluate(()=>window.MWPEnterHomepage());await page.waitForTimeout(900);
 T(await page.evaluate(()=>getComputedStyle(document.querySelector('.mwp-jh-tile[data-home-entry="database"]')).display)!=='none','dev: Database tile visible');
 T(await page.evaluate(()=>document.querySelector('.mwp-jh-profile .mwp-jh-tile-title').textContent)==='Profile for Developer','dev: profile tile title');
 const dpass=await createIdentity(page,'Korz');
 T(dpass.length===18,'dev: IGN registered for developer id');
 await page.evaluate(()=>document.getElementById('merz-game-back').click());await page.waitForTimeout(1500);
 await page.evaluate(()=>document.querySelector('.mwp-jh-nav[data-home-entry="profile"]').click());await page.waitForTimeout(600);
 const dprof=await page.textContent('#mwp-profile-records');
 T(dprof.includes('Korz')&&dprof.includes('Developer')&&dprof.includes('Kōrzova'),'dev: profile shows IGN, id, Developer');
 T(await page.evaluate(()=>!document.getElementById('mwp-korz-export')&&getComputedStyle(document.querySelector('.mwp-korz-card')).display==='none'&&document.getElementById('mwp-profile-identity-title').textContent==='DEVELOPER IDENTITY'),'dev: no .Korz export/backup card, identity title says developer');
 await page.screenshot({path:'f-profile-dev.png'});
 await page.evaluate(()=>document.getElementById('mwp-profile-back').click());await page.waitForTimeout(400);
 await page.evaluate(()=>document.querySelector('.mwp-jh-tile[data-home-entry="database"]').click());await page.waitForTimeout(800);
 const db=await page.textContent('#mwp-database-records');
 T(await page.evaluate(()=>document.getElementById('mwp-database').classList.contains('active')),'dev: Database view opens');
 T(db.includes('HanaBlade')&&db.includes('Korz')&&db.includes('DEVELOPER')&&db.includes('PLAYER'),'dev: Database lists both identities with roles');
 T((await page.textContent('#mwp-database-count')).endsWith('2'),'dev: Database count = 2');
 T(!/pass|verifier/i.test(db),'dev: Database exposes no passcode/verifier');
 await page.screenshot({path:'f-database.png'});
 await page.evaluate(()=>document.getElementById('mwp-database-back').click());await page.waitForTimeout(400);
 T(await page.evaluate(()=>document.getElementById('homepage-flow').classList.contains('active')&&!document.getElementById('mwp-database').classList.contains('active')),'dev: Database back returns to Homepage');
 await page.evaluate(()=>document.querySelector('.mwp-jh-nav[data-home-entry="grimoire"]').click());await page.waitForTimeout(400);
 T(await page.evaluate(()=>document.getElementById('mwp-placeholder').classList.contains('active')&&document.getElementById('mwp-placeholder-title').textContent==='Grimoire'),'dock Grimoire still opens its placeholder');
 console.log('dev errors',errors);
 await browser.close();
})();
