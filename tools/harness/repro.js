const {launch}=require('./mock');
const assets=process.argv[2];
(async()=>{
  const {browser,page,errors}=await launch(assets);
  await page.waitForTimeout(600);
  console.log('load errors:',errors);
  await page.fill('#account-id','tester01');
  await page.tap('#continue');
  await page.waitForFunction(()=>document.getElementById('next-flow').classList.contains('active'),null,{timeout:40000});
  console.log('floating control shown');
  await page.waitForTimeout(1500);
  const frame=page.frames().find(f=>f.url().endsWith('floating-control.html'));
  await frame.locator('[data-action="homepage"]').tap();
  await page.waitForFunction(()=>document.getElementById('homepage-flow').classList.contains('active'),null,{timeout:10000});
  await page.waitForTimeout(2200);
  const probe=await page.evaluate(()=>{
    const out={visibleViews:[],buttons:[]};
    for(const el of document.body.querySelectorAll('*')){const s=getComputedStyle(el);if(s.position==='fixed'&&s.display!=='none'&&s.visibility!=='hidden'){const r=el.getBoundingClientRect();if(r.width>=innerWidth*.9&&r.height>=innerHeight*.5)out.visibleViews.push(`${el.tagName}#${el.id}.${el.className?.baseVal??el.className} z=${s.zIndex} pe=${s.pointerEvents} op=${s.opacity}`)}}
    for(const b of document.querySelectorAll('#homepage-flow [data-home-entry]')){const r=b.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;const t=document.elementFromPoint(x,y);out.buttons.push({key:b.dataset.homeEntry,cls:b.className.split(' ')[0]+' '+(b.className.split(' ')[1]||''),x:Math.round(x),y:Math.round(y),w:Math.round(r.width),h:Math.round(r.height),hit:t?(t.closest('[data-home-entry]')===b?'SELF':`${t.tagName}#${t.id}.${t.className?.baseVal??t.className}`):null})}
    return out;
  });
  console.log(JSON.stringify(probe,null,1));
  await page.screenshot({path:'home.png'});
  const n=await page.locator('#homepage-flow [data-home-entry]').count();
  for(let i=0;i<n;i++){
    await page.evaluate(()=>window.MWPEnterHomepage());
    await page.waitForTimeout(1600);
    const b=page.locator('#homepage-flow [data-home-entry]').nth(i);
    const box=await b.boundingBox();
    if(!box){console.log(i,await b.getAttribute('data-home-entry'),'hidden for this role (dev-only) - skipped');continue}
    await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
    await page.waitForTimeout(700);
    const st=await page.evaluate(()=>({active:['homepage-flow','merz-game-gate','mwp-settings','mwp-profile-flow','mwp-placeholder','next-flow','cinematic-overlay','auth-error'].filter(id=>document.getElementById(id)?.classList.contains('active')),toast:document.querySelector('#mwp-jh-toast.show')?.textContent||''}));
    console.log(i,await b.getAttribute('data-home-entry'),JSON.stringify(st));
  }
  console.log('errors:',errors);
  console.log(await page.evaluate(()=>window.__calls.filter(c=>c.n!=='checkPlayerInternet').map(c=>`${c.t} ${c.n} ${JSON.stringify(c.a)}`).join('\n')));
  await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
