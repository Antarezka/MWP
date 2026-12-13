// Offline checks for the game main-menu art: runtime assets are >= 2x originals and the jaw canvas plan (cover crop + device-pixel size) is exact.  node menu-art.js <assets>
const fs=require('fs'),path=require('path');const assets=path.resolve(process.argv[2]||'');const dir=path.join(assets,'game','game-art','menu');let bad=0;
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)bad++};
function webpSize(f){const b=fs.readFileSync(f);if(b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WEBP')return null;const t=b.toString('ascii',12,16);
 if(t==='VP8X')return[1+b.readUIntLE(24,3),1+b.readUIntLE(27,3)];
 if(t==='VP8L'){const v=b.readUInt32LE(21);return[1+(v&0x3fff),1+((v>>14)&0x3fff)]}
 if(t==='VP8 ')return[b.readUInt16LE(26)&0x3fff,b.readUInt16LE(28)&0x3fff];return null}
for(const [n,w,h] of [['bg',643,1329],['frame',941,1672],['logo',651,291]]){const s=webpSize(path.join(dir,n+'.webp'));ok(s&&s[0]>=2*w-2&&s[1]>=2*h-2,`${n}.webp is ${s&&s.join('x')} (>= 2x of the ${w}x${h} original)`)}
(async()=>{
 const {coverPlan,jawOpen}=await import(require('url').pathToFileURL(path.join(assets,'game','src','art','mouth.js')).href);
 // A51-like window 947x2259 device px showing the 1286x2658 wallpaper: tall window -> full height visible, sides cropped, never more pixels than texture.
 let p=coverPlan(947,2259,1286,2658);ok(Math.abs(p.sy-1)<1e-9&&p.sx<1&&p.sx>0.8,`tall window crops the sides (sx=${p.sx.toFixed(3)}, sy=1)`);
 ok(Math.abs(p.ox-(1-p.sx)*0.5)<1e-9&&p.oy===0,'object-position 50% 55%: horizontal centred, vertical offset 0 when full height shows');
 ok(p.w===947&&p.h===2259,`canvas is the real device-pixel size (${p.w}x${p.h})`);
 p=coverPlan(1000,1000,1286,2658);ok(Math.abs(p.sx-1)<1e-9&&Math.abs(p.sy-1286/2658)<1e-9&&Math.abs(p.oy-(1-p.sy)*0.55)<1e-9,'wide window crops top/bottom with the 55% anchor');
 p=coverPlan(4000,9000,1286,2658);ok(p.w<=1286&&p.h<=2658&&p.w*p.h<=4.6e6,`never renders more pixels than the texture has (${p.w}x${p.h})`);
 ok(jawOpen(0)===0&&jawOpen(9*.4)===1&&jawOpen(9*.9)===0,'jawOpen cycle: rest 0, hold 1, rest 0');
 console.log(bad?`${bad} FAILED`:'ALL PASSED');process.exit(bad?1:0);
})();
