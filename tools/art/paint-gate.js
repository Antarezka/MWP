// Procedurally paints the original ink-wash layers behind the MWP login gate.
// Run from anywhere:  node tools/art/paint-gate.js
// Output: android/app/src/main/assets/mwp-gate-*.webp  (+ layer boxes printed as JSON)
const fs=require('fs'),path=require('path');
const {chromium}=require('playwright');
const OUT=path.resolve(__dirname,'../../android/app/src/main/assets');

function painter(){
 const S=1.5;                       // output pixels per 432x768 design unit
 const rng=seed=>()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 const hash=(x,y,s)=>{let h=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)+Math.imul(s|0,1274126177)|0;h=Math.imul(h^h>>>13,1103515245);return((h^h>>>16)>>>0)/4294967296};
 const fade=t=>t*t*t*(t*(t*6-15)+10),lerp=(a,b,t)=>a+(b-a)*t;
 function noise(x,y,s,px){const xi=Math.floor(x),yi=Math.floor(y),xf=fade(x-xi),yf=fade(y-yi);const w=v=>px?((v%px)+px)%px:v;
  return lerp(lerp(hash(w(xi),yi,s),hash(w(xi+1),yi,s),xf),lerp(hash(w(xi),yi+1,s),hash(w(xi+1),yi+1,s),xf),yf)}
 function fbm(x,y,s,oct=5,px=0){let v=0,a=.5,f=1,n=0;for(let i=0;i<oct;i++){v+=a*noise(x*f,y*f,s+i*17,px?px*f:0);n+=a;a*=.52;f*=2}return v/n}
 const smooth=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)};
 const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.round(w);c.height=Math.round(h);return c};
 const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
 function ramp(stops,y){if(y<=stops[0][0])return rgb(stops[0][1]);for(let i=1;i<stops.length;i++)if(y<=stops[i][0]){const t=(y-stops[i-1][0])/(stops[i][0]-stops[i-1][0]),a=rgb(stops[i-1][1]),b=rgb(stops[i][1]);return a.map((v,k)=>lerp(v,b[k],t))}return rgb(stops[stops.length-1][1])}
 const out={};
 const save=(name,c,box,q=.86)=>{out[name]={data:c.toDataURL('image/webp',q),box}};

 // ---------- sky: heavy overcast with a veiled moon ----------
 (()=>{
  const B={x:-130,y:-230,w:692,h:1230},k=1.0,c=canvas(B.w*k,B.h*k),g=c.getContext('2d'),im=g.createImageData(c.width,c.height),d=im.data;
  const stops=[[-230,'#4a5157'],[-20,'#737b82'],[70,'#a8afb4'],[170,'#dfe3e5'],[300,'#cbd0d3'],[430,'#e1e4e6'],[620,'#c3c9cc'],[800,'#9aa1a6'],[1000,'#5d646a']];
  for(let py=0;py<c.height;py++){const y=B.y+py/k;const base=ramp(stops,y);
   for(let px=0;px<c.width;px++){const x=B.x+px/k;
    const wx=fbm(x/150,y/120,3,4)*90,wy=fbm(x/130,y/110,9,4)*70;
    const n=fbm((x+wx)/170,(y+wy)/66,21,6),m=fbm((x-wy)/74,(y+wx)/34,41,5);
    const heavy=1-smooth(40,330,y)*.55;
    let v=(smooth(.34,.72,n)-.5)*52*heavy+(m-.5)*24+(hash(px,py,77)-.5)*5;
    const dx=x-216,dy=y-126,r=Math.hypot(dx,dy);
    const halo=Math.exp(-r*r/(2*92*92))*46, disc=1-smooth(52,58,r);
    const veil=smooth(.42,.7,fbm((x+wx*.5)/95,(y)/22,61,5));
    const i=(py*c.width+px)*4;
    for(let ch=0;ch<3;ch++){let col=base[ch]+v+halo;col=lerp(col,[248,248,245][ch]-fbm(x/23,y/23,5,4)*26,disc*(1-veil*.78));d[i+ch]=col}
    d[i+3]=255}}
  g.putImageData(im,0,0);save('sky',c,B,.8);
 })();

 // ---------- ink ridges that dissolve into mist ----------
 function crestFn(pts,seed,jag){
  const ys=x=>{if(x<=pts[0][0])return pts[0][1];const n=pts.length;if(x>=pts[n-1][0])return pts[n-1][1];let i=0;while(x>pts[i+1][0])i++;
   const p0=pts[Math.max(0,i-1)],p1=pts[i],p2=pts[i+1],p3=pts[Math.min(n-1,i+2)],t=(x-p1[0])/(p2[0]-p1[0]);
   const t2=t*t,t3=t2*t;return .5*((2*p1[1])+(-p0[1]+p2[1])*t+(2*p0[1]-5*p1[1]+4*p2[1]-p3[1])*t2+(-p0[1]+3*p1[1]-3*p2[1]+p3[1])*t3)};
  return x=>ys(x)+(fbm(x/34,.5,seed,5)-.5)*jag+(fbm(x/7,.5,seed+3,3)-.5)*jag*.28;
 }
 function pine(g,x,y,h,r){ // tiny distant pine made of stacked ink dabs
  g.fillRect(x-h*.035,y-h*.75,h*.07,h*.9);
  const tiers=4+Math.floor(r()*3);
  for(let i=0;i<tiers;i++){const t=i/tiers,w=h*(.5-.38*t)*(0.75+r()*.5),yy=y-h*(.16+t*.82);
   g.beginPath();g.ellipse(x+(r()-.5)*h*.14,yy,w,h*.075*(.8+r()*.6),(r()-.5)*.35,0,7);g.fill()}
 }
 function ridge(name,o){
  const B=o.box,c=canvas(B.w*S,B.h*S),g=c.getContext('2d'),r=rng(o.seed),crest=crestFn(o.pts,o.seed,o.jag);
  g.setTransform(S,0,0,S,-B.x*S,-B.y*S);
  g.fillStyle='#000';g.beginPath();g.moveTo(B.x,B.y+B.h);for(let x=B.x;x<=B.x+B.w;x+=1.2)g.lineTo(x,crest(x));g.lineTo(B.x+B.w,B.y+B.h);g.closePath();g.fill();
  for(let x=B.x;x<B.x+B.w;x+=o.treeStep*(.4+r())){const clump=fbm(x/46,2.2,o.seed+8,3);if(clump<o.treeGate)continue;
   pine(g,x,crest(x)+o.tree*.28,o.tree*(.35+r()*.9)*(clump+.35),r)}
  const mask=g.getImageData(0,0,c.width,c.height),d=mask.data;
  const slope=[];for(let px=0;px<c.width;px++){const x=B.x+px/S;slope.push(crest(x))}
  const top=rgb(o.top),low=rgb(o.low),lit=rgb(o.lit);
  for(let py=0;py<c.height;py++){const y=B.y+py/S;
   for(let px=0;px<c.width;px++){const i=(py*c.width+px)*4;const a=d[i+3];if(!a)continue;const x=B.x+px/S,dep=y-slope[px];
    const w=fbm(x/60,y/60,o.seed+30,4)*60;
    const face=fbm((x+y*.62+w)/15,(y-x*.35)/52,o.seed+50,5);            // rock gullies running down-slope
    const patch=fbm((x+w)/40,(y+w*.6)/22,o.seed+70,5);
    const foliage=fbm(x/6.5,y/5,o.seed+90,4);
    const t=smooth(0,o.fade[1],dep);
    const hi=smooth(.54,.74,face)*smooth(4,26,dep)*(1-smooth(.5,.7,patch)*.7);
    const dk=smooth(.52,.68,patch)*smooth(.42,.62,foliage);
    for(let ch=0;ch<3;ch++){let col=lerp(top[ch],low[ch],t);col=lerp(col,lit[ch],hi*o.relief);col=lerp(col,top[ch]*.55,dk*.75);col+=(hash(px,py,o.seed)-.5)*9;d[i+ch]=col}
    const edge=fbm(x/38,y/24,o.seed+110,5);
    const dissolve=1-smooth(o.fade[0],o.fade[1],dep+(edge-.5)*o.erode);
    const floor=1-smooth(B.y+B.h-46,B.y+B.h-2,y+(edge-.5)*26);
    const sideL=o.softL?smooth(0,o.softL,x-B.x+(edge-.5)*34):1,sideR=o.softR?smooth(0,o.softR,B.x+B.w-x+(edge-.5)*34):1;
    d[i+3]=a*dissolve*floor*sideL*sideR*o.alpha}}
  g.setTransform(1,0,0,1,0,0);g.putImageData(mask,0,0);
  if(o.after){g.setTransform(S,0,0,S,-B.x*S,-B.y*S);o.after(g,crest,r)}
  save(name,c,B);
 }

 ridge('far',{seed:101,box:{x:-130,y:190,w:692,h:300},jag:20,
  pts:[[-130,292],[-70,262],[-34,276],[10,318],[52,330],[84,300],[104,308],[150,362],[205,372],[238,334],[262,342],[292,296],[318,258],[334,264],[352,305],[390,286],[420,238],[446,246],[480,300],[562,276]],
  top:'#7f878e',low:'#aeb5ba',lit:'#c3c9cd',relief:.55,alpha:.88,fade:[14,118],erode:74,tree:6,treeStep:5,treeGate:.5});

 ridge('peak',{seed:223,box:{x:-130,y:120,w:580,h:470},softR:90,jag:24,
  pts:[[-130,222],[-86,196],[-44,206],[-6,184],[26,180],[48,194],[60,226],[88,236],[118,276],[142,282],[170,322],[206,338],[240,376],[276,392],[318,432],[356,468],[430,520]],
  top:'#242a2f',low:'#6f787f',lit:'#8f989e',relief:.82,alpha:1,fade:[62,224],erode:128,tree:12,treeStep:4.2,treeGate:.34});

 function pagoda(g,x,y,s){
  g.save();g.translate(x,y);g.scale(s,s);g.fillStyle='#14181b';
  let w=17,h=0;g.fillRect(-13,-3,26,9);
  for(let i=0;i<4;i++){g.fillRect(-w*.46,h-12,w*.92,10);
   g.beginPath();g.moveTo(-w-3,h-14);g.quadraticCurveTo(-w*.62,h-12.5,-w*.5,h-18.5);g.lineTo(w*.5,h-18.5);g.quadraticCurveTo(w*.62,h-12.5,w+3,h-14);g.quadraticCurveTo(w*.6,h-10,0,h-10.5);g.quadraticCurveTo(-w*.6,h-10,-w-3,h-14);g.fill();
   g.fillStyle='#c9ced1';g.fillRect(-1.1,h-8.5,2.2,4);g.fillStyle='#14181b';h-=13;w*=.8}
  g.fillRect(-.8,h-17,1.6,12);g.beginPath();g.arc(0,h-11,2,0,7);g.fill();g.restore();
 }
 ridge('isle',{seed:347,box:{x:70,y:330,w:492,h:370},softL:96,jag:17,
  pts:[[90,590],[134,548],[168,512],[196,505],[222,470],[252,452],[270,430],[296,434],[316,456],[342,450],[368,468],[398,462],[428,486],[466,478],[510,508],[562,520]],
  top:'#1b2024',low:'#667077',lit:'#858f95',relief:.7,alpha:1,fade:[34,130],erode:92,tree:11,treeStep:3.4,treeGate:.3,
  after:(g,crest)=>pagoda(g,282,crest(282)+3,.92)});

 ridge('bank',{seed:419,box:{x:-130,y:440,w:440,h:320},softR:110,jag:13,
  pts:[[-130,538],[-88,520],[-40,527],[-4,507],[30,513],[58,538],[86,534],[112,560],[146,566],[184,598],[230,630],[290,690]],
  top:'#12161a',low:'#4b545b',lit:'#6d777e',relief:.62,alpha:1,fade:[30,112],erode:80,tree:13,treeStep:3.6,treeGate:.28});

 // ---------- foreground cliff and old ink pines ----------
 function needles(g,x,y,rx,r,col){
  g.strokeStyle=col;g.lineCap='round';
  for(let i=0;i<rx*5.4;i++){const px=x+(r()-.5)*rx*2,py=y+(r()-.5)*rx*.34+Math.pow((px-x)/rx,2)*rx*.18;
   const a=-Math.PI/2+(r()-.5)*2.5+(px-x)/rx*.5,len=3.5+r()*7;g.lineWidth=.45+r()*.75;g.globalAlpha=.55+r()*.45;
   g.beginPath();g.moveTo(px,py);g.lineTo(px+Math.cos(a)*len,py+Math.sin(a)*len);g.stroke()}
  g.globalAlpha=1;
 }
 function bough(g,pts,w,r,pads){
  g.strokeStyle='#0b0d0f';g.lineCap='round';g.lineJoin='round';
  for(let i=1;i<pts.length;i++){g.lineWidth=w*(1-(i-1)/pts.length*.82);g.beginPath();g.moveTo(...pts[i-1]);
   const mx=(pts[i-1][0]+pts[i][0])/2+(r()-.5)*9,my=(pts[i-1][1]+pts[i][1])/2+(r()-.5)*9;g.quadraticCurveTo(mx,my,...pts[i]);g.stroke()}
  for(const [px,py,rx] of pads){g.strokeStyle='#0b0d0f';g.lineWidth=1.2;g.beginPath();g.moveTo(px,py+7);g.quadraticCurveTo(px-3,py+3,px+rx*.4,py);g.stroke();
   needles(g,px,py,rx,r,'#0b0d0f');needles(g,px,py+3,rx*.72,r,'#181d20')}
 }
 (()=>{
  const B={x:-130,y:540,w:692,h:400},c=canvas(B.w*S,B.h*S),g=c.getContext('2d'),r=rng(777);
  const pts=[[-130,742],[-70,752],[-10,746],[44,757],[100,748],[152,752],[196,736],[238,726],[258,708],[278,700],[326,699],[346,707],[372,688],[398,690],[426,664],[462,656],[500,634],[562,640]];
  const crest=x=>{let i=0;if(x<=pts[0][0])return pts[0][1];while(i<pts.length-2&&x>pts[i+1][0])i++;const a=pts[i],b=pts[i+1],t=Math.min(1,(x-a[0])/(b[0]-a[0]));
   const flat=(x>270&&x<338)?.15:1;return lerp(a[1],b[1],t)+(fbm(x/13,.3,771,4)-.5)*13*flat};
  g.setTransform(S,0,0,S,-B.x*S,-B.y*S);
  g.fillStyle='#000';g.beginPath();g.moveTo(B.x,B.y+B.h);for(let x=B.x;x<=B.x+B.w;x+=1)g.lineTo(x,crest(x));g.lineTo(B.x+B.w,B.y+B.h);g.fill();
  const im=g.getImageData(0,0,c.width,c.height),d=im.data;
  for(let py=0;py<c.height;py++){const y=B.y+py/S;for(let px=0;px<c.width;px++){const i=(py*c.width+px)*4;if(!d[i+3])continue;const x=B.x+px/S,dep=y-crest(x);
   const w=fbm(x/50,y/50,801,4)*55,face=fbm((x-y*.8+w)/13,(y+x*.4)/46,803,5),patch=fbm((x+w)/30,y/17,805,5);
   const rim=(1-smooth(0,7,dep))*smooth(.4,.65,fbm(x/9,y/6,807,3));
   const v=8+smooth(.55,.76,face)*34*(1-smooth(20,150,dep))+(patch-.5)*13+rim*70+(hash(px,py,809)-.5)*7;
   d[i]=v;d[i+1]=v+2.5;d[i+2]=v+4.5}}
  g.setTransform(1,0,0,1,0,0);g.putImageData(im,0,0);g.setTransform(S,0,0,S,-B.x*S,-B.y*S);
  for(let x=B.x;x<B.x+B.w;x+=2.4){if(x>252&&x<352)continue;if(fbm(x/30,1.7,811,3)<.52)continue;g.strokeStyle='#0a0c0e';
   for(let k=0;k<5;k++){const bx=x+(r()-.5)*5,by=crest(bx)+2,a=-Math.PI/2+(r()-.5)*1.5,l=3+r()*8;g.lineWidth=.5+r()*.7;g.beginPath();g.moveTo(bx,by);g.quadraticCurveTo(bx+Math.cos(a)*l*.5,by+Math.sin(a)*l*.6,bx+Math.cos(a)*l+3,by+Math.sin(a)*l);g.stroke()}}
  // old pine leaning in from the left
  g.save();g.translate(34,0);
  bough(g,[[-34,792],[2,752],[10,716],[0,686],[18,662],[52,650]],11,r,[[54,648,25],[26,634,19]]);
  bough(g,[[10,716],[40,700],[70,704],[104,690]],5,r,[[104,688,27],[76,696,16]]);
  bough(g,[[0,686],[-30,664],[-62,668],[-96,650]],5,r,[[-92,648,30],[-52,660,22]]);
  bough(g,[[4,740],[38,734],[62,742]],3.5,r,[[66,740,20]]);
  g.restore();
  bough(g,[[-100,800],[-40,790],[2,780],[2,752],[-2,792]],12,r,[]);
  // small pine on the right shoulder of the cliff
  bough(g,[[428,668],[420,640],[432,620],[414,598],[392,590]],6,r,[[390,588,19],[430,612,16]]);
  bough(g,[[432,620],[458,606],[486,610]],3.5,r,[[488,608,24]]);
  save('cliff',c,B,.9);
 })();

 // ---------- seamless drifting cloud banks ----------
 function bank(name,seed,w,h,cells,o){
  const c=canvas(w,h),g=c.getContext('2d'),im=g.createImageData(w,h),d=im.data,cell=w/cells;
  const den=(px,py)=>{const x=px/cell,y=py/cell;
   const wx=(fbm(x,y*1.6,seed+5,4,cells)-.5)*o.warp,wy=(fbm(x,y*1.6,seed+9,4,cells)-.5)*o.warp;
   const n=fbm(x+wx,(y+wy)*o.sq,seed,6,cells),v=py/h;
   const env=Math.pow(Math.max(0,Math.sin(Math.PI*v)),o.env);
   return smooth(o.lo,o.hi,n*.72+env*.42-.14)*smooth(0,.2,v)*(1-smooth(.78,1,v))};
  const D=new Float32Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)D[y*w+x]=den(x,y);
  const dark=rgb(o.dark),light=rgb(o.light);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,v=D[y*w+x];
   const above=D[Math.max(0,y-9)*w+x],below=D[Math.min(h-1,y+14)*w+x];
   const lit=Math.min(1,Math.max(0,.62+(v-above)*1.5-(y/h-.45)*.75+(v-below)*.35));
   for(let ch=0;ch<3;ch++)d[i+ch]=lerp(dark[ch],light[ch],lit)+(hash(x,y,seed+99)-.5)*3;
   d[i+3]=v*255*o.alpha}
  g.putImageData(im,0,0);save(name,c,null,.8);
 }
 bank('cloud-a',911,900,360,6,{warp:1.5,sq:1.5,env:1.15,lo:.34,hi:.78,dark:'#aeb5ba',light:'#f7f8f8',alpha:.97});
 bank('cloud-b',1237,900,300,5,{warp:2.3,sq:2.5,env:1.5,lo:.42,hi:.82,dark:'#c3c9cd',light:'#ffffff',alpha:.86});
 return out;
}

(async()=>{
 const browser=await chromium.launch();
 const page=await browser.newPage();
 const out=await page.evaluate(`(${painter.toString()})()`);
 const boxes={};
 for(const [name,{data,box}] of Object.entries(out)){
  const buf=Buffer.from(data.split(',')[1],'base64');
  fs.writeFileSync(path.join(OUT,`mwp-gate-${name}.webp`),buf);
  boxes[name]=box;console.log(name,(buf.length/1024).toFixed(0)+'KB');
 }
 console.log(JSON.stringify(boxes));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
