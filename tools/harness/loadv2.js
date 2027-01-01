const {launch}=require('./mock');
(async()=>{
 const {browser,page,errors}=await launch(process.argv[2],{viewport:{width:393,height:852},dsf:1});
 page.on('pageerror',e=>console.log('PAGEERROR',e.message));
 await page.waitForTimeout(800);
 await page.evaluate(()=>{document.querySelector('.gate')?.classList.add('is-loading');MWPLoader.show({rate:.04,label:'Test'})});
 for(const t of [700,2200]){await page.waitForTimeout(t===700?700:1500);await page.screenshot({path:'lv2-walk-'+t+'.png'})}
 // taps: behind, front, sky
 const taps=[[50,430],[340,500],[200,220],[300,330],[90,300]];
 for(const [x,y] of taps){await page.mouse.click(x,y);await page.waitForTimeout(140)}
 await page.waitForTimeout(250);await page.screenshot({path:'lv2-tap-a.png'});
 await page.waitForTimeout(280);await page.screenshot({path:'lv2-tap-b.png'});
 console.log('hint gone',await page.evaluate(()=>document.getElementById('ml-hint').className));
 await page.evaluate(()=>MWPLoader.hide(true));
 // stage sweep
 const shots=[];
 for(let i=0;i<9;i++){
   await page.evaluate(i=>{MWPLoader.show({rate:9});MWPLoader.set((i+.5)/9)},i);
   await page.waitForTimeout(1900);
   const info=await page.evaluate(()=>({n:document.getElementById('ml-stage-name').textContent,no:document.getElementById('ml-stage-no').textContent,o:document.getElementById('ml-origin').textContent,p:document.getElementById('ml-pct').textContent}));
   console.log(JSON.stringify(info));
   await page.screenshot({path:'lv2-stage-'+i+'.png'});
   await page.evaluate(()=>MWPLoader.hide(true));
 }
 // finish flare
 await page.evaluate(()=>{MWPLoader.show({rate:9,minMs:300});window.__fin=0;MWPLoader.set(.9);setTimeout(()=>MWPLoader.finish('Ready').then(()=>window.__fin=performance.now()),700)});
 await page.waitForTimeout(1400);await page.screenshot({path:'lv2-flare.png'});
 await page.waitForFunction(()=>window.__fin>0,null,{timeout:6000}).catch(()=>console.log('finish never resolved'));
 console.log('finish resolved',await page.evaluate(()=>window.__fin>0));
 console.log('errors',errors.join('|'));
 await browser.close();
})();
