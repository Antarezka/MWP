const {launch}=require('./mock');
(async()=>{
 const {browser,page,errors}=await launch(process.argv[2],{viewport:{width:393,height:852}});
 await page.waitForTimeout(900);
 await page.fill('#account-id','Hana');const t0=Date.now();await page.click('#continue');
 await page.waitForFunction(()=>document.getElementById('mwp-loader').classList.contains('on'));console.log('loader on',Date.now()-t0);
 await page.waitForFunction(()=>document.getElementById('ml-pct').textContent==='100',null,{timeout:60000});console.log('100% at',Date.now()-t0);
 await page.waitForTimeout(700);await page.screenshot({path:'load-flare.png'});
 await page.waitForFunction(()=>document.getElementById('mwp-loader').classList.contains('out'),null,{timeout:8000});console.log('collapse starts',Date.now()-t0);
 await page.waitForFunction(()=>document.getElementById('next-flow').classList.contains('active'),null,{timeout:70000});console.log('next-flow',Date.now()-t0);
 console.log('loader final class:',await page.evaluate(()=>document.getElementById('mwp-loader').className),'errors',errors.join('|'));
 await browser.close();
})();
