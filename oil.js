'use strict';
/* ---------- オイル ----------
   オイル表（写真か、機械の表の数字）から、板39枚×60フィートの量を作る。
   測った投球の線とくらべて、表とのちがいを考える。オイルそのものは映らないので、答えは「可能性」 */
const HSUM=HOUSE_SUM(),HVOL=24000;                                       // ふつうのハウス：約24mL とみなす
function HOUSE_SUM(){let a=0;for(let j=0;j<60;j++){const ft=59.5-j,l=ft<30?1:ft<42?1-(ft-30)/16:0;for(let i=0;i<39;i++){const e=Math.min(i,38-i);a+=ft<42?l*(.12+.88*Math.min(1,Math.max(0,(e-3)/7))):0}}return a}
/* 量のちがい（s＝ふつうのハウスの何倍の濃さか）を、すべりやすさに直す。s＝1なら、そのまま */
const oilS=o=>{if(!o||!num(o.vol,3,80))return 1;let a=0;for(const c of o.g)a+=parseInt(c,16)/15;return a?Math.min(2.4,Math.max(.4,(o.vol*1000/a)/(HVOL/HSUM))):1};
const oilGC=new Map();
function oilGrid(o){if(!o)return oilHex(HOUSE);const k=o.id+'|'+(o.vol||0);let q=oilGC.get(k);if(q&&q.g0===o.g)return q.G;const s=oilS(o),a=1/Math.sqrt(s),b=Math.min(1,Math.pow(s,.3)),G=Float32Array.from(o.g,c=>{const v=parseInt(c,16)/15;return v?b*Math.pow(v,a):0});oilGC.set(k,{G,g0:o.g});return G}
const oilLv=o=>o.tb&&o.tb.length?'くわしい':num(o.vol,3,80)?'量あり':'写真だけ';
/* 機械の表（LOADS）→ マス。落とした油の一部は、機械の進む向きへ薄く伸びる */
function oilLoads(T,ub,len){
  const A=new Float32Array(39*60);let sum=0;
  for(const[d,l,r,n,a,b]of T){const q=n*ub,L=Math.min(a,b),H=Math.max(a,b);if(!q||H-L<.1)continue;const e=d==='f'?Math.max(0,len-H):L,z=e>1?.4:1;
    for(let i=0;i<39;i++){if(i+1<l||39-i<r)continue;sum+=q;for(let j=0;j<60;j++){const y0=59-j,y1=60-j,ov=Math.max(0,Math.min(H,y1)-Math.max(L,y0));let v=ov*q*z/(H-L);const c=y0+.5;if(z<1){const t=d==='f'?(c>H&&c<len?(len-c)/e:0):(c<L?c/e:0);v+=t*q*.6*2/e}A[j*39+i]+=v}}}
  // ブラシで、前後約2フィートにならされる
  {const B=A.slice(),K=[-4,-3,-2,-1,0,1,2,3,4].map(k=>Math.exp(-((k/2.2)**2)));for(let i=0;i<39;i++)for(let j=0;j<60;j++){if(59.5-j>len){A[j*39+i]=0;continue}let a=0,w=0;K.forEach((c,k)=>{const y=j+k-4;if(y<0||y>59||59.5-y>len)return;a+=c*B[y*39+i];w+=c});A[j*39+i]=a/w}}
  const m=Math.max(...A)||1;return{g:Array.from(A,v=>Math.round(v/m*15).toString(16)).join(''),vol:+(sum/1000).toFixed(2)}}
/* 写真から、レーンの図の場所をさがす。色の付いた、たて長で青い所のある四角 */
function oilFind(img){
  const{width:W,height:H,data:D}=img,s=Math.max(2,Math.round(Math.max(W,H)/220)),w=W/s|0,h=H/s|0,M=new Uint8Array(w*h),B=new Uint8Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let c=0,b=0,n=0;for(let k=0;k<s;k+=2)for(let i=0;i<s;i+=2){const p=((y*s+k)*W+x*s+i)*4,r=D[p],g=D[p+1],u=D[p+2],mx=Math.max(r,g,u),mn=Math.min(r,g,u);n++;if(mx>60&&(mx-mn)/mx>.22)c++;if(u>r+30&&u>=g&&u>70)b++}M[y*w+x]=c>n*.3?1:0;B[y*w+x]=b>n*.3?1:0}
  const N=new Uint8Array(w*h),R=2;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(M[y*w+x])for(let j=-R;j<=R;j++)for(let i=-R;i<=R;i++){const X=x+i,Y=y+j;if(X>=0&&Y>=0&&X<w&&Y<h)N[Y*w+X]=1}
  const S=new Uint8Array(w*h);let best=null;for(let q=0;q<w*h;q++){if(!N[q]||S[q])continue;const st=[q],P=[];let b=0,m=0;S[q]=1;while(st.length){const p=st.pop(),x=p%w,y=p/w|0;if(M[p]){P.push(p);m++;b+=B[p]}for(const[i,j]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+i,Y=y+j,z=Y*w+X;if(X>=0&&Y>=0&&X<w&&Y<h&&N[z]&&!S[z]){S[z]=1;st.push(z)}}}
    if(m<w*h*.03)continue;const c={tl:[1e9],tr:[1e9],bl:[1e9],br:[1e9]};for(const p of P){const x=p%w,y=p/w|0;for(const[k,v]of[['tl',x+y],['tr',-x+y],['bl',x-y],['br',-x-y]])if(v<c[k][0])c[k]=[v,x,y]}
    const wd=Math.hypot(c.tr[1]-c.tl[1],c.tr[2]-c.tl[2])+1,hg=Math.hypot(c.bl[1]-c.tl[1],c.bl[2]-c.tl[2])+1,ra=Math.max(hg/wd,wd/hg);if(ra<1.2||ra>9||b/m<.12||m/(wd*hg)<.5)continue;const sc=m*(.5+Math.min(.5,b/m));if(!best||sc>best.sc)best={sc,c,lie:wd>hg}}
  if(!best)return null;const f=k=>[(best.c[k][1]+(k[1]==='r'?1:0))*s/W,(best.c[k][2]+(k[0]==='b'?1:0))*s/H];return{tl:f('tl'),tr:f('tr'),bl:f('bl'),br:f('br'),lie:best.lie}}
/* 四角の中を読んで、マスにする。奥の「オイルのない所」の色を0、一番こい色を最大とみなす。板の線・数字・影は、真ん中の値を取って消す */
function oilRead2(img,q,end,inv,flip){
  const f=solve8([[0,0],[1,0],[0,1],[1,1]],[q.fl,q.fr,q.bl,q.br]);if(!f)return null;const{width:W,height:H,data:D}=img,md=a=>a.sort((x,y)=>x-y)[a.length>>1],K=[.26,.38,.5,.62,.74],C=[];
  for(let j=0;j<OH;j++)for(let i=0;i<OW;i++){if(OH-j-.5>end){C.push(null);continue}const s=[[],[],[]];for(const b of K)for(const a of K){const[x,y]=f((flip?OW-i-a:i+a)/OW,(OH-j-b)/end),p=(Math.min(H-1,Math.max(0,y*H|0))*W+Math.min(W-1,Math.max(0,x*W|0)))*4;for(let k=0;k<3;k++)s[k].push(D[p+k])}C.push(s.map(md))}
  const lum=c=>.3*c[0]+.59*c[1]+.11*c[2],dry=Array.from({length:OW},(_,i)=>{const X=[];C.forEach((c,n)=>{if(c&&Math.abs(n%OW-i)<=3&&OH-(n/OW|0)-.5>Math.min(end-7,52))X.push(c)});return[0,1,2].map(k=>md(X.map(c=>c[k])))}),V=C.filter(Boolean).map(lum).sort((a,b)=>a-b),lo=V[V.length*.02|0],hi=V[V.length*.98|0],r=Math.max(40,hi-lo);
  let G=Float32Array.from(C,(c,n)=>{if(!c)return 0;const e=dry[n%OW];if(Math.hypot(c[0]-e[0],c[1]-e[1],c[2]-e[2])<38)return 0;const v=inv?(lum(c)-lo)/r:(hi-lum(c))/r;return Math.min(1,Math.max(.03,v))});
  // 1マスだけ浮いた所を消す（となりの真ん中の値）
  const O=G.slice();for(let j=0;j<OH;j++)for(let i=0;i<OW;i++){const a=[];for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++){const y=j+b,x=i+c;if(y>=0&&x>=0&&y<OH&&x<OW)a.push(O[y*OW+x])}G[j*OW+i]=md(a)}
  return G}
const oilEnd=G=>{for(let j=0;j<OH;j++){let a=0;for(let i=7;i<32;i++)a+=G[j*OW+i]>.02;if(a>=19)return OH-j}return 0};
/* 長さを合わせ、はしの濃さを直して、文字の形にする */
function oilFix(G,len,edge){const e=oilEnd(G)||len;let g='';for(let j=0;j<OH;j++){const ft=OH-j-.5,sj=ft>=len?-1:Math.min(OH-1,Math.max(0,OH-.5-ft*e/len)),a=Math.floor(sj),u=sj-a;for(let i=0;i<OW;i++){if(sj<0){g+='0';continue}const v=G[a*OW+i]*(1-u)+G[Math.min(OH-1,a+1)*OW+i]*u,d=Math.min(i,38-i),k=d<10?edge+(1-edge)*Math.max(0,(d-6)/4):1;g+=Math.round(Math.min(1,v*k)*15).toString(16)}}return g}

/* ---------- 登録・直す画面 ---------- */
const OLD0=()=>[['f',2,2,'',0,''],['r',2,2,'','','']];
function oilEdit(bmp,o0){
  const L=$('oilList'),src=document.createElement('canvas'),cv=el('canvas','ocv'),pv=el('canvas','opv'),cr=el('canvas','opv'),A=[];let rot=0,inv=false,flip=false,Q=null,img=null,G=null,auto=true,edge=1,man=false,T=o0&&o0.tb?o0.tb.map(r=>r.slice()):null,dr=null,g=o0?o0.g:'';
  const inp=(t,v,o={})=>{const l=el('label','',t),i=el('input');i.value=v??'';Object.assign(i,o);l.append(i);l.i=i;return l},nf=s=>parseFloat(String(s).normalize('NFKC')),nm=inp('名前',o0?o0.name:'',{maxLength:40,placeholder:'例：らくいち 12月'}),ln=inp('長さ（フィート）',o0&&o0.len||'',{inputMode:'decimal',placeholder:'例：41'}),vl=inp('全部の量（mL）',o0&&!o0.tb&&o0.vol||'',{inputMode:'decimal',placeholder:'なくてもOK'}),ub=inp('1回・1枚の量（µl）',o0&&o0.ub||50,{inputMode:'numeric'});
  const load=()=>{const k=Math.min(3,1400/Math.max(bmp.width,bmp.height)),w=Math.round(bmp.width*k),h=Math.round(bmp.height*k),s=rot%2;src.width=s?h:w;src.height=s?w:h;const x=src.getContext('2d',{willReadFrequently:true});x.setTransform(1,0,0,1,src.width/2,src.height/2);x.rotate(rot*Math.PI/2);x.drawImage(bmp,-w/2,-h/2,w,h);img=x.getImageData(0,0,src.width,src.height);cv.width=src.width;cv.height=src.height};
  /* 場所をさがす。横向きなら回し、オイルのある方を手前にする */
  const seek=()=>{load();let F=oilFind(img);if(F&&F.lie){rot=(rot+1)%4;load();F=oilFind(img)}if(!F){man=true;Q=Q||{bl:[.25,.12],br:[.75,.12],fl:[.25,.88],fr:[.75,.88]};return}Q={bl:F.tl,br:F.tr,fl:F.bl,fr:F.br};const z=oilRead2(img,Q,60,inv,false);let a=0,b=0;if(z)for(let i=0;i<OW*OH;i++)i<OW*OH/2?a+=z[i]:b+=z[i];if(a>b*1.3){rot=(rot+2)%4;load();const p=v=>[1-v[0],1-v[1]];Q={bl:p(Q.fr),br:p(Q.fl),fl:p(Q.br),fr:p(Q.bl)}}};
  const lenN=()=>{const v=nf(ln.i.value);return num(v,20,58)?v:null};
  const read=()=>{if(!img)return;G=oilRead2(img,Q,60,inv,flip);if(G&&!ln.i.value){const e=oilEnd(G);if(e>=20)ln.i.value=Math.min(58,e)}};
  const rows=()=>T?T.map(r=>[r[0],...r.slice(1).map(nf)]).filter(r=>r.slice(1).every(v=>num(v,0,60))&&r[3]>0&&Math.abs(r[4]-r[5])>.1):[];
  const calc=()=>{const R=rows(),len=lenN()||40;if(R.length){const z=oilLoads(R,num(nf(ub.i.value),10,120)?nf(ub.i.value):50,len);g=z.g;vl.i.value=z.vol;vl.i.disabled=true}else{vl.i.disabled=false;if(G)g=oilFix(G,len,edge)}};
  const show=()=>{calc();cr.hidden=!img;for(const c of[pv,cr]){c.w0=150;c.h0=290}
    if(g){oilCv.clear();drawLane(99,pv,[],false,'right',null,null,{id:'new',g})}
    if(img){const f=solve8([[0,0],[1,0],[0,1],[1,1]],[Q.fl,Q.fr,Q.bl,Q.br]),w=117,h=240,d=document.createElement('canvas');d.width=w;d.height=h;const x=d.getContext('2d'),I=x.createImageData(w,h);if(f)for(let y=0;y<h;y++)for(let i=0;i<w;i++){const[a,b]=f((i+.5)/w,1-(y+.5)/h),p=(Math.min(img.height-1,Math.max(0,b*img.height|0))*img.width+Math.min(img.width-1,Math.max(0,a*img.width|0)))*4;I.data.set([img.data[p],img.data[p+1],img.data[p+2],255],(y*w+i)*4)}x.putImageData(I,0,0);cr.width=300;cr.height=580;cr.getContext('2d').drawImage(d,0,0,300,580)}
    if(man&&img)corner()};
  const N={bl:'ピン側 左',br:'ピン側 右',fl:'手前 左',fr:'手前 右'};
  const corner=()=>{const c=cv.getContext('2d'),W=cv.width,H=cv.height,u=W/Math.max(1,cv.clientWidth||W);c.drawImage(src,0,0);const P=k=>[Q[k][0]*W,Q[k][1]*H];c.lineWidth=3*u;c.strokeStyle='#e0245e';c.fillStyle='rgba(53,162,255,.16)';c.beginPath();for(const k of['fl','bl','br','fr'])c.lineTo(...P(k));c.closePath();c.fill();c.stroke();c.font=`700 ${15*u}px system-ui`;c.textAlign='center';for(const k in Q){const p=P(k);c.beginPath();c.arc(...p,15*u,0,7);c.fillStyle='#fff';c.fill();c.stroke();c.lineWidth=4*u;c.strokeStyle='#fff';const y=p[1]+(k[0]==='b'?-22:34)*u;c.strokeText(N[k],p[0],y);c.fillStyle='#111';c.fillText(N[k],p[0],y);c.strokeStyle='#e0245e';c.lineWidth=3*u}};
  const at=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]};let raf=0;
  cv.onpointerdown=e=>{const p=at(e),r=cv.getBoundingClientRect();let b=null,d=46;for(const k in Q){const z=Math.hypot((Q[k][0]-p[0])*r.width,(Q[k][1]-p[1])*r.height);if(z<d){d=z;b=k}}if(b){dr=b;cv.setPointerCapture(e.pointerId);e.preventDefault()}};cv.onpointermove=e=>{if(!dr)return;const p=at(e);Q[dr]=p.map(v=>Math.min(1,Math.max(0,v)));cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{read();show()})};cv.onpointerup=cv.onpointercancel=()=>dr=null;
  const f=el('form'),mb=el('div'),tb=el('div'),two=el('div','oil2'),bx=(t,c)=>{const d=el('div');d.append(el('p','papt',t),c);return d};
  const paintM=()=>{mb.replaceChildren();if(!img)return;if(!man){const b=el('button','sub','場所や向きを直す');b.type='button';b.onclick=()=>{man=true;paintM();show()};mb.append(b);return}const bt=(t,fn)=>{const b=el('button','sub',t);b.type='button';b.onclick=()=>{fn();read();show()};return b},r=el('div','row');r.append(bt('写真を回す',()=>{rot=(rot+1)%4;load()}),bt('左右を逆に',()=>flip=!flip),bt('濃淡を逆に',()=>inv=!inv));mb.append(el('p','note','4つの丸を、レーンの図の四すみに合わせてください。手前（ファウルライン側）が下です。'),cv,r)};
  const sl=()=>{const w=el('div','mocs');w.append(slider('はしの濃さ',Math.round(edge*100),40,180,5,v=>v===100?'そのまま':`${v}%`,v=>{edge=v/100;show()},()=>{}));return w};
  const paintT=()=>{tb.replaceChildren();if(!T){const b=el('button','sub','機械の表（LOADS）を入れる：くわしくなる');b.type='button';b.onclick=()=>{T=OLD0();paintT()};tb.append(b);return}
    tb.append(el('p','lab','機械の表（LOADS）'),el('p','note','オイル表の数字を、そのまま写してください。「2L」「2R」なら、左2・右2です。回数が0の行は、入れなくて大丈夫です。'));
    for(const[k,t]of[['f','行き（FORWARD）'],['r','戻り（REVERSE）']]){const w=el('div','olt');w.append(el('b','',t));const h=el('div','olr');for(const x of['左','右','回数','始め','終わり',''])h.append(el('span','',x));w.append(h);T.forEach((r,n)=>{if(r[0]!==k)return;const d=el('div','olr');for(let i=1;i<6;i++){const x=el('input');x.inputMode='decimal';x.value=r[i]??'';x.setAttribute('aria-label',`${t} ${['','左','右','回数','始め','終わり'][i]}`);x.oninput=()=>{r[i]=x.value;show()};d.append(x)}const z=el('button','del','×');z.type='button';z.setAttribute('aria-label','この行を消す');z.onclick=()=>{T.splice(n,1);paintT();show()};d.append(z);w.append(d)});const a=el('button','sub','＋ 行をふやす');a.type='button';a.onclick=()=>{const p=T.filter(r=>r[0]===k).at(-1);T.push([k,'','','',p?p[5]:'','']);paintT()};w.append(a);tb.append(w)}
    const x=el('button','sub','表を使わない');x.type='button';x.onclick=()=>{T=null;vl.i.disabled=false;paintT();show()};tb.append(ub,x)};
  const ok=el('button','big','保存して使う'),no=el('button','sub','やめる');no.type='button';no.onclick=()=>history.back();ln.i.oninput=vl.i.oninput=ub.i.oninput=show;
  const lw=el('div','two');lw.append(ln,vl);if(bmp){two.append(bx('写真',cr))}two.append(bx('できあがり',pv));
  f.append(el('h2','',o0?'オイル表を直す':'オイル表'),el('p','note',bmp?'写真から、アプリの図を作りました。写真は保存しません。':'数字を直すと、図が変わります。'),two,mb);if(bmp)f.append(sl());f.append(nm,lw,el('p','note','量は「Volume Oil Total」などの数字です。入れると、曲がり方の計算が正確になります。'),tb,ok,no);
  f.onsubmit=e=>{e.preventDefault();calc();if(!g||!/[1-9a-f]/.test(g)){toast('オイルの図がまだできていません');return}const R=rows(),v=nf(vl.i.value),o={id:o0?o0.id:`o${Date.now()}`,name:nm.i.value.trim()||`オイル ${new Date().getMonth()+1}/${new Date().getDate()}`,g,...(lenN()?{len:lenN()}:{}),...(num(v,3,80)?{vol:v}:{}),...(R.length?{tb:R,ub:nf(ub.i.value)||50}:{})},old=DB.oils;DB.oils=o0?DB.oils.map(q=>q===o0?o:q):[o,...(DB.oils||[])].slice(0,40);if(!saveDB()){DB.oils=old;return}if(!o0)putOil(o.id,oilFor);oilCv.clear();oilGC.clear();ONC=null;history.back()};
  if(bmp){try{seek()}catch(e){load();man=true;Q={bl:[.25,.12],br:[.75,.12],fl:[.25,.88],fr:[.75,.88]}}read()}
  paintM();paintT();L.replaceChildren(f);L.scrollTop=0;requestAnimationFrame(show)}

/* ---------- 表と、実際の線のちがい ----------
   いつもの投げ方（回転の向き・曲がりの強さ）を前の投球から求め、表のオイルに投げた時の線を計算する。
   それと実際の線の差が、同じ向きに3球続いたら知らせる */
const oOk=s=>known(s)&&!s.gt&&!s.v&&s.arrowOk!==false&&s.p.length>5,oqOf=(s,ball)=>{const P=s.p.filter(z=>z[1]<=20),a=P[0]||s.p[0],b=P.at(-1)||a,sl=(b[2]-a[2])/((b[1]-a[1])||1);return{speed:s.speed*1.045,rpm:s.rpm||300,lay:Math.min(39,Math.max(0,a[1]<3?a[2]:s.arrowB-sl*15)),spat:s.arrowB,hand:s.hand,ball}};
const oFC=new Map();
function oFit(s,ball,G,gk){const k=[s.id,s.entryB,s.rpm,gk,JSON.stringify(ball)].join('|');let f=oFC.get(k);if(!f){f=fitShot({...oqOf(s,ball),oil:G},s.p);oFC.set(k,f);if(oFC.size>300)oFC.delete(oFC.keys().next().value)}return f}
/* 今日通った所の多さ（0〜1）。1球ごとに、通り道のまわりへ少しずつ */
function oTrack(L,len){const W=new Float32Array(OW*OH);for(const s of L)for(let j=0;j<OH;j++){const ft=OH-j-.5;if(ft>len+1||ft<s.p[0][1])continue;const x=moX(s.p,ft);for(let i=0;i<OW;i++)W[j*OW+i]+=Math.exp(-(((38.5-i-x)/3.2)**2))}const m=Math.max(...W)||1;return W.map(v=>v/m)}
/* z＜0：削れ、z＞0：奥へ伸び */
function oWarp(G,T,len,z){const N=G.slice();if(z<0)for(let i=0;i<N.length;i++)N[i]=Math.max(0,G[i]*(1+z*T[i]));else if(z>0)for(let j=0;j<OH;j++){const ft=OH-j-.5;if(ft<len-1||ft>len+11)continue;const r=Math.min(OH-1,Math.round(OH-.5-(len-2)));for(let i=0;i<OW;i++)N[j*OW+i]=Math.min(1,G[j*OW+i]+z*.55*(.25+.75*T[r*OW+i])*(1-Math.max(0,ft-len)/12))}return N}
let ONC=null;
function oilNow(){
  const o=oilOf(S.oil),h=S.hand,D=DB.shots.filter(s=>!s.v&&day(s.t)===today()),key=[S.oil,o&&o.vol,h,S.ball,D.length,D[0]&&D[0].id,D[0]&&D[0].entryB,D[0]&&D[0].rpm,JSON.stringify(DB.balls.map(b=>[b.id,b.rg,b.drg,b.mb,b.cover,b.finish]))].join('|');if(ONC&&ONC.key===key)return ONC;
  const G=oilGrid(o),R={key,o,G,g:G,z:0,n:0,why:'',L:[],say:0,dev:null};ONC=R;if(!o){R.why='oil';return R}
  const F=first1(D.filter(s=>s.hand===h)).filter(s=>oOk(s)&&s.oil===o.id).sort((a,b)=>b.t-a.t),b=DB.balls.find(x=>x.id===(F[0]?F[0].ball:S.ball));R.ball=b;if(!b||!infoB(b)){R.why='ball';return R}
  const B=ballNums(b),gk=o.id+(o.vol||0),X=F.filter(s=>s.ball===b.id),len=o.len||oilEnd(G)||40,good=f=>f.e<=2.2;
  // いつもの投げ方：ほかの日の、オイル表がある投球から。足りない時は、きょうの最初の3球
  const P=[];for(const s of first1(DB.shots.filter(s=>!s.v&&s.hand===h&&s.ball===b.id&&s.oil&&day(s.t)!==today())).filter(oOk)){const q=oilOf(s.oil);if(!q)continue;const f=oFit(s,B,oilGrid(q),q.id+(q.vol||0));if(good(f))P.push({s,f});if(P.length>=12)break}
  let W=X,U=P;R.src='past';if(P.length<5){R.src='first';const E=X.slice().reverse(),Z=[];for(const s of E){const f=oFit(s,B,G,gk);if(good(f))Z.push({s,f});if(Z.length>=3)break}if(Z.length<3){R.why='few';R.n=X.length;return R}U=Z;const last=Z.at(-1).s.t;W=X.filter(s=>s.t>last)}
  const k=mid(U.map(u=>u.f.k)),rot=mid(U.map(u=>u.f.rot)),ma=mid([...U.map(u=>u.s.arrowB),...X.map(s=>s.arrowB)]),mv=mid([...U.map(u=>u.s.speed),...X.map(s=>s.speed)]),us=W.filter(s=>Math.abs(s.arrowB-ma)<=4&&Math.abs(s.speed-mv)<=2.5).slice(0,8),one=(s,oil)=>{const r=roll({...oqOf(s,B),rot,k,oil});return r.gut?null:inB(r.entry,h)};
  for(const s of us){const x=one(s,G);if(x!=null)R.L.push({s,x,y:inB(s.entryB,h),d:inB(s.entryB,h)-x})}
  R.n=R.L.length;if(R.n<3){R.why='few2';return R}const Q=R.L.slice(0,3);R.dev=mid(Q.map(q=>q.d));R.q={rot,k,B};const T=oTrack(X.concat(R.src==='first'?[]:[]),len);
  if(Math.abs(R.dev)>=.6){const f=z=>{const N=oWarp(G,T,len,z);return mid(Q.map(q=>{const x=one(q.s,N);return q.y-(x==null?q.x:x)}))};let a=R.dev>0?-1:0,c=R.dev>0?0:1;for(let i=0;i<7;i++){const m=(a+c)/2;f(m)>0?c=m:a=m}R.z=(a+c)/2;R.g=oWarp(G,T,len,R.z)}
  if(Q.every(q=>q.d>=2))R.say=-1;else if(Q.every(q=>q.d<=-1.6))R.say=1;return R}
/* ことば */
function oilWord(R){const L=S.hand==='left',out=L?'左':'右',inn=L?'右':'左',n=Math.min(4,Math.max(1,Math.round(Math.abs(R.dev||0)*.7)));
  if(R.why==='oil')return['オイル表を登録すると使えます','オイル表の写真を撮ると、表のオイルに投げた時の線を計算して、実際の線とくらべます。',''];
  if(R.why==='ball')return['ボールの情報を入れると使えます','使うボールの RG・ΔRG・カバーストックを、マイボールに入れてください。',''];
  if(R.why)return['もう少し投げると分かります',R.why==='few'?`このボールで、測れた1投目が6球くらいたまると出せます（いま${R.n}球）。`:'いつもの投げ方が分かりました。あと少し投げると、くらべられます。',''];
  if(R.say<0)return['オイル表より早く曲がっています',`${out}側が削れている可能性があります。この3球は、計算より約${R1(Math.abs(R.dev))}枚、内へ入りました。`,`立つ位置とねらいを、${inn}へ${n}枚動かしてみましょう。`,`${out}側が削れているかも…？ → 立つ位置とねらいを${inn}へ${n}枚`];
  if(R.say>0)return['オイル表より曲がりが足りません',`オイルが奥へ伸びている可能性があります。この3球は、計算より約${R1(Math.abs(R.dev))}枚、手前で止まりました。`,`立つ位置とねらいを、${out}へ${n}枚動かしてみましょう。`,`オイルが奥へ伸びたかも…？ → 立つ位置とねらいを${out}へ${n}枚`];
  return['オイル表とほぼ同じです','計算の線と、実際の線が合っています。','いまの立つ位置とねらいを続けましょう。']}
let ovB='now';
function paintLane(){
  const L=$('laneList'),y=L.scrollTop;if(!ONC||L.dataset.k!==ONC.key){L.replaceChildren(backBtn(),el('p','note','計算しています…'));}
  setTimeout(()=>{if(ST.v!=='lane')return;const R=oilNow(),[t,x,nx]=oilWord(R),A=[backBtn(),el('h2','','いまのオイル（推定）')],c=el('div','card lw');L.dataset.k=R.key;c.append(el('b','',t),el('p','',x));if(nx)c.append(el('p','wn',nx));A.push(c);
    const to=(t,f,k='sub')=>{const b=el('button',k,t);b.onclick=f;A.push(b)};if(R.why==='oil')to('オイル表を登録する',()=>go('oil'),'big');if(R.why==='ball')to(R.ball?`「${R.ball.name}」の情報を入れる`:'ボールを選ぶ・登録する',()=>go('log',{lv:'balls'}),'big');
    let cv=null;if(R.o){const has=Math.abs(R.z)>.08;A.push(el('h2','','オイルの図'));if(has)A.push(segOf([['base','オイル表'],['now','いま（計算）']],ovB,v=>{ovB=v;paintLane()},'図'));cv=el('canvas','tgc');cv.setAttribute('role','img');cv.setAttribute('aria-label','オイルの図');A.push(cv);if(has&&ovB==='now'){const lg=el('p','lg');lg.append(el('span',R.z<0?'b':'c',R.z<0?'削れたと考えた所':'伸びたと考えた所'));A.push(lg)}
      A.push(el('p','note',`「${R.o.name}」（${oilLv(R.o)}${R.o.len?`・${R.o.len}フィート`:''}${R.o.vol?`・${R.o.vol}mL`:''}）をもとにしています。`));
      if(R.L.length){const T=el('table','rows'),h=el('tr');h.append(el('th','','ピン手前'),el('td','','計算'),el('td','','実際'));T.append(h);for(const q of R.L.slice(0,5)){const r=el('tr');r.append(el('th','',hm(q.s.t)),el('td','',`${Math.floor(q.x)+1}枚目`),el('td','',`${Math.floor(q.y)+1}枚目`));T.append(r)}const d=el('div','card');d.append(T);A.push(d,el('p','note',R.src==='past'?'前の日までの、あなたの投げ方をもとに計算しています。スパットや球速が、いつもと大きく違う球は入れていません。':'きょうの最初の3球をもとに計算しています。'))}
      to('オイル表を変える・直す',()=>go('oil'))}
    A.push(...pickView(),el('p','note','オイルは映像に映らないので、ボールの動きからの推定です。実際のオイルを測ったものではありません。'));L.replaceChildren(...A);L.scrollTop=y;
    if(cv)requestAnimationFrame(()=>{drawLane(99,cv,R.L[0]&&R.L[0].s.p||[],false,S.hand,null,null,R.o);if(ovB!=='now'||Math.abs(R.z)<=.08)return;const c=cv.getContext('2d'),t=document.createElement('canvas');t.width=OW;t.height=OH;const X=t.getContext('2d'),I=X.createImageData(OW,OH);for(let i=0;i<OW*OH;i++){const v=R.g[i]-R.G[i],a=Math.min(1,Math.abs(v)*2.2);I.data.set(v<0?[255,92,40,a*200]:[60,150,255,a*235],i*4)}X.putImageData(I,0,0);const q=cv.box;c.imageSmoothingEnabled=true;c.drawImage(t,q.L,q.Y(60),q.R-q.L,q.Y(0)-q.Y(60))})},20)}
/* 投げている間の知らせ。同じ向きの知らせは、変わり方が大きくなった時だけ、もう一度出す */
function oilCheck(id){
  if(!Plan.paid()||!oilOf(S.oil))return false;const s=byId(id);if(!s||s.v||!oOk(s)||DB.shots.find(x=>!x.v)!==s)return false;const R=oilNow();if(!R.say||!R.L[0]||R.L[0].s.id!==id)return false;
  const k=[today(),S.oil,R.ball.id,R.say].join('|');if(S.oz&&S.oz.k===k&&Math.abs(R.z)<Math.abs(S.oz.z)+.3)return false;S.oz={k,z:R.z};save();const w=oilWord(R);kaeId=id;$('kae').replaceChildren(el('b','',w[0]),el('span','',w[3]));$('kae').hidden=false;return true}

/* ---------- 線つき動画に、オイルを重ねる ----------
   レーンの両はしの線と、ボールの進み方から、フィートと映像の場所を結びつける */
function ovOil(x,o,s,W,H){
  if(S.vo2==='off'||!o.lq)return;const q=oilOf(s.oil);if(!q)return;const{fl,fr,bl,br,y3}=o.lq;if(!y3)return;const key=q.id+S.theme+W+'x'+H;
  if(!o.oc||o.okk!==key){const c=document.createElement('canvas');c.width=W;c.height=H;const X=c.getContext('2d'),src=oilPic(q),[[f0,a],[f1,b],[f2,e]]=y3,d1=f1-f0,d2=f2-f0,m1=((e-a)/d2-(b-a)/d1)/((b-e)||1e-9),n1=(b-a)*(1/d1+m1),Y=f=>{const d=f-f0,z=1+m1*d;return z<=.05?9:a+n1*d/z},ed=(p,r,y)=>p[0]+(r[0]-p[0])*(y-p[1])/((r[1]-p[1])||1e-6);X.imageSmoothingEnabled=true;
    const top=Math.min(bl[1],br[1])-.004;for(let j=0;j<OH;j++){const ft=OH-j,ya=Math.max(top,Y(ft)),yb=Y(ft-1);if(!(yb>ya)||ya>1.2)continue;const m=(ya+yb)/2,l=ed(fl,bl,m)*W,r=ed(fr,br,m)*W;X.drawImage(src,0,j,OW,1,l,ya*H,r-l,(yb-ya)*H+.8)}o.oc=c;o.okk=key}
  x.save();x.globalAlpha=.62;x.drawImage(o.oc,0,0);x.restore()}
