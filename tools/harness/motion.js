const {launch}=require('./mock');
const assets=process.argv[2];
(async()=>{
 for(const rm of ['no-preference','reduce']){
  const {browser,page,errors}=await launch(assets,{reducedMotion:rm});
  const shot=async n=>page.screenshot({path:`m-${rm}-${n}.png`});
  await page.waitForTimeout(1500);await shot('login-a');await page.waitForTimeout(3000);await shot('login-b');
  await page.evaluate(()=>window.MWPEnterHomepage());await page.waitForTimeout(1800);await shot('home-a');await page.waitForTimeout(3000);await shot('home-b');
  await page.evaluate(()=>document.querySelector('.mwp-jh-tile[data-home-entry="game"]').click());await page.waitForTimeout(3000);await shot('gate-a');await page.waitForTimeout(1300);await shot('gate-b');
  console.log(rm,errors.length?errors:'no errors');
  await browser.close();
 }
})();
