// Screenshots the game main menu at several phone/tablet sizes (full-bleed check).  node menu-shots.js <assets> [outdir]
const {launch}=require('./mock');const assets=process.argv[2],out=process.argv[3]||'.';
const SIZES=process.env.ONLY?[process.env.ONLY.split('x').map(Number)]:[[393,852],[412,915],[360,800],[360,640],[412,732],[600,960]];
const gameFrame=page=>page.frames().find(f=>f.url().includes('/game/index.html'));
(async()=>{
 for(const [w,h] of SIZES){
  const {browser,page,errors}=await launch(assets,{viewport:{width:w,height:h},dsf:+(process.env.DSF||1)});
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
  await f.waitForSelector('.gmm',{timeout:90000});await page.waitForTimeout(1200);
  await page.screenshot({path:`${out}/menu-${w}x${h}${process.env.DSF?'@'+process.env.DSF+'x':''}.png`});
  console.log(`${w}x${h}`,await f.evaluate(()=>{const b=document.querySelector('.gmm-box');return `k=${b.style.getPropertyValue('--k')} g=${b.style.getPropertyValue('--g')} gx=${b.style.getPropertyValue('--gx')} jaw-canvas=${document.querySelector('canvas.gmm-bg')?.dataset.px||'none'}`}),errors.length?errors.slice(0,3):'no errors');
  await browser.close();
 }
})();
