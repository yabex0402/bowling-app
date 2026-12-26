'use strict';
/* 投球シミュレーターの計算。x＝右端からの枚数（0〜39）、y＝ファウルラインからのフィート。
   オイルの量でまさつが変わり、すべり→曲がり→転がりへ移る動きを、少しずつ時間を進めて計算する。結果は目安 */
const BD=.02703,FT=.3048,GR=9.81,BR=.1085;                         // 板1枚・1フィートの長さ（m）、重力、ボールの半径（m）
const OILS=[['house','ハウス',40,.12,8],['short','短め',34,.45,5],['long','長め',45,.45,5],['flat','平ら',40,.92,2]];
/* オイルの型 → 39×60のマス（0〜1）。端は薄く、真ん中は濃い */
function oilType(k){const[,,len,edge,ramp]=OILS.find(o=>o[0]===k)||OILS[0];return oilShape(len,edge,ramp)}
function oilShape(len,edge,ramp){const g=new Float32Array(39*60);for(let j=0;j<60;j++){const ft=59.5-j,a=ft<len*.72?1:ft<len?1-(ft-len*.72)/(len*.28)*.75:0;for(let i=0;i<39;i++){const e=Math.min(i,38-i);g[j*39+i]=a*(edge+(1-edge)*Math.min(1,Math.max(0,(e-3)/ramp)))}}return g}
const oilHex=h=>Float32Array.from(h,c=>parseInt(c,16)/15);
function oilAt(g,x,y){if(y<0||y>=60)return 0;const c=Math.min(37.999,Math.max(0,38.5-x)),r=Math.min(58.999,Math.max(0,59.5-y)),i=c|0,j=r|0,a=c-i,b=r-j,v=(q,p)=>g[q*39+p];return(v(j,i)*(1-a)+v(j,i+1)*a)*(1-b)+(v(j+1,i)*(1-a)+v(j+1,i+1)*a)*b}
/* ボール：rg（転がり始めやすさ）、drg（オイルの付いていない面が出る量）、mb（曲がり方の急さ）、cov（表面。0＝つや出し〜1＝つや消し） */
const BALLS={weak:{rg:2.58,drg:.02,mb:0,cov:.15},mid:{rg:2.53,drg:.04,mb:0,cov:.5},strong:{rg:2.48,drg:.053,mb:.018,cov:.85}};
/* p:{speed（スパットからピンまでの平均 km/h）,rpm,lay（置く枚数）,spat（スパットの枚数）,rot（回転の向き 0＝まっすぐ 90＝真横）,hand,ball,oil,k（曲がりの調整）} x は右端から */
function roll(p){
  const L=p.hand==='left'?-1:1,B=p.ball,k2=(B.rg*.0254)**2,rr=BR*BR/k2,w=p.rpm*2*Math.PI/60*Math.cos(12*Math.PI/180),ro=p.rot*Math.PI/180,K=p.k||1;
  const mo=.004*(.5+B.cov),md=.15*(.72+.42*B.cov+(B.drg-.04)*5)/.93*K,pw=Math.max(.9,1.6-B.mb*14);   // 実際に測った投球の軌道に合わせて決めた値
  let x=p.lay*BD,y=0,v0=p.speed/3.6*1.045;const dx=(p.spat-p.lay)*BD,dy=15*FT,n=Math.hypot(dx,dy);let vx=v0*dx/n,vy=v0*dy/n,wf=w*Math.cos(ro)*BR,ws=w*Math.sin(ro)*BR*L,t=0,gut=0,hook=null;const out=[[0,0,p.lay]],dt=1/480;let i=0,roll=null;
  while(y<59.4*FT&&t<9){
    const bx=x/BD;if(!gut&&(bx<-.4||bx>39.4)){gut=bx<0?1:2;p.fell=y/FT;vx=0;ws=0;x=(gut===1?-1.6:40.6)*BD}
    if(!gut){const o=oilAt(p.oil,bx,y/FT),m=mo+(md-mo)*Math.pow(1-Math.min(1,o),pw),ux=vx-ws,uy=vy-wf,u=Math.hypot(ux,uy);if(u>.06){const a=m*GR*dt,cx=ux/u,cy=uy/u;vx-=a*cx;vy-=a*cy;ws+=a*rr*cx;wf+=a*rr*cy}else{if(roll==null)roll=y/FT;vx-=vx*.012*dt;vy-=vy*.012*dt}}
    x+=vx*dt;y+=vy*dt;t+=dt;if(++i%16===0)out.push([+t.toFixed(3),+(y/FT).toFixed(2),+(x/BD).toFixed(2)])}
  out.push([+t.toFixed(3),59.4,+(x/BD).toFixed(2)]);return{p:out,t,gut,fell:gut?p.fell:null,entry:x/BD,vx,vy,ang:Math.atan2(vx,vy)*180/Math.PI,rollAt:roll,wf,ws};
}
/* 平均の球速が、ねらった数字になるように初速を合わせる */
function throwBall(p){let q={...p},r=null;for(let i=0;i<4;i++){r=roll(q);const a=r.p.find(z=>z[1]>=15);if(!a||!(r.t>a[0]))break;const v=(59.4-a[1])*FT/(r.t-a[0])*3.6;r.avg=v;q.speed*=p.speed/v}r=roll(q);const a=r.p.find(z=>z[1]>=15);r.avg=(59.4-a[1])*FT/(r.t-a[0])*3.6;return r}
/* 測った投球の軌道に一番近くなる、回転の向きと曲がりの強さ */
function fitShot(q,P){const F=[20,26,32,38,44,50,55,59].map(f=>{const i=P.findIndex(z=>z[1]>=f),a=P.at(i<0?-2:Math.max(0,i-1)),b=P.at(i);return[f,a[2]+(b[2]-a[2])*Math.min(1,Math.max(0,(f-a[1])/(b[1]-a[1]||1)))]});let b=null;
  const E=(rot,k)=>{const r=roll({...q,rot,k});if(r.gut)return 99;let e=0;for(const[f,x]of F){const z=r.p.find(z=>z[1]>=f);e+=((z?z[2]:r.entry)-x)**2*(f>50?1.6:1)}return Math.sqrt(e/F.length)};
  for(let rot=5;rot<=85;rot+=10)for(const k of[.6,.8,1,1.25,1.5]){const e=E(rot,k);if(!b||e<b.e)b={e,rot,k}}for(const d of[5,2])for(let i=0;i<3;i++)for(const[a,c]of[[d,1],[-d,1],[0,1+d*.02],[0,1-d*.02]]){const rot=Math.min(88,Math.max(2,b.rot+a)),k=Math.min(1.8,Math.max(.4,b.k*c)),e=E(rot,k);if(e<b.e)b={e,rot,k}}return b}
/* ---------- ピン ----------
   上から見た丸どうしの当たりで計算する。飛ばされたピンは、倒れて長くなった分だけ広く当たる */
const PIN=(()=>{const a=12*.0254,L=[];for(let r=0;r<4;r++)for(let i=0;i<=r;i++)L.push([(19.5*BD)+(r/2-i)*a,60*FT+r*a*.866]);return L})();   // 1〜10番（左から）
function pins(r,m=1023){   // m＝立っているピン（2投目は、残ったピンだけ）
  const P=PIN.map(([x,y],i)=>({n:i+1,x,y,vx:0,vy:0,d:0,t:0,a:0,z:m>>i&1?0:9,vz:0,ph:0,s:0})),B={x:r.entry*BD,y:59.4*FT,vx:r.vx,vy:r.vy,ws:r.ws,wf:r.wf},MB=6.8,MP=1.55,RP=.0605,F=[],dt=1/600;let t=0;if(r.gut)return{F:[],down:[],n:0};
  const hit=(p,q,rs,m1,m2,e)=>{const dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy);if(d>=rs||d<1e-6)return 0;const nx=dx/d,ny=dy/d,v=(p.vx-q.vx)*nx+(p.vy-q.vy)*ny,ov=rs-d;const w=m2/(m1+m2);p.x-=nx*ov*w;p.y-=ny*ov*w;q.x+=nx*ov*(1-w);q.y+=ny*ov*(1-w);if(v<=0)return 0;const j=(1+e)*v/(1/m1+1/m2),tx=-ny,ty=nx,vt=(p.vx-q.vx)*tx+(p.vy-q.vy)*ty,f=Math.max(-.12*j,Math.min(.12*j,vt/(1/m1+1/m2)*.3));p.vx-=(j*nx+f*tx)/m1;p.vy-=(j*ny+f*ty)/m1;q.vx+=(j*nx+f*tx)/m2;q.vy+=(j*ny+f*ty)/m2;return v};
  const fall=(p,v)=>{if(!p.d&&v>.32){p.d=1;p.t=0;p.vz=Math.min(2.4,.25+v*.28);p.s=(p.n*37%7-3)*1.3}},rad=p=>RP*(p.d?1+Math.min(1,p.t/.2)*GP:1),W=39*BD;
  for(let i=0;i<600*2.4;i++){t+=dt;
    if(B.y<63.6*FT){B.x+=B.vx*dt;B.y+=B.vy*dt;const ux=B.vx-B.ws,uy=B.vy-B.wf,u=Math.hypot(ux,uy);if(u>.08){const a=.2*GR*dt;B.vx-=a*ux/u;B.vy-=a*uy/u}for(const p of P)if(p.z<.24){const v=hit(B,p,BR+RP*(p.d?1.25:1),MB,MP,GE);if(v)fall(p,v)}}
    else{B.y+=B.vy*dt;B.z=(B.z||0)-1.6*dt}
    for(let a=0;a<10;a++)for(let b=a+1;b<10;b++){const p=P[a],q=P[b];if(!p.d&&!q.d||Math.abs(p.z-q.z)>.3)continue;const v=hit(p,q,rad(p)+rad(q),MP,MP,.62);if(v){fall(p,v);fall(q,v)}}
    for(const p of P){if(!p.d)continue;p.t+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vz-=GR*dt;p.z+=p.vz*dt;if(p.z<0){p.z=0;p.vz=p.vz<-.6?-p.vz*.35:0}const sp=Math.hypot(p.vx,p.vy),f=(p.z>0?0:.35*GR)*dt;if(sp>f){p.vx-=p.vx/sp*f;p.vy-=p.vy/sp*f}else p.vx=p.vy=0;
      if(sp>.05&&p.a<.05)p.ph=Math.atan2(p.vx,p.vy);p.a=Math.min(1.571,p.a+(3+sp*2.2)*dt*(p.t<.5?1:1.6));p.ph+=p.s*dt*Math.min(1,sp);
      if(p.y<64.6*FT){if(p.x<-.235){p.x=-.235;p.vx=Math.abs(p.vx)*.62}if(p.x>W+.235){p.x=W+.235;p.vx=-Math.abs(p.vx)*.62}}if(p.y>64.4*FT&&p.vy>0){p.vy*=.9}}
    if(i%10===0)F.push({t:+t.toFixed(3),b:[B.x,B.y,B.z||0],p:P.map(p=>[p.x,p.y,p.z,p.a,p.ph])})}
  const down=P.filter(p=>p.d).map(p=>p.n);return{F,down,n:down.length}}
const GP=.45,GE=.5;
if(typeof module!=='undefined')module.exports={fitShot,roll,throwBall,pins,oilType,oilHex,OILS,BALLS,PIN};
