const {launch}=require('./mock');
(async()=>{
 const {browser,page,errors}=await launch(process.argv[2],{viewport:{width:393,height:852},dsf:3});
 await page.waitForTimeout(800);
 for(let i=0;i<9;i++){
   await page.evaluate(i=>{document.querySelector('.gate')?.classList.add('is-loading');MWPLoader.show({rate:9});MWPLoader.set((i+.5)/9)},i);
   await page.waitForTimeout(2000);
   await page.screenshot({path:'hz-'+i+'.png'});
   await page.evaluate(()=>MWPLoader.hide(true));
 }
 console.log('errors',errors.join('|'));await browser.close();
})();
