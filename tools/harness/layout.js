const {launch}=require('./mock');
const assets=process.argv[2];
(async()=>{
 for(const role of ['player','developer']){
  const {browser,page,errors}=await launch(assets,{dsf:2});
  await page.waitForTimeout(500);
  await page.evaluate(r=>{window.MWPActivePlayerId='tester01';window.MWPEnterHomepage();window.MWPSetSession&&window.MWPSetSession(r,'tester01')},role);
  await page.waitForTimeout(1600);
  await page.screenshot({path:'lay-'+role+'.png'});
  const m=await page.evaluate(()=>{const q=s=>[...document.querySelectorAll(s)].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height),getComputedStyle(e).display]});return {tiles:q('.mwp-jh-row .mwp-jh-tile'),show:q('.mwp-showcase'),grid:q('.mwp-jh-grid'),vh:innerHeight,vw:innerWidth}});
  console.log(role,JSON.stringify(m),errors.join('|'));
  await browser.close();
 }
})();
