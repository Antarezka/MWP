const {launch}=require('./mock');
const assets=process.argv[2];
const T=(ok,name)=>{console.log((ok?'PASS':'FAIL')+' - '+name);if(!ok)process.exitCode=1};
(async()=>{
 const {browser,page,errors}=await launch(assets,{viewport:{width:393,height:852},dsf:2});
 await page.waitForTimeout(800);
 await page.evaluate(()=>window.MWPEnterHomepage());await page.waitForTimeout(1800);
 const cur=()=>page.evaluate(()=>[...document.querySelectorAll('.mwp-sc-dot')].findIndex(d=>d.classList.contains('on')));
 const box=await page.evaluate(()=>{const r=document.getElementById('mwp-sc-viewport').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}});
 console.log('banner box',JSON.stringify(box));
 await page.screenshot({path:'s-home-1.png'});
 T(await cur()===0,'starts on banner 1');
 const seen=[];for(let i=0;i<26;i++){const c=await cur();if(seen[seen.length-1]!==c)seen.push(c);await page.waitForTimeout(500)}
 T(seen.slice(0,4).join('')==='1010'||seen.slice(0,4).join('')==='0101'||seen.length>=3,'auto-advances and loops endlessly through banners: '+seen.join('>'));
 await page.screenshot({path:'s-home-2.png'});
 await page.click('.mwp-sc-dot:nth-child(1)');await page.waitForTimeout(900);
 const y=box.y+box.h/2;
 // drag left (mouse => pointer events)
 await page.mouse.move(box.x+box.w*.8,y);await page.mouse.down();
 for(let i=1;i<=8;i++){await page.mouse.move(box.x+box.w*.8-i*box.w*.07,y);await page.waitForTimeout(16)}
 const mid=await page.evaluate(()=>[...document.querySelectorAll('.mwp-sc-slide')].map(s=>s.style.transform));
 await page.screenshot({path:'s-drag.png'});
 await page.mouse.up();await page.waitForTimeout(900);
 T(await cur()===1,'drag-left snaps to next banner; mid-drag transforms: '+mid.slice(0,2).join(' | '));
 // drag right twice => wraps backwards
 for(let k=0;k<2;k++){await page.mouse.move(box.x+box.w*.2,y);await page.mouse.down();for(let i=1;i<=8;i++){await page.mouse.move(box.x+box.w*.2+i*box.w*.08,y);await page.waitForTimeout(16)}await page.mouse.up();await page.waitForTimeout(900)}
 T(await cur()===1,'two drags right wrap backwards through the loop');
 // dots
 await page.click('.mwp-sc-dot:nth-child(1)');await page.waitForTimeout(900);
 T(await cur()===0,'dot 1 jumps to banner 1');
 // pause while viewer is open; tap opens viewer
 await page.mouse.click(box.x+box.w*.3,y);await page.waitForTimeout(700);
 T(await page.evaluate(()=>document.getElementById('mwp-sc-viewer').classList.contains('active')),'tap opens full-size viewer');
 const vw=await page.evaluate(()=>{const s=document.getElementById('mwp-sc-scroll');return {sw:s.scrollWidth,cw:s.clientWidth,sl:s.scrollLeft}});
 T(vw.sw>vw.cw&&vw.sl>0,'viewer is horizontally pannable and starts at the right: '+JSON.stringify(vw));
 await page.screenshot({path:'s-viewer.png'});
 const back=await page.evaluate(()=>window.MWPHandleBack());
 await page.waitForTimeout(300);
 T(back===true&&!(await page.evaluate(()=>document.getElementById('mwp-sc-viewer').classList.contains('active'))),'Android Back closes the viewer first');
 // Back handling through the stack
 await page.evaluate(()=>document.querySelector('.mwp-jh-nav[data-home-entry="settings"]').click());await page.waitForTimeout(600);
 T(await page.evaluate(()=>window.MWPHandleBack())===true&&await page.evaluate(()=>document.getElementById('homepage-flow').classList.contains('active')),'Back from Settings returns to Homepage');
 T(await page.evaluate(()=>window.MWPHandleBack())===false,'Back on Homepage falls through (app may close)');
 await page.evaluate(()=>document.querySelector('.mwp-jh-tile[data-home-entry="game"]').click());await page.waitForTimeout(3000);
 await page.evaluate(()=>document.querySelector('[data-game-gate-page="login"]').click());await page.waitForTimeout(600);
 await page.evaluate(()=>window.MWPHandleBack());await page.waitForTimeout(700);
 T(await page.evaluate(()=>!!document.querySelector('[data-game-gate-page="login"]')&&document.getElementById('merz-game-gate').classList.contains('active')),'Back inside game gate panel returns to gate start');
 await page.evaluate(()=>window.MWPHandleBack());await page.waitForTimeout(1600);
 T(await page.evaluate(()=>document.getElementById('homepage-flow').classList.contains('active')),'second Back leaves gate to Homepage');
 // touch targets on Homepage
 const small=await page.evaluate(()=>[...document.querySelectorAll('#homepage-flow button')].filter(b=>b.offsetParent&&getComputedStyle(b).display!=='none').map(b=>{const r=b.getBoundingClientRect();return {t:(b.className.split(' ')[0]||b.id)+':'+(b.textContent||'').trim().slice(0,12),w:Math.round(r.width),h:Math.round(r.height)}}).filter(x=>x.w<44||x.h<44));
 console.log('homepage targets under 44pt:',JSON.stringify(small));
 console.log('errors',errors);
 await browser.close();
})();
