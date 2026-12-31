// Cetak logo IB ke permukaan produk: homografi (bidang) / silinder, warna mengikuti terang-gelap beton.
const sharp=require('sharp');
const {join}=require('node:path');
const BR=join(__dirname,'../public/brand/');
const PR=join(__dirname,'../public/img/produk/');
const K=2.5;
function homo(q){ // pixel -> uv, dari 4 titik [TL,TR,BR,BL]
 const A=[],b=[];const uv=[[0,0],[1,0],[1,1],[0,1]];q.forEach(([x,y],i)=>{const [u,v]=uv[i];A.push([x,y,1,0,0,0,-u*x,-u*y]);b.push(u);A.push([0,0,0,x,y,1,-v*x,-v*y]);b.push(v)});
 for(let i=0;i<8;i++){let p=i;for(let r=i;r<8;r++)if(Math.abs(A[r][i])>Math.abs(A[p][i]))p=r;[A[i],A[p]]=[A[p],A[i]];[b[i],b[p]]=[b[p],b[i]];for(let r=0;r<8;r++)if(r!==i){const f=A[r][i]/A[i][i];for(let c=i;c<8;c++)A[r][c]-=f*A[i][c];b[r]-=f*b[i]}}
 const h=b.map((x,i)=>x/A[i][i]);return (x,y)=>{const w=h[6]*x+h[7]*y+1;return [(h[0]*x+h[1]*y+h[2])/w,(h[3]*x+h[4]*y+h[5])/w]}}
const sub=(map,u0,v0,u1,v1)=>(x,y)=>{const [u,v]=map(x,y);return [(u-u0)/(u1-u0),(v-v0)/(v1-v0)]};
const face=(q,u0,v0,u1,v1)=>sub(homo(q.map(p=>p.map(n=>n*K))),u0,v0,u1,v1);
const cyl=(cx,cy,r,b,w,h)=>(x,y)=>{const s=(x/K-cx)/r;if(Math.abs(s)>=1)return[-1,-1];const t=Math.asin(s);return [t*r/w+.5,(y/K-cy-b*(Math.cos(t)-1))/h+.5]};
// Foto paving bata + hexagon + ubin: dipotong dari foto lama, disusun ulang supaya utuh di bingkai segi enam.
const Z=1.5;
const SUSUN={'paving-tiga':{dari:'paving-block',potong:[ // x,y,w,h di foto lama -> dx,dy di foto baru; tepi = garis luar barang
  {x:634,y:318,w:316,h:240,dx:563,dy:225,tepi:[[740,341],[865,341],[933,415],[931,463],[869,549],[730,549],[667,460],[665,415]]},
  {x:292,y:345,w:334,h:180,dx:292,dy:640,tepi:[[360,370],[608,370],[613,420],[600,506],[345,506],[333,453]]},
  {x:958,y:318,w:336,h:240,dx:775,dy:575,tepi:[[1003,341],[1227,341],[1272,493],[1259,549],[1015,549],[997,400]]},
]}};
const pindah=(n,q)=>{const p=SUSUN['paving-tiga'].potong[n];return q.map(([x,y])=>[((x-p.x)*Z+p.dx)/K,((y-p.y)*Z+p.dy)/K])};
const JOB={
 'paving-tiga':[
  ['mark',face(pindah(0,[[712,342],[888,342],[935,490],[665,490]]),.28,.14,.72,.8)],
  ['mark',face(pindah(1,[[360,370],[600,370],[590,443],[340,443]]),.35,.06,.63,.94)],
  ['mark',face(pindah(2,[[1002,342],[1242,342],[1265,475],[1012,475]]),.32,.1,.68,.9)],
 ],
 'u-ditch':[['mark',face([[376,165],[486,110],[483,282],[376,384]],.2,.2,.8,.76)]],
 'buis-beton':[['logo',cyl(320,292,132,46,222,66)]],
 'kanstin':[['logo',face([[137,185],[268,166],[290,255],[153,322]],.06,.26,.94,.74)],['mark',face([[426,266],[558,203],[556,259],[427,342]],.28,.1,.62,.9)]],
 'genteng-beton':[['mark',face([[358,137],[472,137],[510,333],[368,333]],.24,.26,.76,.64)]],
 'greffel-beton':[['logo',face([[262,250],[545,146],[520,212],[245,340]],.2,.16,.78,.72)]],
 'paving-block':[
  ['mark',face([[144,148],[240,148],[236,177],[136,177]],.36,.08,.62,.92)], // bata
  ['mark',face([[285,137],[355,137],[374,196],[266,196]],.28,.14,.72,.8)], // hexagon
  ['mark',face([[401,137],[497,137],[506,190],[405,190]],.32,.1,.68,.9)], // ubin
  ['logo',face([[94,306.8],[217.2,306.8],[220.8,328.4],[100.8,328.4]],.27,.12,.73,.88)], // grass block 4 lubang
  ['logo',face([[238.4,306.8],[397.2,306.8],[396,328],[240.8,328]],.32,.12,.68,.88)], // grass block 6 lubang
  ['mark',face([[469.4,310],[482.6,310],[482.6,325.4],[469.4,325.4]],0,0,1,1)], // grass block 8 lubang
 ],
};

// Permukaan yang dihaluskan: tiap bidang diisi ulang dengan terang-gelap aslinya (pori & retak hilang, tepi rapi).
const HALUS={
 kanstin:[
  'M189 388L610 326L704 334L277 400Z',
  'M189 388L277 400L279 460C274 478 259 486 261 505C264 545 283 577 300 613C322 660 350 700 363 745C371 775 374 800 376 840L221 776Z',
  'M277 400L704 334L706 372L701 379L279 460Z',
  'M279 460L701 379C689 395 685 415 690 432C700 465 730 515 750 550C766 578 777 590 777 615L777 662L771 669L376 840C374 800 371 775 363 745C350 700 322 660 300 613C283 577 264 545 261 505C259 486 274 478 279 460Z',
  'M827 502L1200 384L1287 393L937 519Z',
  'M937 519L1287 393L1400 505L1080 680Z',
  'M827 502L937 519L1080 680L1067 858L1040 855L833 793L825 785Z',
  'M1080 680L1400 505L1389 635L1067 858Z',
 ],
};
async function mask(d,W,H,s){const {data}=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#000"/><path d="${d}" fill="#fff" stroke="${s<0?'#000':'#fff'}" stroke-width="${Math.abs(s)}" stroke-linejoin="round"/></svg>`)).removeAlpha().extractChannel(0).raw().toBuffer({resolveWithObject:true});return data}
function kotak(a,W,H,r){ // blur kotak terpisah
 const b=new Float32Array(a.length),c=new Float32Array(a.length);
 for(let y=0;y<H;y++){let s=0;for(let x=-r;x<W;x++){if(x+r<W)s+=a[y*W+x+r];if(x-r-1>=0)s-=a[y*W+x-r-1];if(x>=0)b[y*W+x]=s}}
 for(let x=0;x<W;x++){let s=0;for(let y=-r;y<H;y++){if(y+r<H)s+=b[(y+r)*W+x];if(y-r-1>=0)s-=b[(y-r-1)*W+x];if(y>=0)c[y*W+x]=s}}
 return c}
function isi(D,m,W,H,r){let w=Float32Array.from(m,v=>v>250?1:0);const ch=[0,1,2].map(j=>w.map((v,i)=>v*D[i*3+j]));for(let k=0;k<3;k++){w=kotak(w,W,H,r);for(let j=0;j<3;j++)ch[j]=kotak(ch[j],W,H,r);const n=1/(2*r+1)**2;w=w.map(v=>v*n);for(let j=0;j<3;j++)ch[j]=ch[j].map(v=>v*n)}return (i,j)=>w[i]>1e-7?ch[j][i]/w[i]:null}
async function halus(D,W,H,bidang){
 const semua=await mask(bidang.join(''),W,H,1);
 // rapikan serpihan di luar tepi (bukan sisi bawah: bayangan lantai tetap)
 const besar=await mask(bidang.join(''),W,H,26),jauh=await mask(bidang.join(''),W,H,70);
 const latar=isi(D,jauh.map((v,i)=>v>250&&besar[i]<5?255:0),W,H,7);
 const o=Buffer.from(D);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(besar[i]<5||semua[i]>250)continue;let bawah=false;for(let k=1;k<24&&y-k>=0;k++)if(semua[i-k*W-8]>128&&semua[i-k*W+8]>128){bawah=true;break}if(bawah)continue;for(let j=0;j<3;j++){const v=latar(i,j);if(v!==null)o[i*3+j]=v}}
 let benih=7;const acak=()=>((benih=(benih*16807)%2147483647)/2147483647-.5);
 // serat beton halus: derau tiga ukuran, tipis supaya tetap mulus
 const derau=(r,k)=>{let a=Float32Array.from({length:W*H},acak);a=kotak(kotak(a,W,H,r),W,H,r);const n=k*Math.sqrt(12)*1.5/(2*r+1)**3;return a.map(v=>v*n)};const d1=derau(1,1.7),d2=derau(3,1.5),d3=derau(9,1.3);
 for(const [n,d] of bidang.entries()){const m=await mask(d,W,H,1.5),dalam=await mask(d,W,H,-16);const f=isi(D,dalam,W,H,n===3?20:30);
  for(let i=0;i<W*H;i++){if(!m[i])continue;const a=m[i]/255,g=d1[i]+d2[i]+d3[i];for(let j=0;j<3;j++){const v=f(i,j);if(v!==null)o[i*3+j]=Math.max(0,Math.min(255,o[i*3+j]*(1-a)+(v+g)*a))}}}
 return o}
async function susun({dari,potong}){
 const W=1600,H=1200,s=PR+dari+'.webp',svg=x=>Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'">'+x+'</svg>');
 const lapis=[{input:svg('<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1f3f5"/><stop offset="1" stop-color="#fafbfc"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>')}];
 const poli=(p,ox=0,oy=0)=>p.tepi.map(([x,y])=>((x-p.x)*Z+p.dx+ox)+','+((y-p.y)*Z+p.dy+oy)).join(' ');
 // bayangan lembut ke kiri bawah + bayangan sentuh tipis
 for(const [ox,oy,b,a] of [[-26,16,22,.26],[-5,7,5,.34]])lapis.push({input:await sharp(svg(potong.map(p=>'<polygon points="'+poli(p,ox,oy)+'" fill="#2b2f36" fill-opacity="'+a+'"/>').join(''))).blur(b).png().toBuffer()});
 for(const p of potong){const w=Math.round(p.w*Z),h=Math.round(p.h*Z);const m=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><polygon points="'+p.tepi.map(([x,y])=>(x-p.x)*Z+','+(y-p.y)*Z).join(' ')+'" fill="#fff"/></svg>');
  lapis.push({input:await sharp(await sharp(s).extract({left:p.x,top:p.y,width:p.w,height:p.h}).resize(w,h,{kernel:'lanczos3'}).ensureAlpha().png().toBuffer()).composite([{input:m,blend:'dest-in'}]).png().toBuffer(),left:p.dx,top:p.dy})}
 return sharp(await sharp({create:{width:W,height:H,channels:3,background:'#fff'}}).composite(lapis).removeAlpha().png().toBuffer())}
async function run(name){
 const src=SUSUN[name]?await susun(SUSUN[name]):sharp(PR+name+'.webp').removeAlpha();const {data:asli,info}=await src.raw().toBuffer({resolveWithObject:true});const D=HALUS[name]?await halus(asli,info.width,info.height,HALUS[name]):asli;const o=Buffer.from(D);const {width:W,height:H}=info;
 for(const [k,map] of JOB[name]){const up=k==='mark'?1:3;const f=BR+(k==='mark'?'logo-ib-wm.png':'logo-istana-block.png');const m=await sharp(f).metadata();const {data:L,info:li}=await sharp(f).ensureAlpha().resize(m.width*up,null,{kernel:'lanczos3'}).raw().toBuffer({resolveWithObject:true});
  const SS=3;for(let y=0;y<H;y++)for(let x=0;x<W;x++){const [cu,cv]=map(x+.5,y+.5);if(!(cu>-.05&&cu<1.05&&cv>-.05&&cv<1.05))continue;let r=0,g=0,b=0,a=0;
   for(let i=0;i<SS*SS;i++){const [u,v]=map(x+(i%SS+.5)/SS,y+((i/SS|0)+.5)/SS);if(u<0||u>=1||v<0||v>=1)continue;const p=((v*li.height|0)*li.width+(u*li.width|0))*4;const al=L[p+3]/255;r+=L[p]*al;g+=L[p+1]*al;b+=L[p+2]*al;a+=al}
   if(!a)continue;r/=a;g/=a;b/=a;a=a/(SS*SS)*.9;const q=(y*W+x)*3;const lum=(D[q]*.3+D[q+1]*.59+D[q+2]*.11)/178;
   for(const [j,c] of [r,g,b].entries())o[q+j]=Math.max(0,Math.min(255,D[q+j]*(1-a)+Math.min(255,c*lum)*a))}}
 return sharp(o,{raw:{width:W,height:H,channels:3}})}
// Hasil: <nama>-ib.webp (nama baru: gambar disimpan browser 30 hari). Setelah itu jalankan `npm run gambar:varian`.
const KE=process.argv[3]||PR;
(async()=>{for(const n of process.argv[2]?process.argv[2].split(','):Object.keys(JOB))await (await run(n)).webp({quality:90,effort:6}).toFile(join(KE,n+'-ib.webp'))})();
