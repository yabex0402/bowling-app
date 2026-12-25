'use strict';
/* ボウリング分析の計算部分。画面とは別に動く（Web Worker）。 */
const FAR_FT=58,PIN_FT=59.4;                       // ガイド線の奥側 / 1番ピンに当たる位置（ファウルラインからのフィート）
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const median=a=>{const b=Float64Array.from(a).sort(),n=b.length;return n?(b[(n-1)>>1]+b[n>>1])/2:0};

/* 4点の対応から変換式を作る */
function homography(src,dst){
  const A=[];for(let i=0;i<4;i++){const[x,y]=src[i],[u,v]=dst[i];A.push([x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v])}
  for(let c=0;c<8;c++){let p=c;for(let r=c+1;r<8;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;[A[c],A[p]]=[A[p],A[c]];if(Math.abs(A[c][c])<1e-12)return null;
    for(let r=0;r<8;r++)if(r!==c){const k=A[r][c]/A[c][c];for(let j=c;j<9;j++)A[r][j]-=k*A[c][j]}}
  const h=A.map((r,i)=>r[8]/r[i]);
  return(x,y)=>{const w=h[6]*x+h[7]*y+1;return[(h[0]*x+h[1]*y+h[2])/w,(h[3]*x+h[4]*y+h[5])/w]};
}

/* 重み付き最小二乗（deg次式） */
function polyfit(t,v,w,deg){
  const n=deg+1,M=Array.from({length:n},()=>new Float64Array(n+1));
  for(let i=0;i<t.length;i++){const p=[1];for(let k=1;k<2*n;k++)p.push(p[k-1]*t[i]);for(let r=0;r<n;r++){for(let c=0;c<n;c++)M[r][c]+=w[i]*p[r+c];M[r][n]+=w[i]*p[r]*v[i]}}
  for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;[M[c],M[p]]=[M[p],M[c]];if(Math.abs(M[c][c])<1e-12)return null;
    for(let r=0;r<n;r++)if(r!==c){const k=M[r][c]/M[c][c];for(let j=c;j<=n;j++)M[r][j]-=k*M[c][j]}}
  return M.map((r,i)=>r[n]/r[i]);
}
const poly=(q,t)=>q.reduceRight((s,c)=>s*t+c,0);

/* ---------- 投球の分析 ---------- */
class Analyzer{
  constructor(c){ // c:{w,h,guide:{fl,fr,bl,br}} 切り出した画像の大きさと、その中のガイド位置
    Object.assign(this,c);this.cw=c.w>>1;this.ch=c.h>>1;this.F=[];this.T=[];
    const g=c.guide;this.map=homography([g.fl,g.fr,g.bl,g.br],[[39,0],[0,0],[39,FAR_FT],[0,FAR_FT]]);
    const ln=(a,b)=>y=>a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]);
    this.xl=ln(g.fl,g.bl);this.xr=ln(g.fr,g.br);this.farY=(g.bl[1]+g.br[1])/2;this.nearY=(g.fl[1]+g.fr[1])/2;this.farW=g.br[0]-g.bl[0];
  }
  add(rgba,t){
    const{w,h,cw,ch}=this,Y=new Uint8Array(w*h),C=new Uint8Array(cw*ch*2);
    for(let i=0,j=0;i<w*h;i++,j+=4)Y[i]=(rgba[j]*77+rgba[j+1]*150+rgba[j+2]*29)>>8;
    for(let y=0,k=0;y<ch;y++)for(let x=0;x<cw;x++,k+=2){
      const a=(y*2*w+x*2)*4,b=a+w*4,r=rgba[a]+rgba[a+4]+rgba[b]+rgba[b+4],g=rgba[a+1]+rgba[a+5]+rgba[b+1]+rgba[b+5],l=rgba[a+2]+rgba[a+6]+rgba[b+2]+rgba[b+6],yy=(r*77+g*150+l*29)>>8;
      C[k]=clamp(128+(l-yy)*.141,0,255);C[k+1]=clamp(128+(r-yy)*.178,0,255);
    }
    this.F.push({Y,C});this.T.push(t);
  }
  /* 手ぶれ：ピンより上の壁の模様で、最初のコマからのずれを測る */
  align(){
    const{w,h,F}=this,R=F[0].Y,S=20,yb=Math.floor(this.farY-this.farW*.5),bl=[];
    for(let y=8;y+S<yb-6;y+=S>>1)for(let x=8;x+S<w-8;x+=S){let gx=0,gy=0;
      for(let j=0;j<S;j+=2)for(let i=0;i<S;i+=2){const p=(y+j)*w+x+i;gx+=Math.abs(R[p+1]-R[p-1]);gy+=Math.abs(R[p+w]-R[p-w])}bl.push([Math.min(gx,gy),x,y])}
    bl.sort((a,b)=>b[0]-a[0]);const B=bl.filter(b=>b[0]>500).slice(0,18);let px=0,py=0;this.shift=[[0,0]];
    if(B.length<4){for(let i=1;i<F.length;i++)this.shift.push([0,0]);return}
    for(let f=1;f<F.length;f++){
      const Y=F[f].Y,X=[],Z=[];
      for(const[,x,y]of B){let best=1e9,bx=0,by=0;const E=new Map();
        const sad=(dx,dy)=>{const k=dx*99+dy;if(E.has(k))return E.get(k);let s=0;if(x+dx<1||y+dy<1||x+dx+S>=w||y+dy+S>=h)s=1e9;else for(let j=0;j<S;j+=2)for(let i=0;i<S;i+=2)s+=Math.abs(R[(y+j)*w+x+i]-Y[(y+dy+j)*w+x+dx+i]);E.set(k,s);return s};
        const cx=Math.round(px),cy=Math.round(py);
        for(let dy=cy-4;dy<=cy+4;dy++)for(let dx=cx-4;dx<=cx+4;dx++){const s=sad(dx,dy);if(s<best){best=s;bx=dx;by=dy}}
        const sub=(a,b,c)=>{const d=a+c-2*b;return d>0?clamp((a-c)/(2*d),-.5,.5):0};
        if(best<100*22){X.push(bx+sub(sad(bx-1,by),best,sad(bx+1,by)));Z.push(by+sub(sad(bx,by-1),best,sad(bx,by+1)))}}
      if(X.length>=4){const mx=median(X),my=median(Z);if(X.filter((v,i)=>Math.hypot(v-mx,Z[i]-my)<1).length>=X.length*.4){px=mx;py=my}}
      this.shift.push([px,py]);
      if(Math.abs(px)>.12||Math.abs(py)>.12){F[f].Y=warp(Y,w,h,1,px,py);F[f].C=warp(F[f].C,this.cw,this.ch,2,px/2,py/2)}
    }
  }
  /* ボールのいない背景。まわり1画素の幅を持たせ、ちらつきを無視する */
  background(i0,i1){
    const{w,h,cw,ch,F}=this,n=Math.min(25,i1-i0),id=Array.from({length:n},(_,k)=>i0+Math.floor((i1-i0)*(k+.5)/n)),v=new Uint8Array(n);
    const med=(key,len)=>{const o=new Uint8Array(len),S=id.map(i=>F[i][key]);for(let p=0;p<len;p++){for(let k=0;k<n;k++){const a=S[k][p];let j=k;while(j&&v[j-1]>a){v[j]=v[j-1];j--}v[j]=a}o[p]=v[n>>1]}return o};
    const env=(A,W,H,c)=>{const lo=new Uint8Array(A.length),hi=new Uint8Array(A.length);for(let y=0;y<H;y++)for(let x=0;x<W;x++)for(let q=0;q<c;q++){let a=255,b=0;
      for(let j=Math.max(0,y-1);j<=Math.min(H-1,y+1);j++)for(let i=Math.max(0,x-1);i<=Math.min(W-1,x+1);i++){const z=A[(j*W+i)*c+q];if(z<a)a=z;if(z>b)b=z}lo[(y*W+x)*c+q]=a;hi[(y*W+x)*c+q]=b}return{lo,hi}};
    this.bgY=env(med('Y',w*h),w,h,1);this.bgC=env(med('C',cw*ch*2),cw,ch,2);
  }
  /* 1コマの中で、ボールらしい丸を最大10個さがす */
  candidates(f){
    const{w,h,cw,ch}=this,{Y,C}=this.F[f],W1=w+1;
    const I=this.I||(this.I=new Float64Array(W1*(h+1))),L=this.L||(this.L=new Float64Array(W1*(h+1)));
    for(let y=0;y<h;y++){let a=0,b=0;const cy=Math.min(ch-1,y>>1)*cw;for(let x=0;x<w;x++){
      const p=y*w+x,v=Y[p],q=(cy+Math.min(cw-1,x>>1))*2;
      let d=1.5*(v>this.bgY.hi[p]?v-this.bgY.hi[p]:v<this.bgY.lo[p]?this.bgY.lo[p]-v:0);
      for(let k=0;k<2;k++){const u=C[q+k];d+=1.5*(u>this.bgC.hi[q+k]?u-this.bgC.hi[q+k]:u<this.bgC.lo[q+k]?this.bgC.lo[q+k]-u:0)}
      a+=d>36?1:d/36;b+=v;const o=(y+1)*W1+x+1;I[o]=I[o-W1]+a;L[o]=L[o-W1]+b}}
    const box=(S,x0,y0,x1,y1)=>{x0=clamp(Math.round(x0),0,w-1);x1=clamp(Math.round(x1),x0+1,w);y0=clamp(Math.round(y0),0,h-1);y1=clamp(Math.round(y1),y0+1,h);
      return(S[y1*W1+x1]-S[y0*W1+x1]-S[y1*W1+x0]+S[y0*W1+x0])/((x1-x0)*(y1-y0))};
    const out=[];
    for(let y=this.farY-this.farW*.03;y<this.nearY;){
      const a=this.xl(y),b=this.xr(y),r=.1024*(b-a),st=Math.max(1,r/7);
      for(let x=Math.max(2,a);x<=Math.min(w-3,b);x+=st){
        const c=y-r,q=r*.68;
        const inn=(box(I,x-q,c-q,x+q,c+q)*2+box(I,x-r*.93,c-r*.33,x+r*.93,c+r*.33)+box(I,x-r*.33,c-r*.93,x+r*.33,c+r*.93))/4;
        if(inn<.22)continue;
        const ring=Math.max(box(I,x-r*1.55,c-r*.5,x-r*1.13,c+r*.4),box(I,x+r*1.13,c-r*.5,x+r*1.55,c+r*.4),box(I,x-r*.45,c-r*1.55,x+r*.45,c-r*1.13));
        const dk=(box(L,x-r*.5,y+r*.05,x+r*.5,y+r*.4)-box(L,x-q,c-q,x+q,c+q))/255;
        const s=inn-ring+.8*clamp(dk,-.25,.6);if(s>.2)out.push({x,y,r,s});
      }
      y+=Math.max(1,r/9);
    }
    out.sort((a,b)=>b.s-a.s);const K=[];
    for(const c of out){if(K.length>=10)break;if(K.every(k=>Math.hypot(k.x-c.x,k.y-c.y)>k.r*.7))K.push(c)}
    for(const c of K){[c.b,c.ft]=this.map(c.x,c.y);c.n=Math.abs(this.map(c.x,c.y-1)[1]-c.ft)*1.6+.3}
    return K;
  }
  /* コマをまたいで、レーンを奥へ進む一番自然なつながりを選ぶ */
  link(C){
    const T=this.T;let best=null;
    for(let f=0;f<C.length;f++)for(const c of C[f]){
      c.v=c.ft<24?c.s-.25:-1e9;c.p=null;c.f=f;
      for(let g=f-1,sk=0;g>=0&&T[f]-T[g]<.34;g--,sk++)for(const d of C[g]){if(d.v<-1e8)continue;
        const dt=T[f]-T[g],df=c.ft-d.ft,ns=(c.n+d.n)*.8;if(df<9*dt-ns||df>46*dt+ns||Math.abs(c.b-d.b)>34*dt+1.4)continue;
        const v=d.v+c.s-.25-sk*.06-.012*Math.abs(c.b-d.b);if(v>c.v){c.v=v;c.p=d}}
      if(c.ft>46&&c.v>-1e8&&(!best||c.v>best.v))best=c;
    }
    if(!best)return null;const P=[];for(let c=best;c;c=c.p)P.unshift(c);return P;
  }
  run(progress=()=>{}){
    const n=this.F.length,fail=(code)=>({ok:false,code});if(n<20)return fail('short');
    this.align();progress(.25);let P=null;
    for(const end of[.6,1]){
      this.background(0,Math.max(12,Math.floor(n*end)));const C=[];
      for(let f=0;f<n;f++){C.push(this.candidates(f));if(f%20===0)progress(.3+(end===1?.35:0)+.35*f/n)}
      const Q=this.link(C);if(Q&&Q.length>=10&&(!P||Q.at(-1).v>P.at(-1).v))P=Q;if(P&&P.at(-1).v/P.length>.25)break;
    }
    if(!P)return fail('notfound');
    const T=this.T,pt=P.map(c=>({t:T[c.f],ft:c.ft,b:c.b,s:c.s,f:c.f,x:c.x,y:c.y,r:c.r})).filter(p=>p.ft>10.5);
    // ピンが動いた瞬間をさがし、それより後は使わない
    const mid=pt.filter(p=>p.ft>13&&p.ft<48),q0=mid.length>7?polyfit(mid.map(p=>p.t-mid[0].t),mid.map(p=>p.ft),mid.map(p=>1/(.5+p.ft/20)),1):null;
    if(!q0||q0[1]<10)return fail('notfound');
    const est0=mid[0].t+(PIN_FT-q0[0])/q0[1],hit=this.impact(est0,pt.filter(p=>p.t<=est0));
    const cut=hit!=null?pt.findIndex(p=>p.t>hit+.01):pt.findIndex(p=>p.ft>=57)+3;if(cut>3)pt.length=Math.min(pt.length,cut);
    if(pt.length<10)return fail('notfound');
    const t0=pt[0].t,fit=(anchor)=>{let W=pt.map(p=>p.ft<13||p.ft>60?0:1/(.5+p.ft/20)),q=null;
      for(let k=0;k<4;k++){const t=pt.map(p=>p.t-t0),v=pt.map(p=>p.ft),w=W.slice();if(anchor!=null){t.push(anchor-t0);v.push(PIN_FT);w.push(6)}
        q=polyfit(t,v,w,anchor!=null?2:1);if(!q)return null;W=pt.map(p=>{const e=Math.abs(poly(q,p.t-t0)-p.ft)/(1+p.ft/22);return(p.ft<13||p.ft>60?0:1)/(.5+p.ft/20)*(e<1?1:1/(e*e*e))})}return q};
    const q1=fit(null);if(!q1||q1[1]<12||q1[1]>42)return fail('speed');
    const est=t0+(PIN_FT-q1[0])/q1[1],tHit=hit??est;
    const q=fit(tHit)||q1,ftAt=t=>poly(q,t-t0);
    // 横位置は、近くのコマの平均的な流れでなめらかにする
    const bAt=(t)=>{t=Math.min(t,pt.at(-1).t+.03);const A=pt.filter(p=>p.t<=tHit+.02&&Math.abs(p.t-t)<.4);const s=polyfit(A.map(p=>p.t-t),A.map(p=>p.b),A.map(p=>Math.exp(-(((p.t-t)/.18)**2))*Math.max(.05,p.s)),A.length>=6?2:1);return s?s[0]:pt.reduce((a,p)=>Math.abs(p.t-t)<Math.abs(a.t-t)?p:a).b};
    let ts=t0;while(ts<tHit&&ftAt(ts)<11)ts+=.005;
    const N=60,out=[];for(let i=0;i<N;i++){const t=ts+(tHit-ts)*i/(N-1);out.push([+(t-ts).toFixed(3),+clamp(ftAt(t),0,PIN_FT).toFixed(2),+clamp(bAt(t),0,39).toFixed(2)])}
    let t15=ts;while(t15<tHit&&ftAt(t15)<15)t15+=.002;
    const speed=(PIN_FT-Math.max(15,ftAt(t15)))/(tHit-t15)*1.09728,inWin=T.filter(t=>t>=t0&&t<=pt.at(-1).t).length,cover=pt.length/inWin;
    let gap=0;for(let i=1;i<pt.length;i++)gap=Math.max(gap,pt[i].t-pt[i-1].t);
    const res=median(pt.filter(p=>p.ft>13&&p.ft<58).map(p=>Math.abs(ftAt(p.t)-p.ft)));
    if(!(speed>12&&speed<48)||cover<.5||pt[0].ft>24||res>3||(hit==null&&(pt[0].ft>17||pt.at(-1).ft<50||res>1.5)))return fail('unsure');   // あやしい時は数字を出さない
    return{ok:true,speed,arrowB:bAt(t15),entryB:out.at(-1)[2],p:out,cover,gap,res,impact:hit!=null,start:ts,hit:tHit,track:pt,q};
  }
  /* ピンが動き出したコマ */
  impact(est,pt){
    const{w,F,T}=this,last=pt.at(-1),left=last.b<19.5,x0=Math.max(0,Math.round(left?this.guide.bl[0]:(this.guide.bl[0]+this.guide.br[0])/2)),x1=Math.min(w,Math.round(left?(this.guide.bl[0]+this.guide.br[0])/2:this.guide.br[0]));
    const y1=Math.round(this.farY-this.farW*.06),y0=Math.max(0,Math.round(this.farY-this.farW*.36)),m=[];
    for(let f=1;f<F.length;f++){let s=0;const A=F[f].Y,B=F[f-1].Y;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)s+=Math.abs(A[y*w+x]-B[y*w+x]);m.push(s/((y1-y0)*(x1-x0)))}
    const pre=m.filter((_,i)=>T[i+1]>est-1.3&&T[i+1]<est-.35);if(pre.length<5)return null;
    const base=median(pre),sd=1.5*median(pre.map(v=>Math.abs(v-base))),th=base+Math.max(2.5,6*sd,.3*base);
    for(let i=0;i<m.length-2;i++)if(T[i+1]>est-.3&&T[i+1]<est+.9&&m[i]>th&&m[i+1]>th&&m[i+2]>th)return T[i+1];
    return null;
  }
}
function warp(A,w,h,c,sx,sy){
  const o=new Uint8Array(A.length),ix=Math.floor(sx),iy=Math.floor(sy),fx=Math.round((sx-ix)*64),fy=Math.round((sy-iy)*64),a=(64-fx)*(64-fy),b=fx*(64-fy),d=(64-fx)*fy,e=fx*fy;
  for(let y=0;y<h;y++){const y0=clamp(y+iy,0,h-1)*w,y1=clamp(y+iy+1,0,h-1)*w;for(let x=0;x<w;x++){const x0=clamp(x+ix,0,w-1),x1=clamp(x+ix+1,0,w-1);
    for(let q=0;q<c;q++)o[(y*w+x)*c+q]=(A[(y0+x0)*c+q]*a+A[(y0+x1)*c+q]*b+A[(y1+x0)*c+q]*d+A[(y1+x1)*c+q]*e+2048)>>12}}
  return o;
}
/* ---------- レーンの角を自動でさがす ----------
   隣のレーンも含めて、レーンの線はすべて奥の1点（消失点）に集まる。その点を見つけ、画面の中央に近いレーンを選ぶ。 */
function detectLane(rgba,W,H){
  const D=Math.max(W,H);                             // 縦向き・横向きのどちらでも同じ基準にする
  const Y=new Float32Array(W*H);for(let i=0,j=0;i<W*H;i++,j+=4)Y[i]=(rgba[j]*77+rgba[j+1]*150+rgba[j+2]*29)/256;
  const E=[];for(let y=Math.floor(H*.25);y<H-2;y+=1)for(let x=2;x<W-2;x+=1){const p=y*W+x;
    const gx=Y[p+1]-Y[p-1]+.5*(Y[p+1-W]-Y[p-1-W]+Y[p+1+W]-Y[p-1+W]),gy=Y[p+W]-Y[p-W]+.5*(Y[p+W-1]-Y[p-W-1]+Y[p+W+1]-Y[p-W+1]),m=Math.hypot(gx,gy);
    if(m>26&&Math.abs(gx)>.3*m&&Math.abs(gy)>.05*m)E.push([x,y,gx/m,gy/m,Math.min(m,90)])}
  if(E.length<200)return null;
  const st=Math.max(1,Math.floor(E.length/4500)),e=E.filter((_,i)=>i%st===0);
  const vote=(vx,vy)=>{const B=new Float32Array(90);let s=0;for(const[x,y,nx,ny,m]of e){const dx=x-vx,dy=y-vy;if(dy<D*.03||dy>D*.42)continue;const l=Math.hypot(dx,dy),c=Math.abs(dx*nx+dy*ny)/l;if(c<.05)B[Math.floor((Math.atan2(dx,dy)+1.5708)*28.6)]+=m*(1-c/.05)}
    for(const b of B)s+=Math.min(b,700);return s};
  let V=[];for(let vy=H*.2;vy<H*.8;vy+=6)for(let vx=W*.05;vx<W*.95;vx+=6)V.push([vote(vx,vy),vx,vy]);V.sort((a,b)=>b[0]-a[0]);
  const seeds=[];for(const v of V){if(seeds.length>=6)break;if(seeds.every(s=>Math.hypot(s[1]-v[1],s[2]-v[2])>14))seeds.push(v)}
  const at=(x,y)=>{x=clamp(x,0,W-1.01);y=clamp(y,0,H-1.01);const a=x|0,b=y|0,fx=x-a,fy=y-b,p=b*W+a;return(Y[p]*(1-fx)+Y[p+1]*fx)*(1-fy)+(Y[p+W]*(1-fx)+Y[p+W+1]*fx)*fy};
  let best=null;
  for(const sd of seeds){let[sc,vx,vy]=sd;
    for(const d of[2.5,1.2,.6])for(let k=0;k<4;k++){let mv=false;for(const[a,b]of[[d,0],[-d,0],[0,d],[0,-d]]){const s=vote(vx+a,vy+b);if(s>sc){sc=s;vx+=a;vy+=b;mv=true;break}}if(!mv)break}
    const R=laneFromVP(at,W,H,vx,vy);if(R){R.score*=Math.sqrt(sc);if(!best||R.score>best.score)best=R}
  }
  if(!best||best.quality<QMIN)return null;
  // 奥の角は確か。手前の角は、線の全体がレーンの縁にぴったり重なる向きへ直す
  const lw=best.fr[0]-best.fl[0];let edge=1;
  for(const[k,sg]of[['l',1],['r',-1]]){const f0=best['f'+k],b0=best['b'+k];let m=null;
    for(let db=-2.5;db<=2.5;db+=.5)for(let df=-lw*.32;df<=lw*.32;df+=.75){let s=0,hit=0,c=0,third=[0,0,0],tn=[0,0,0];
      for(let i=1;i<=42;i++){const t=i/42,x=b0[0]+db+(f0[0]+df-b0[0]-db)*t,y=b0[1]+(f0[1]-b0[1])*t-1.5,g=1+2.2*t;if(x<g+1||x>W-g-2)continue;const d=sg*(at(x+g,y)-at(x-g,y)),z=Math.min(2,Math.floor(t*3));c++;s+=clamp(d,-20,40);tn[z]++;if(d>6){hit++;third[z]++}}
      if(c<12)continue;const q=(s/c/40+hit/c)*Math.min(...third.map((v,i)=>tn[i]>3?.4+.6*v/tn[i]:.8))-.012*Math.abs(db)-.10*Math.abs(df)/lw;if(!m||q>m.q)m={q,db,df,h:hit/c}}
    if(m){b0[0]+=m.db;f0[0]+=m.df;edge=Math.min(edge,m.h)}else edge=0}
  // 直した縁を使って、ファウルラインの高さをもう一度さがす
  const sl=(best.fl[0]-best.bl[0])/(best.fl[1]-best.bl[1]),sr=(best.fr[0]-best.br[0])/(best.fr[1]-best.br[1]);
  if(sr-sl>.4){const vy=best.bl[1]-(best.br[0]-best.bl[0])/(sr-sl),vx=best.bl[0]-sl*(best.bl[1]-vy),F=ends(at,W,H,vx,vy,sl,sr);
    if(F&&Math.abs(F.far-best.bl[1])<D*.012){best.fl=[vx+sl*(F.foul-vy),F.foul];best.fr=[vx+sr*(F.foul-vy),F.foul]}}
  best.quality*=.4+.75*edge;if(best.quality<QMIN)return null;
  const nw=best.fr[0]-best.fl[0],fw=best.br[0]-best.bl[0];if(!(fw>8&&fw/nw>.13&&fw/nw<.42))return null;
  const n=p=>[p[0]/W,p[1]/H];return{fl:n(best.fl),fr:n(best.fr),bl:n(best.bl),br:n(best.br),quality:best.quality,pins:best.pins};
}
const QMIN=.5,BO=.6,BS=9,BP=.06;
function laneFromVP(at,W,H,vx,vy){
  // u = 消失点から1画素下がったときの横の進み。レーンの縁は u が一定の線になる
  const D=Math.max(W,H),y0=vy+D*.055,y1=Math.min(H-2,vy+D*.17),n=26,U=[],du=.012;
  for(let u=-3.2;u<=3.2;u+=du){let s=0,ok=0,c=0;for(let i=0;i<n;i++){const y=y0+(y1-y0)*i/(n-1),x=vx+u*(y-vy),g=Math.max(1.5,(y-vy)*.05);if(x<g+1||x>W-g-2)continue;c++;const d=at(x+g,y)-at(x-g,y);s+=clamp(d,-45,45);ok+=d>8?1:d<-8?-1:0}
    U.push(c>=n*.35?{u,s:s/c,ok:ok/c,c:c/n}:{u,s:0,ok:0,c:0})}
  const pk=sg=>U.filter((a,i)=>sg*a.ok>.35&&sg*a.s>6&&U.slice(Math.max(0,i-5),i+6).every(b=>sg*b.s<=sg*a.s));
  const Ls=pk(1),Rs=pk(-1);let best=null;
  for(const l of Ls)for(const r of Rs){const s=r.u-l.u;if(s<.55||s>2.4)continue;
    // レーンの中に、縦に続く暗い線（溝）が無いこと
    let bad=0;for(const a of U)if(a.u>l.u+s*.08&&a.u<r.u-s*.08&&Math.abs(a.ok)>BO&&Math.abs(a.s)>BS)bad++;
    const F=ends(at,W,H,vx,vy,l.u,r.u);if(!F)continue;
    const cx=(vx+(l.u+r.u)/2*((F.foul+F.far)/2-vy))/W,q=(l.ok-r.ok)/2*(1-Math.min(.7,bad*BP));
    const X0=u=>vx+u*(F.far-vy),pins=Math.max(...[-1.5,0,1.5].map(d=>pinComb(at,H,X0(l.u),X0(r.u),F.far+d)));
    const sc=q*(.25+Math.min(1.2,pins/50))*Math.exp(-(((cx-.5)*W/(D*.135))**2))*F.q;
    if(!best||sc>best.score){const X=(u,y)=>[vx+u*(y-vy),y];best={score:sc,quality:q*F.q*(.4+Math.min(1,pins/40)),pins,fl:X(l.u,F.foul),fr:X(r.u,F.foul),bl:X(l.u,F.far),br:X(r.u,F.far),vx,vy}}
  }
  return best;
}
/* 奥の線の上に、ピンが7本の縦じま（等間隔）で見えるか */
function pinComb(at,H,xl,xr,far){
  const w=xr-xl;let a=0,b=0,n=0;const lowP=[];for(const h of[.09,.13,.17,.21]){const y=far-w*h;if(y<1)return 0;
    for(let k=-3;k<=3;k++){const v=at(xl+w*(.5+.134*k),y);a+=v;lowP.push(v);n++}for(let k=-3;k<3;k++)b+=at(xl+w*(.5+.134*(k+.5)),y)*7/6;}
  lowP.sort((x,y)=>x-y);return Math.max(0,(a-b)/n*.6+(lowP[4]-b/n)*.4);
}
/* 手前（ファウルライン）と奥（ピンの手前）の位置 */
function ends(at,W,H,vx,vy,ul,ur){
  const D=Math.max(W,H),s=ur-ul,row=y=>{const g=Math.max(1.2,(y-vy)*.045),f=(u,k)=>{const x=vx+u*(y-vy);return x-g<1||x+g>W-2?null:clamp(k*(at(x+g,y)-at(x-g,y)),-10,45)};return[f(ul,1),f(ur,-1)]};
  const lim=Math.min(H-2,vy+D*.5),C=[];for(let y=vy+4;y<lim;y++){const[a,b]=row(y);C.push([y,a,b])}
  // 縁の線が途切れる所＝ファウルライン。左右のうち、はっきりした方を使う
  // 溝の帯が床に変わる、横にそろった明るさの段差
  const stepAt=(y,k)=>{const u0=k===1?ul:ur,sg=k===1?-1:1;let sum=0,ab=0,n=0;for(let i=1;i<=9;i++){const u=u0+sg*s*(.03+.035*i),x=vx+u*(y-vy);if(x<1||x>W-2)continue;const d=(at(x,y+2.5)+at(x,y+4))-(at(x,y-2.5)+at(x,y-4));sum+=d/2;ab+=Math.abs(d)/2;n++}return n<4?null:.5*Math.abs(sum/n)+.5*ab/n};
  const stop=k=>{const b=[];const v=C.map(c=>c[k]);for(let i=Math.round(D*.06);i<C.length-5;i++){const m=Math.max(8,Math.round(i*.22));let A=0,na=0,B=0,on=0,nb=0,all=0,nl=0;
      for(let j=i-m;j<i;j++)if(j>=0&&v[j]!=null){A+=v[j];na++}for(let j=i+1;j<Math.min(C.length,i+1+m);j++)if(v[j]!=null){B+=v[j];on+=v[j]>6?1:0;nb++}for(let j=Math.round(D*.035);j<i;j++)if(v[j]!=null){all+=v[j]>7?1:0;nl++}
      if(na<m*.7||nb<Math.min(m,C.length-i-1)*.6||nb<4||nl<8)continue;const h=stepAt(C[i][0],k);const d=(A/na-Math.max(0,B/nb))*(all/nl)*(1-on/nb)*(h==null?.5:Math.min(1.6,.35+h/22));if(d>1.5)b.push({d,y:C[i][0]})}return b.filter(p=>b.every(q=>Math.abs(q.y-p.y)>D*.012||q.d<=p.d)).sort((x,y)=>y.d-x.d).slice(0,6)};
  const PL=stop(1),PR=stop(2),fs=[];
  for(const p of PL){const m=PR.find(q=>Math.abs(p.y-q.y)<D*.012);fs.push(m?{d:p.d+m.d,y:(p.d*p.y+m.d*m.y)/(p.d+m.d)}:p)}
  for(const q of PR)if(!PL.some(p=>Math.abs(p.y-q.y)<D*.012))fs.push(q);
  // レーンの板（中くらいの明るさ）から、ピンの奥の暗がりに変わる所
  const lo=y=>{const v=[];for(let i=1;i<24;i++){const x=vx+(ul+s*(.06+.88*i/24))*(y-vy);if(x>0&&x<W-1)v.push(at(x,y))}v.sort((a,b)=>a-b);return v.length>8?v[Math.floor(v.length*.09)]:null};
  let best=null;
  for(const f of fs){let far=null;
    for(let y=Math.floor(vy+(f.y-vy)*.4);y>vy+(f.y-vy)*.15;y--){let dn=0,c=0,up=255;for(let k=0;k<5;k++){const v=lo(y+k);if(v!=null){dn+=v;c++}}let uk=1;for(let k=1;k<=4;k++){const v=lo(y-k);if(v!=null&&v<up){up=v;uk=k}}
      if(c<4)continue;dn/=c;if(dn-up>14&&up<dn*.6){far={d:dn-up,y:y-uk+1};break}}
    if(!far)continue;
    const ratio=(far.y-vy)/(f.y-vy);            // 奥と手前の幅の比。カメラが助走の後ろにあれば、だいたい決まる
    const q=clamp(f.d/16,.2,1.3)*clamp(far.d/14,.5,1)*Math.exp(-(((ratio-.25)/.07)**2));
    if(!best||q>best.q)best={foul:f.y,far:far.y,q};
  }
  return best;
}
/* 画面側とのやりとり */
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  let A=null;
  self.onmessage=({data:m})=>{
    try{
      if(m.type==='lane')postMessage({type:'lane',id:m.id,guide:detectLane(new Uint8ClampedArray(m.buf),m.w,m.h)});
      else if(m.type==='init')A=new Analyzer({w:m.w,h:m.h,guide:m.guide});
      else if(m.type==='frame'&&A)A.add(new Uint8ClampedArray(m.buf),m.t);
      else if(m.type==='run'&&A){const r=A.run(p=>postMessage({type:'progress',id:m.id,p}));A=null;delete r.track;postMessage({type:'result',id:m.id,r})}
    }catch(e){A=null;postMessage({type:'error',id:m.id,message:String(e)})}
  };
}
if(typeof module!=='undefined')module.exports={Analyzer,detectLane,homography,median,clamp};
