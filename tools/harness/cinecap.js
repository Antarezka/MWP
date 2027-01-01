const {launch}=require('./mock');
const assets=process.argv[2],outDir=process.argv[3]||'.';
(async()=>{
 const {browser,page,errors}=await launch(assets,{viewport:{width:393,height:852},dsf:1});
 await page.waitForTimeout(800);
 await page.evaluate(()=>{window.__vault.accounts.push({playerId:'Hana',ign:'HanaBlade',pass:'pass-1234',createdAt:Date.now()-86400000})});
 await page.fill('#account-id','Hana');await page.click('#continue');
 await page.waitForFunction(()=>document.getElementById('next-flow').classList.contains('active'),null,{timeout:70000});
 await page.evaluate(()=>window.MWPEnterHomepage());await page.waitForTimeout(900);
 await page.evaluate(()=>document.querySelector('.mwp-jh-tile[data-home-entry="game"]').click());await page.waitForTimeout(3200);
 await page.evaluate(()=>document.querySelector('[data-game-gate-page="login"]').click());await page.waitForTimeout(700);
 await page.fill('#merz-game-password','pass-1234');
 await page.click('#merz-game-submit');
 // loading screen frames
 await page.waitForFunction(()=>window.MWPLoader.busy(),null,{timeout:4000});
 await page.waitForTimeout(2500);await page.screenshot({path:outDir+'/c-load.png'});
 await page.waitForFunction(()=>window.MWPCinematicBusy===true,null,{timeout:25000});
 const t0=Date.now();let n=0;
 while(Date.now()-t0<9800){
   const t=Date.now()-t0;
   await page.screenshot({path:outDir+'/c-'+String(n).padStart(2,'0')+'.png'});
   console.log(n,t, await page.evaluate(()=>[document.getElementById('mwp-game-soon').classList.contains('active'),window.MWPCinematicBusy].join()));
   n++;await page.waitForTimeout(380);
   const done=await page.evaluate(()=>window.MWPCinematicBusy===false);if(done)break;
 }
 console.log('errors',errors);
 await browser.close();
})();
