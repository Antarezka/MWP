const {launch}=require('./mock');
const assets=process.argv[2];let failed=0;
const check=(n,ok,x='')=>{console.log((ok?'PASS ':'FAIL ')+n+(x?'  '+x:''));if(!ok)failed++};
(async()=>{
 const {browser,page,errors}=await launch(assets,{dsf:1});
 await page.waitForTimeout(500);
 await page.evaluate(()=>{window.MWPActivePlayerId='tester01';window.MWPEnterHomepage()});
 await page.waitForTimeout(1600);
 const tile='.mwp-jh-tile[data-home-entry="community"]';
 const box=await page.locator(tile).boundingBox();
 const cx=box.x+box.width/2,cy=box.y+box.height/2;
 const state=()=>page.evaluate(s=>{const e=document.querySelector(s);return {p:e.classList.contains('is-pressed'),t:getComputedStyle(e).transform,f:getComputedStyle(e).filter}},tile);
 const open=()=>page.evaluate(()=>document.getElementById('mwp-placeholder').classList.contains('active'));
 // 1. pressed state appears on touch-down, before release
 await page.mouse.move(cx,cy);await page.mouse.down();await page.waitForTimeout(160);
 let st=await state();check('pressed state on touch-down',st.p);check('surface compresses',st.t!=='none',st.t);check('brightness shifts',/brightness/.test(st.f),st.f);
 check('no navigation yet at touch-down',!await open());
 await page.mouse.up();await page.waitForTimeout(700);
 check('release activates',await open());
 st=await state();check('pressed state cleared after release',!st.p);
 await page.tap('#mwp-placeholder-back');await page.waitForTimeout(500);
 // 2. slide off before release cancels
 await page.mouse.move(cx,cy);await page.mouse.down();await page.waitForTimeout(120);
 await page.mouse.move(cx,cy-120,{steps:6});await page.waitForTimeout(160);
 st=await state();check('sliding outside releases the press',!st.p);
 await page.mouse.up();await page.waitForTimeout(500);
 check('slide-off does not activate',!await open());
 // 3. pointer returns inside but was cancelled: still no activation
 await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx,cy-120,{steps:4});await page.mouse.move(cx,cy,{steps:4});await page.mouse.up();await page.waitForTimeout(500);
 check('returning after leaving stays cancelled',!await open());
 // 4. a normal tap afterwards works (mute does not stick)
 await page.waitForTimeout(500);await page.tap(tile);await page.waitForTimeout(600);
 check('normal tap works afterwards',await open());
 await page.tap('#mwp-placeholder-back');await page.waitForTimeout(500);
 // 5. dock nav + keyboard activation unaffected
 await page.focus('.mwp-jh-nav[data-home-entry="grimoire"]');await page.keyboard.press('Enter');await page.waitForTimeout(600);
 check('keyboard activation unaffected',await open());
 check('no JavaScript errors',!errors.length,errors.join('|'));
 await browser.close();console.log(failed?failed+' FAILED':'ALL PASSED');
})().catch(e=>{console.error(e);process.exit(1)});
