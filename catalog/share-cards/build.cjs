// Builds the category share cards: node catalog/share-cards/build.cjs [id ...]
// Writes 2400x1260 PNGs to out/ (ignored by git). Save them as 1200x630 JPEGs in public/share under a NEW file name.
// cards.json: word + products as [cut-out, x, height, layer] on a 1200x630 stage; sizes.json: pixel size of each cut-out. Option g:1 adds the glow of a lit product.
const fs=require('fs'),cp=require('child_process'),path=require('path');
const C=JSON.parse(fs.readFileSync(__dirname+'/cards.json')); const S=JSON.parse(fs.readFileSync(__dirname+'/sizes.json')); const FLOOR=572;
const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe'; fs.mkdirSync(__dirname+'/out',{recursive:true});
const only=process.argv.slice(2);
const jobs=Object.entries(C).filter(([k])=>!only.length||only.includes(k)).map(([id,c])=>{
 const its=c.items.map(([k,x,h,z,o={}])=>{const w=Math.round(h*S[k][0]/S[k][1]); const y=FLOOR+(o.dy||0); const lift=o.lift||0;
  const glow=o.g?`<div class="gl" style="left:${x-w*.22}px;top:${y-h*1.5}px;width:${w*1.44}px;height:${h*2}px"></div><div class="gf" style="left:${x-w*.1}px;top:${y-14}px;width:${w*1.2}px"></div>`:'';
  return glow+`<div class="sh" style="left:${x-w*.04}px;top:${y-15}px;width:${w*1.08}px;z-index:${z}"></div><div class="sh2" style="left:${x+w*.08}px;top:${y-7}px;width:${w*.84}px;z-index:${z}"></div>
  <img class="rf" src="cutouts/${k}.webp" style="left:${x}px;top:${y-4}px;width:${w}px;height:${h}px;z-index:${z}"><img class="it" src="cutouts/${k}.webp" style="left:${x}px;top:${y-h-lift}px;width:${w}px;height:${h}px;z-index:${z+10};${o.f?`filter:${o.f};`:''}${o.r?`transform:rotate(${o.r}deg);`:''}">`}).join('\n');
 const html=`<!doctype html><meta charset=utf8><style>
 @font-face{font-family:Geist;src:url(geist.woff2);font-weight:100 900}@font-face{font-family:Anton;src:url(anton.woff2)}
 *{margin:0;box-sizing:border-box}body{width:1200px;height:630px;overflow:hidden;position:relative;background:#0b0a0a;font-family:Geist}
 .bg{position:absolute;inset:0;background:radial-gradient(720px 400px at 50% 66%,rgba(255,139,100,.30),rgba(190,82,40,.13) 48%,transparent 78%),linear-gradient(#0d0c0c,#141110 70%,#0f0d0c)}
 .fl{position:absolute;left:0;right:0;top:500px;bottom:0;background:radial-gradient(640px 74px at 50% 62%,rgba(255,170,128,.20),transparent 75%),linear-gradient(rgba(8,7,7,0),rgba(8,7,7,.55))}
 .top{position:absolute;left:56px;right:56px;top:30px;display:flex;align-items:center;justify-content:space-between;color:#f4ece4;font-size:25px;font-weight:600;letter-spacing:-.01em}
 .top span{display:flex;align-items:center;gap:12px}.top img{height:40px}.top b{font-weight:500;color:#c9beb4;font-size:23px}
 .w{position:absolute;left:0;right:0;top:92px;text-align:center;font:400 200px/1 Anton;text-transform:uppercase;letter-spacing:.01em;white-space:nowrap}
 .w i{font-style:normal;display:inline-block;background:linear-gradient(#fff3e8 8%,#ffb48f 52%,#d8602f 92%);-webkit-background-clip:text;color:transparent}
 .it,.rf,.sh,.sh2{position:absolute}.rf{transform:scaleY(-1);opacity:.13;filter:blur(2px);-webkit-mask:linear-gradient(transparent 80%,#000)}
 .gl,.gf{position:absolute;mix-blend-mode:screen}.gl{z-index:1;background:radial-gradient(closest-side,rgba(255,48,40,.62),rgba(255,40,34,.26) 55%,transparent)}.gf{z-index:9;height:52px;background:radial-gradient(closest-side,rgba(255,70,58,.60),transparent);filter:blur(5px)}
 .sh{height:34px;background:radial-gradient(closest-side,rgba(0,0,0,.72),transparent);filter:blur(5px)}.sh2{height:15px;background:radial-gradient(closest-side,rgba(0,0,0,.95),transparent);filter:blur(2px)}
 </style><div class=bg></div><div class=w style="letter-spacing:${c.ls||.01}em"><i>${c.word.replace('&','&amp;')}</i></div><div class=fl></div>
 <div class=top><span><img src=logo.png>Creative Dimensions</span><b>3D printed in Lebanon</b></div>${its}
 <script>document.fonts.load('200px Anton').then(()=>{const w=document.querySelector('.w'),i=w.firstChild;const f=Math.min(${c.max||300},200*1090/i.offsetWidth);w.style.fontSize=f+'px';w.style.top=(${c.top||88}+(300-f)*.32)+'px'})</script>`;
 fs.writeFileSync(`${__dirname}/${id}.html`,html);
 return new Promise(r=>cp.execFile(chrome,['--headless=new','--hide-scrollbars','--allow-file-access-from-files',`--user-data-dir=${__dirname}/prof-${id}`,'--force-device-scale-factor=2','--window-size=1200,630','--virtual-time-budget=4000',`--screenshot=${__dirname}/out/${id}.png`,'file:///'+(__dirname+`/${id}.html`).replace(/\\/g,'/')],{timeout:50000},e=>r([id,e?String(e).slice(0,200):'ok'])));
});
Promise.all(jobs).then(r=>console.log(JSON.stringify(r)));
