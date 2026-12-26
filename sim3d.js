'use strict';
/* シミュレーターの3D表示。外の部品は使わず、キャンバスに遠い物から順に描く。
   座標（m）：X＝右、Y＝ピンの方向、Z＝上。レーンの真ん中がX＝0 */
const LW2=39*.02703/2,GW=.235,DECK=60*.3048,V3={sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm:a=>{const n=Math.hypot(...a)||1;return a.map(v=>v/n)}};
const PROF=[[0,.0258],[.019,.031],[.057,.0496],[.114,.0605],[.16,.054],[.2,.036],[.254,.0228],[.29,.0266],[.343,.0323],[.368,.022],[.381,.004]];
function cam3(pos,look,w,h,f){const F=V3.norm(V3.sub(look,pos)),R=V3.norm(V3.cross(F,[0,0,1])),U=V3.cross(R,F);return{pos,F,R,U,f,cx:w/2,cy:h/2,w,h}}
const toC=(C,p)=>{const d=V3.sub(p,C.pos);return[V3.dot(d,C.R),V3.dot(d,C.U),V3.dot(d,C.F)]},scr=(C,q)=>[C.cx+q[0]*C.f/q[2],C.cy-q[1]*C.f/q[2]];
function poly3(c,C,P,fill,stroke,lw=1){ // カメラの後ろ側は切り落とす
  const N=.08,Q=P.map(p=>toC(C,p)),O=[];for(let i=0;i<Q.length;i++){const a=Q[i],b=Q[(i+1)%Q.length];if(a[2]>=N)O.push(a);if((a[2]<N)!==(b[2]<N)){const k=(N-a[2])/(b[2]-a[2]);O.push([a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,N])}}
  if(O.length<3)return;c.beginPath();O.forEach((q,i)=>{const s=scr(C,q);i?c.lineTo(...s):c.moveTo(...s)});c.closePath();if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke()}}
function pin3(c,C,p,refl){ // p＝[x,y,z,傾き,向き]
  const s=refl?-1:1,B=[p[0],p[1],p[2]*s],D=[Math.sin(p[3])*Math.sin(p[4]),Math.sin(p[3])*Math.cos(p[4]),Math.cos(p[3])*s],lift=.05*Math.sin(p[3])*s,A=PROF.map(([h,r])=>{const q=toC(C,[B[0]+D[0]*(h-.114*Math.sin(p[3])),B[1]+D[1]*(h-.114*Math.sin(p[3])),B[2]+D[2]*h+lift]);if(q[2]<.1)return null;const e=scr(C,q);return[e[0],e[1],r*C.f/q[2]]});if(A.some(a=>!a))return;
  const a=A[0],b=A.at(-1),l=Math.hypot(b[0]-a[0],b[1]-a[1]),bel=A[3];let nx,ny;if(l<bel[2]*.4){nx=1;ny=0}else{nx=-(b[1]-a[1])/l;ny=(b[0]-a[0])/l}if(nx<0||(nx===0&&ny<0)){nx=-nx;ny=-ny}
  const g=c.createLinearGradient(bel[0]-nx*bel[2],bel[1]-ny*bel[2],bel[0]+nx*bel[2],bel[1]+ny*bel[2]);g.addColorStop(0,'#b9bfce');g.addColorStop(.28,'#ffffff');g.addColorStop(.62,'#eef0f6');g.addColorStop(1,'#8b92a6');c.globalAlpha=refl?.26:1;c.fillStyle=g;
  c.beginPath();A.forEach((q,i)=>i?c.lineTo(q[0]+nx*q[2],q[1]+ny*q[2]):c.moveTo(q[0]+nx*q[2],q[1]+ny*q[2]));for(const q of A.slice().reverse())c.lineTo(q[0]-nx*q[2],q[1]-ny*q[2]);c.closePath();c.fill();if(l<bel[2]*3)for(const i of[3,8]){c.beginPath();c.arc(A[i][0],A[i][1],A[i][2],0,7);c.fill()}
  if(l>bel[2]*1.2){c.strokeStyle='#d8263f';c.lineWidth=Math.max(.7,bel[2]*.16);for(const k of[.25,.75]){const q=A[6],z=A[7],x=q[0]+(z[0]-q[0])*k,y=q[1]+(z[1]-q[1])*k,r=q[2]+(z[2]-q[2])*k;c.beginPath();c.moveTo(x-nx*r,y-ny*r);c.lineTo(x+nx*r,y+ny*r);c.stroke()}}c.globalAlpha=1}
function ball3(c,C,p,ph,ax,col,refl){
  const R=.1085,q=toC(C,[p[0],p[1],(p[2]+R)*(refl?-1:1)]);if(q[2]<.15)return;const[x,y]=scr(C,q),r=R*C.f/q[2];c.globalAlpha=refl?.3:1;
  if(!refl){const s=toC(C,[p[0],p[1],0]);if(s[2]>.1&&p[2]>-.02){const[a,b]=scr(C,s);c.fillStyle='rgba(0,0,0,.35)';c.beginPath();c.ellipse(a,b,r*.8,r*.22,0,0,7);c.fill()}}
  const g=c.createRadialGradient(x-r*.35,y-r*.45,r*.08,x,y,r);g.addColorStop(0,'#fff');g.addColorStop(.16,col[0]);g.addColorStop(.7,col[1]);g.addColorStop(1,'#07070f');c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,7);c.fill();
  if(!refl){const rot=v=>{const k=ax,cs=Math.cos(ph),sn=Math.sin(ph),d=V3.dot(k,v),X=V3.cross(k,v);return v.map((a,i)=>a*cs+X[i]*sn+k[i]*d*(1-cs))},toCam=V3.norm(V3.sub(C.pos,[p[0],p[1],p[2]+R])),dot=(v,s,f)=>{const n=rot(V3.norm(v)),z=V3.dot(n,toCam);if(z<.12)return;const e=scr(C,toC(C,[p[0]+n[0]*R,p[1]+n[1]*R,p[2]+R+n[2]*R]));c.fillStyle=f;c.beginPath();c.ellipse(e[0],e[1],r*s,r*s*(.35+.65*z),0,0,7);c.fill()};
    dot([.13,-.6,.8],.1,'#05050a');dot([-.13,-.6,.8],.1,'#05050a');dot([0,-.95,.35],.12,'#05050a');dot([-.8,.4,.45],.16,'#ffffffcc');dot([.7,.6,-.35],.2,col[0]+'aa')}c.globalAlpha=1}
/* 大迫力：転がっている間は、床すれすれでボールの前を下がりながら見上げる → 当たる直前にピンの横へ回る → スローで回り込む */
function bigCam(o,Q,X,w,h){
  const L=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k),S=k=>{k=Math.min(1,Math.max(0,k));return k*k*(3-2*k)},bx=X(o.ball[0]),by=o.ball[1],s=Q.side,f=Math.max(w*1.0,h*.62);
  if(Q.gut){const k=S(Q.k),p=L([bx+s*-.55,by+1.5,.1],[bx-s*.75,by+1.25,.42],k);return cam3(p,[bx,by,.02],w,h,f*1.1)}
  const near=.92-.42*Math.min(1,by/DECK),p0=[bx-s*.13,by+near,.035],l0=[bx+s*.02,by,.15],an=-.95+Q.a*1.5,rad=1.75-.2*Math.min(1,Q.a*1.4),V=o.pins.filter(q=>q[1]<DECK+1.25),m=(i,d)=>V.length?V.reduce((a,q)=>a+(i?q[1]:X(q[0])),0)/V.length:d,fx=m(0,0)*.75,fy=DECK+.42+(m(1,DECK+.42)-DECK-.42)*.6,p1=[s*-Math.cos(an)*rad,DECK+.35+Math.sin(an)*rad,.16+Q.a*.66],l1=[fx,fy,.17-.05*Q.a],k=S(Q.k),z=Q.shake||0,n=q=>(Math.sin(q*91.7+Q.t*63)*.6+Math.sin(q*37.1+Q.t*117)*.4)*z;
  const p=L(p0,p1,k),l=L(l0,l1,k);return cam3([p[0]+n(1)*.05,p[1]+n(2)*.05,Math.max(.03,p[2]+n(3)*.04)],[l[0]+n(4)*.05,l[1],l[2]+n(5)*.05],w,h,f*(1+.08*k));
}
/* 1コマ描く。o:{view,oil,hand,theme,path,ball:[x,y,z],phase,axis,pins,prog} x は右端からの枚数ではなく m（左が＋） */
function scene3(cv,o){
  const w=cv.clientWidth,h=cv.clientHeight,r=Math.min(2,devicePixelRatio||1);if(!w||!h)return;if(cv.width!==Math.round(w*r)||cv.height!==Math.round(h*r)){cv.width=Math.round(w*r);cv.height=Math.round(h*r)}
  const c=cv.getContext('2d');c.setTransform(r,0,0,r,0,0);const X=x=>LW2-x,u=Math.min(1,Math.max(0,o.prog)),e=u*u*(3-2*u),T=o.theme;
  const Q=o.big,side=Q&&Q.side||1;let C;
  if(o.view==='aud')C=cam3([1.5-e*.75,-6+e*19.3,2.9-e*1.3],[0,11+e*7.4,.25],w,h,Math.max(w*2.1,h*1.25)*(1-e*.18));
  else if(o.view==='pin')C=cam3([1.75,DECK-1.75,.95],[-.02,DECK+.42,.12],w,h,Math.max(w*1.05,h*.72));
  else if(Q)C=bigCam(o,Q,X,w,h);
  else C=cam3([X(o.lay)*.55,-2.3+e*4.6,1.62-e*.1],[0,9+e*9.3,.1-e*.05],w,h,Math.max(w*1.65,h*.98)*(1+e*.75));   // 投げる人の目の高さ。奥へ行くほど、ゆるく寄る
  const bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#05060f');bg.addColorStop(1,'#12142a');c.fillStyle=bg;c.fillRect(0,0,w,h);
  const Y1=DECK+1.15,q=(a,b,y0,y1,z=0)=>[[a,y0,z],[b,y0,z],[b,y1,z],[a,y1,z]];
  // 奥の壁、となりのレーン、助走路
  if(Q){poly3(c,C,[[-7,-7,0],[7,-7,0],[7,-7,4],[-7,-7,4]],'#0b0d20');for(let i=-3;i<=3;i++){poly3(c,C,[[i*1.6-.5,-6.9,2.5],[i*1.6+.5,-6.9,2.5],[i*1.6+.5,-6.9,2.62],[i*1.6-.5,-6.9,2.62]],T.edge);poly3(c,C,[[i*1.6-.05,-6,3.3],[i*1.6+.05,-6,3.3],[i*1.6+.05,DECK,3.3],[i*1.6-.05,DECK,3.3]],'rgba(150,170,255,.28)')}}
  poly3(c,C,[[-6,Y1+.3,-.2],[6,Y1+.3,-.2],[6,Y1+.3,3.2],[-6,Y1+.3,3.2]],'#0a0b18');
  for(const s of[-1,1]){const a=s*(LW2+GW*2+.26),b=a+s*LW2*2;poly3(c,C,q(Math.min(a,b),Math.max(a,b),0,DECK+.9,-.002),T.side);poly3(c,C,q(s*(LW2+GW),s*(LW2+GW+.26),0,DECK+.9,.02),'#23263a')}
  poly3(c,C,q(-6,6,-9,0),T.app);
  // 奥の穴に落ちるボールは、レーンより先に描く（レーンの奥のふちに隠れる）
  const pit=o.ball[1]>DECK+.9;if(pit&&o.ball[2]>-.6)ball3(c,C,[X(o.ball[0]),o.ball[1],o.ball[2]],o.phase,o.axis,T.ball);
  // 溝とレーン
  for(const s of[-1,1])poly3(c,C,q(Math.min(s*LW2,s*(LW2+GW)),Math.max(s*LW2,s*(LW2+GW)),0,DECK+.95,-.05),'#15172a');
  poly3(c,C,q(-LW2,LW2,0,DECK+.95),T.lane);for(let i=0;i<39;i+=2)poly3(c,C,q(LW2-(i+1)*.02703,LW2-i*.02703,0,DECK+.95),'rgba(0,0,0,.055)');
  if(o.oil)for(let j=0;j<20;j++){const y0=j*3,ft=y0+1.5;for(let i=0;i<13;i++){let v=0;for(let a=0;a<3;a++)v+=oilAt(o.oil,i*3+a+.5,ft)/3;if(v<.06)continue;poly3(c,C,q(LW2-(i*3+3)*.02703,LW2-i*3*.02703,y0*.3048,(y0+3)*.3048,.001),`rgba(${T.oil},${(v*.42).toFixed(2)})`)}}
  poly3(c,C,q(-LW2,LW2,-.02,.02,.002),'#111');[4.5,9.5,14.5,19.5,24.5,29.5,34.5].forEach((b,i)=>{const y=(15.8-Math.abs(i-3)*.5)*.3048,x=X(b*.02703);poly3(c,C,[[x-.02,y-.09,.002],[x+.02,y-.09,.002],[x,y+.09,.002]],T.arrow)});
  if(o.path&&o.path.length>1){for(let i=1;i<o.path.length;i++){const a=o.path[i-1],b=o.path[i],xa=X(a[2]*.02703),xb=X(b[2]*.02703),t=.028;poly3(c,C,[[xa-t,a[1]*.3048,.004],[xa+t,a[1]*.3048,.004],[xb+t,b[1]*.3048,.004],[xb-t,b[1]*.3048,.004]],T.line)}}
  // ピンの左右の壁
  for(const s of[-1,1])if(!(o.view==='pin'&&s>0)&&!(Q&&s===-Q.side))poly3(c,C,[[s*(LW2+GW),DECK-.35,-.06],[s*(LW2+GW),Y1+.3,-.06],[s*(LW2+GW),Y1+.3,.75],[s*(LW2+GW),DECK-.35,.75]],'#1a1c2e');
  const P=o.pins.map(p=>[X(p[0]),p[1],p[2],p[3],-p[4]]),B=[X(o.ball[0]),o.ball[1],o.ball[2]];for(const p of P)if(p[2]<.05&&p[3]<.3)pin3(c,C,p,true);if(B[1]<DECK+.9)ball3(c,C,B,0,o.axis,T.ball,true);
  const L=P.filter(p=>p[1]<Y1+.25).map(p=>({d:toC(C,[p[0],p[1],p[2]])[2],f:()=>pin3(c,C,p)}));if(!pit&&B[2]>-.5)L.push({d:toC(C,B)[2],f:()=>ball3(c,C,B,o.phase,o.axis,T.ball)});L.sort((a,b)=>b.d-a.d).forEach(z=>z.f());
  if(o.view!=='pin'&&!Q){const m=[[-LW2-GW-.13,DECK-.45,.62],[LW2+GW+.13,DECK-.45,.62],[LW2+GW+.13,DECK-.45,1.15],[-LW2-GW-.13,DECK-.45,1.15]];poly3(c,C,[[-6,DECK-.44,.62],[6,DECK-.44,.62],[6,DECK-.44,1.15],[-6,DECK-.44,1.15]],'#14162b');poly3(c,C,m,T.mask,T.edge,1.5);const a=scr(C,toC(C,[0,DECK-.45,.8])),z=C.f/toC(C,[0,DECK-.45,.8])[2];c.fillStyle='#fff';c.textAlign='center';c.font=`italic 900 ${(.26*z).toFixed(1)}px system-ui,sans-serif`;c.fillText('STRIKON',a[0],a[1])}
  if(Q&&Q.flash>0){c.fillStyle=`rgba(255,255,255,${(Q.flash*.85).toFixed(3)})`;c.fillRect(0,0,w,h)}
  if(Q&&Q.k>.5&&!Q.gut){const b=h*.075*Math.min(1,(Q.k-.5)*3)*(Q.bar??1);c.fillStyle='#000';c.fillRect(0,0,w,b);c.fillRect(0,h-b,w,b)}
}
