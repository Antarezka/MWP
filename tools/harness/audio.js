const {launch}=require('./mock');
const assets=process.argv[2];
let failed=0;
const check=(name,ok,extra='')=>{console.log((ok?'PASS ':'FAIL ')+name+(extra?'  '+extra:''));if(!ok)failed++};
const audioCalls=page=>page.evaluate(()=>window.__calls.filter(c=>/Audio|Sfx/.test(c.n)&&c.n!=='requestAudioSnapshot'));
async function watchLoading(page){await page.evaluate(()=>{new MutationObserver(()=>{if(document.getElementById('login-panel').classList.contains('is-loading')&&!window.__loadingAt)window.__loadingAt=Math.round(performance.now())}).observe(document.getElementById('login-panel'),{attributes:true})})}
async function player(cfg){const r=await launch(assets,{cfg});await r.page.waitForTimeout(500);await watchLoading(r.page);await r.page.fill('#account-id','tester01');await r.page.tap('#continue');return r}
async function dev(cfg){const r=await launch(assets,{cfg});await r.page.waitForTimeout(500);await watchLoading(r.page);
  // flip the login card to Developer
  const b=await r.page.locator('#card-stage').boundingBox();
  await r.page.mouse.move(b.x+b.width*.8,b.y+b.height/2);await r.page.mouse.down();await r.page.mouse.move(b.x+b.width*.2,b.y+b.height/2,{steps:8});await r.page.mouse.up();
  await r.page.waitForTimeout(900);
  await r.page.fill('#account-id','devuser');await r.page.fill('#account-password','pw-for-test');await r.page.tap('#continue');return r}
(async()=>{
 // success paths: music + SFX at the moment loading starts
 for(const [label,fn] of [['player',player],['developer',dev]]){
  const {browser,page,errors}=await fn({loginCode:'OK'});
  await page.waitForTimeout(1500);
  const c=await audioCalls(page),at=await page.evaluate(()=>window.__loadingAt);
  const start=c.find(x=>x.n==='startAudioPlayback'),needle=c.find(x=>x.a[0]==='needle'),place=c.find(x=>x.a[0]==='placement');
  check(`${label} correct login starts BGM + needle SFX with loading`,!!start&&!!needle&&Math.abs(start.t-at)<120&&Math.abs(needle.t-at)<120,`loading=${at} needle=${needle?.t} bgm=${start?.t} placement=${place?.t}`);
  check(`${label} placement SFX follows confirmed playback`,!!place&&place.t-at<800);
  check(`${label} no pause during good login, no JS errors`,!c.some(x=>x.n==='pauseAudioPlayback')&&!errors.length,errors.join('|'));
  await browser.close();
 }
 // failures: silent
 for(const [label,fn,code] of [['player wrong ID',player,'PLAYER_ID_NOT_FOUND'],['player offline',player,'NO_INTERNET'],['player auth error',player,'AUTH_ERROR'],['developer wrong password',dev,'AUTH_FAILED']]){
  const {browser,page,errors}=await fn({loginCode:code});
  await page.waitForTimeout(code==='PLAYER_ID_NOT_FOUND'?9000:1500);
  const c=await audioCalls(page);
  check(`${label}: nothing played`,c.length===0&&!errors.length,JSON.stringify(c)+errors.join('|'));
  await browser.close();
 }
 // internet drops while loading, then a successful retry
 {
  const {browser,page,errors}=await player({loginCode:'OK'});
  await page.waitForTimeout(1500);
  await page.evaluate(()=>window.__cfg.netCode='NO_INTERNET');
  await page.waitForFunction(()=>document.getElementById('auth-error').classList.contains('active'),null,{timeout:15000});
  await page.waitForTimeout(600);
  let c=await audioCalls(page);
  const last=c.filter(x=>/startAudio|pauseAudio/.test(x.n)).at(-1);
  check('drop during loading: music is stopped',last?.n==='pauseAudioPlayback',JSON.stringify(c.map(x=>x.n+':'+x.a[0])));
  const n=c.length;
  await page.evaluate(()=>window.__cfg.netCode='OK');
  await page.waitForTimeout(4200);
  await page.tap('#auth-error-close');await page.waitForTimeout(300);
  await page.tap('#continue');await page.waitForTimeout(1500);
  c=(await audioCalls(page)).slice(n);
  check('retry after failure starts music + SFX again',c.some(x=>x.n==='startAudioPlayback')&&c.some(x=>x.a[0]==='needle')&&!c.some(x=>x.n==='pauseAudioPlayback')&&!errors.length,JSON.stringify(c.map(x=>x.n+':'+x.a[0]))+errors.join('|'));
  await browser.close();
 }
 // race: native service starts late and ignores the first pause
 {
  const {browser,page}=await player({loginCode:'OK',netCode:'NO_INTERNET'});
  await page.waitForFunction(()=>document.getElementById('auth-error').classList.contains('active'),null,{timeout:15000});
  const n=(await audioCalls(page)).length;
  await page.evaluate(()=>window.MWPAudioPlayerState({index:0,playing:false,preparing:true}));
  const c=(await audioCalls(page)).slice(n);
  check('late native start after a failed login is paused again',c.some(x=>x.n==='pauseAudioPlayback')&&!c.some(x=>x.a[0]==='placement'),JSON.stringify(c.map(x=>x.n+':'+x.a[0])));
  await browser.close();
 }
 console.log(failed?failed+' FAILED':'ALL PASSED');process.exit(failed?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
