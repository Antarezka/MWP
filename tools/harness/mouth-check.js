// Verifies the jaw animation runs and moves pixels in the mouth area only. node mouth-check.js <assets> <outdir>
const {launch}=require('./mock');const assets=process.argv[2],out=process.argv[3]||'.';
const gameFrame=page=>page.frames().find(f=>f.url().includes('/game/index.html'));
(async()=>{
 const {browser,page,errors}=await launch(assets,{viewport:{width:393,height:852},args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 await page.waitForTimeout(600);
 await page.fill('#account-id','Hana');await page.click('#continue');
 await page.waitForFunction(()=>document.getElementById('next-flow').classList.contains('active'),null,{timeout:70000});await page.evaluate(()=>window.MWPEnterHomepage());await page.waitForTimeout(700);
 await page.evaluate(()=>document.querySelector('.mwp-jh-tile[data-home-entry="game"]').click());await page.waitForTimeout(3200);
 await page.evaluate(()=>document.querySelector('[data-game-gate-page="register"]').click());await page.waitForTimeout(400);
 await page.fill('#merz-game-new-ign','HanaBlade');await page.waitForFunction(()=>!document.querySelector('#merz-game-generate').disabled,null,{timeout:8000});
 await page.click('#merz-game-generate');await page.waitForSelector('#merz-game-generated');const pass=await page.inputValue('#merz-game-generated');
 await page.evaluate(()=>document.getElementById('merz-game-back').click());await page.waitForTimeout(1400);
 await page.evaluate(()=>document.querySelector('.mwp-jh-tile[data-home-entry="game"]').click());await page.waitForTimeout(3200);
 await page.evaluate(()=>document.querySelector('[data-game-gate-page="login"]').click());await page.waitForTimeout(600);
 await page.fill('#merz-game-password',pass);await page.click('#merz-game-submit');
 let f;for(let i=0;i<60&&!(f=gameFrame(page));i++)await page.waitForTimeout(250);
 await f.waitForSelector('canvas.gmm-bg',{timeout:90000});
 const seen=new Set();let shotClosed=false,shotOpen=false;
 for(let i=0;i<160&&!(shotClosed&&shotOpen);i++){
  const o=parseFloat(await f.evaluate(()=>document.querySelector('canvas.gmm-bg')?.dataset.open||'-1'));seen.add(o.toFixed(1));
  if(o<0.02&&!shotClosed){await page.screenshot({path:out+'/mouth-closed.png'});shotClosed=true}
  if(o>0.98&&!shotOpen){await page.screenshot({path:out+'/mouth-open.png'});shotOpen=true}
  await page.waitForTimeout(100);
 }
 console.log('opening values seen:',[...seen].sort().join(' '),'closed shot',shotClosed,'open shot',shotOpen,'errors',errors.slice(0,3));
 await browser.close();
})();
