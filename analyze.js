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

/* ---------- 投球の分析 ----------
   1コマずつ受け取り、その場で計算する。frame() と flush() は、起きたことの一覧を返す。
   ready＝背景の準備ができた / ball＝転がっている位置 / shot＝1投の結果 / miss＝見えたが測れなかった */
class Analyzer{
  constructor(c){ // c:{w,h,guide:{fl,fr,bl,br},lag} 切り出した画像の大きさと、その中のガイド位置。lag＝先のコマまで見てから計算する秒数（動画用）
    Object.assign(this,c);this.lag=c.lag||0;this.cw=c.w>>1;this.ch=c.h>>1;
    const g=c.guide;const LN=[[39,0],[0,0],[39,FAR_FT],[0,FAR_FT]],PX=[g.fl,g.fr,g.bl,g.br];this.map=homography(PX,LN);this.inv=homography(LN,PX);
    const ln=(a,b)=>y=>a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]),lv=(a,b)=>x=>a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);
    this.xl=ln(g.fl,g.bl);this.xr=ln(g.fr,g.br);this.farAt=lv(g.bl,g.br);this.nearAt=lv(g.fl,g.fr);
    this.farY=(g.bl[1]+g.br[1])/2;this.nearY=Math.max(g.fl[1],g.fr[1]);this.farW=g.br[0]-g.bl[0];
    this.ref=null;this.gain=1;this.occ=0;this.cal=null;this.still=null;this.moved=-9;this.dirty=false;this.shift=[0,0];this.keep=[];this.queue=[];this.ring=[];this.lastS=-9;this.bgY=null;this.build=null;this.H=[];this.M=[];this.pend=null;this.quiet=-9;this.last=null;this.n=0;this.dt=1;this.tp=null;
    this.full=null;this.pw=null;this.seed=false;if(c.mem){this.cal=c.mem.cal||null;this.seed=!!this.cal;this.full=c.mem.full||null}   // mem＝同じ位置で撮った、前の投球で分かったこと
  }
  frame(rgba,t){
    const{w,h,cw,ch}=this,F={t,Y:new Uint8Array(w*h),C:new Uint8Array(cw*ch*2)},{Y,C}=F;
    for(let i=0,j=0;i<w*h;i++,j+=4)Y[i]=(rgba[j]*77+rgba[j+1]*150+rgba[j+2]*29)>>8;
    for(let y=0,k=0;y<ch;y++)for(let x=0;x<cw;x++,k+=2){
      const a=(y*2*w+x*2)*4,b=a+w*4,r=rgba[a]+rgba[a+4]+rgba[b]+rgba[b+4],g=rgba[a+1]+rgba[a+5]+rgba[b+1]+rgba[b+5],l=rgba[a+2]+rgba[a+6]+rgba[b+2]+rgba[b+6],yy=(r*77+g*150+l*29)>>8;
      C[k]=clamp(128+(l-yy)*.141,0,255);C[k+1]=clamp(128+(r-yy)*.178,0,255);
    }
    this.align(F);this.n++;
    // ピンのあたりの動き（左半分・右半分）
    const P=this.prev,Z=F.Y,mv=[0,0];if(P){const x0=Math.max(0,Math.round(this.guide.bl[0])),x2=Math.min(w,Math.round(this.guide.br[0])),xm=(x0+x2)>>1;let n=[0,0];
      for(let x=x0;x<x2;x++){const q=x<xm?0:1,f=this.farAt(x),y1=Math.round(f-this.farW*.06),y0=Math.max(0,Math.round(f-this.farW*.36));for(let y=y0;y<y1;y++){mv[q]+=Math.abs(Z[y*w+x]-P[y*w+x]);n[q]++}}mv[0]/=n[0]||1;mv[1]/=n[1]||1}
    this.prev=F.Y;this.M.push([t,mv[0],mv[1]]);while(this.M[0][0]<t-8)this.M.shift();
    // 背景の材料を、まばらに集める
    const hid=this.occ>.14&&t-this.lastS<8;   // 人がレーンの前に立っている間は、背景に入れない
    // 撮影中：ピンのあたりが動いている間（ピンの片づけ、人の横切り）は背景に入れない。落ち着いたら、新しく集め直す
    if(!this.lag&&this.bgY){const m=Math.max(mv[0],mv[1]);if(this.still==null)this.still=median(this.M.slice(1).map(x=>Math.max(x[1],x[2])));if(this.dirty&&t-this.dT>3)this.still=Math.max(this.still,Math.min(3.5,median(this.M.filter(x=>x[0]>t-1).map(x=>Math.max(x[1],x[2])))));   // 映像がざらつく時に、待ち続けないようにする
      if(m<this.still*1.6+1.2)this.still+=.03*(m-this.still);else{if(!this.dirty)this.dT=t;this.moved=t;this.dirty=true}
      if(this.dirty&&t-this.moved>1.1){this.dirty=false;this.ring=[];this.build=null}}
    if(!hid&&!this.dirty&&t-this.lastS>=(this.ring.length<14?.09:this.lag?.16:.3)){this.lastS=t;this.ring.push(F);if(this.ring.length>25)this.ring.shift()}
    this.queue.push(F);const ev=[];
    if(!this.bgY){if(this.ring.length>=14){this.background();ev.push({type:'ready'})}else return ev}
    else if(this.lag)this.rolling();
    else if(this.ring.length>=12&&!this.dirty)this.rolling();
    while(this.queue.length&&this.queue[0].t<=t-this.lag)this.step(this.queue.shift(),ev);
    return ev;
  }
  flush(){const ev=[];if(!this.bgY){if(this.ring.length<6)return[{type:'short'}];this.background()}
    while(this.queue.length)this.step(this.queue.shift(),ev);if(this.pend)this.finish(ev,true);if(this.pw)this.count(null,ev,true);return ev}
  /* 手ぶれ：ピンより上の壁の模様で、最初のコマからのずれを測る */
  align(F){
    const{w,h}=this,S=20,Y=F.Y;
    if(!this.ref){const R=this.ref=Y.slice(),yb=Math.floor(this.farY-this.farW*.5),bl=[];
      for(let y=8;y+S<yb-6;y+=S>>1)for(let x=8;x+S<w-8;x+=S){let gx=0,gy=0;
        for(let j=0;j<S;j+=2)for(let i=0;i<S;i+=2){const p=(y+j)*w+x+i;gx+=Math.abs(R[p+1]-R[p-1]);gy+=Math.abs(R[p+w]-R[p-w])}bl.push([Math.min(gx,gy),x,y])}
      bl.sort((a,b)=>b[0]-a[0]);this.blocks=bl.filter(b=>b[0]>500).slice(0,18);return}
    if(this.blocks.length<4)return;const g0=this.gain,LT=new Uint8Array(256);for(let i=0;i<256;i++)LT[i]=Math.min(255,i*g0+.5);const R=this.ref,[px,py]=this.shift,X=[],Z=[],cx=Math.round(px),cy=Math.round(py);
    for(const[,x,y]of this.blocks){let best=1e9,bx=0,by=0;const E=new Map();
      const sad=(dx,dy)=>{const k=dx*999+dy;if(E.has(k))return E.get(k);let s=0;if(x+dx<1||y+dy<1||x+dx+S>=w||y+dy+S>=h)s=1e9;else for(let j=0;j<S;j+=2){const a=(y+j)*w+x,b=(y+dy+j)*w+x+dx;for(let i=0;i<S;i+=2)s+=Math.abs(R[a+i]-LT[Y[b+i]])}E.set(k,s);return s};
      for(let dy=cy-4;dy<=cy+4;dy++)for(let dx=cx-4;dx<=cx+4;dx++){const s=sad(dx,dy);if(s<best){best=s;bx=dx;by=dy}}
      const sub=(a,b,c)=>{const d=a+c-2*b;return d>0?clamp((a-c)/(2*d),-.5,.5):0};
      if(best<2200){X.push(bx+sub(sad(bx-1,by),best,sad(bx+1,by)));Z.push(by+sub(sad(bx,by-1),best,sad(bx,by+1)))}}
    if(X.length>=4){const mx=median(X),my=median(Z);if(X.filter((v,i)=>Math.hypot(v-mx,Z[i]-my)<1).length>=X.length*.4)this.shift=[mx,my]}
    // 明るさ：カメラの自動調整を、壁の明るさをもとに打ち消す
    const sx0=Math.round(this.shift[0]),sy0=Math.round(this.shift[1]),Q=[];for(const[,x,y]of this.blocks){if(x+sx0<0||y+sy0<0||x+sx0+S>w||y+sy0+S>h)continue;let a=0,b=0,d=0;for(let j=0;j<S;j+=2)for(let i=0;i<S;i+=2){const u=R[(y+j)*w+x+i],v=Y[(y+sy0+j)*w+x+sx0+i];if(v>245||u>245)continue;a+=u;b+=v;d+=Math.abs(u-v*g0)}if(b>400&&d<a*.35)Q.push(a/b)}
    if(Q.length>=4)this.gain=.4*g0+.6*clamp(median(Q),.5,2);
    if(Math.abs(this.gain-1)>.012){const G=this.gain,L=new Uint8Array(256),D=new Uint8Array(256);for(let i=0;i<256;i++){L[i]=Math.min(255,i*G+.5);D[i]=clamp(128+(i-128)*G+.5,0,255)}for(let i=0;i<Y.length;i++)Y[i]=L[Y[i]];const C=F.C;for(let i=0;i<C.length;i++)C[i]=D[C[i]]}
    const[sx,sy]=this.shift;F.s=[sx,sy];if(Math.abs(sx)>.12||Math.abs(sy)>.12){F.Y=warp(F.Y,w,h,1,sx,sy);F.C=warp(F.C,this.cw,this.ch,2,sx/2,sy/2)}
  }
  /* ボールのいない背景（コマの中央値）。まわり1画素の幅を持たせ、ちらつきを無視する */
  slice(B,y0,y1){ // y0〜y1行ぶんの中央値（Cは半分の細かさ）
    const{w,cw,ch}=this,S=B.S,n=S.length,v=new Uint8Array(n);
    const med=(key,o,a,b)=>{for(let p=a;p<b;p++){for(let k=0;k<n;k++){const z=S[k][key][p];let j=k;while(j&&v[j-1]>z){v[j]=v[j-1];j--}v[j]=z}o[p]=v[n>>1]}};
    med('Y',B.Y,y0*w,y1*w);med('C',B.C,Math.min(ch,y0>>1)*cw*2,Math.min(ch,y1>>1)*cw*2);
  }
  env(A,W,H,c){const lo=new Uint8Array(A.length),hi=new Uint8Array(A.length),a=new Uint8Array(A.length),b=new Uint8Array(A.length),R=W*c;
    for(let y=0;y<H;y++)for(let x=0;x<R;x++){const p=y*R+x,u=A[x>=c?p-c:p],v=A[p],z=A[x<R-c?p+c:p];a[p]=u<v?(u<z?u:z):(v<z?v:z);b[p]=u>v?(u>z?u:z):(v>z?v:z)}
    for(let y=0;y<H;y++)for(let x=0;x<R;x++){const p=y*R+x,q=y?p-R:p,s=y<H-1?p+R:p;lo[p]=Math.min(a[q],a[p],a[s]);hi[p]=Math.max(b[q],b[p],b[s])}return{lo,hi}}
  start(){return{S:this.ring.slice(),Y:new Uint8Array(this.w*this.h),C:new Uint8Array(this.cw*this.ch*2),y:0}}
  done(B){if(this.rdy==null)this.rdy=this.tp??B.S.at(-1).t;this.bgY=this.env(B.Y,this.w,this.h,1);this.bgC=this.env(B.C,this.cw,this.ch,2);if(!this.pend)this.pinRuler()}
  background(){const B=this.start();this.slice(B,0,this.h+1&~1);this.done(B)}
  rolling(){ // 撮影中は、少しずつ背景を作り直す
    if(!this.build){this.build=this.start();return}
    const B=this.build,y1=Math.min(this.h,B.y+(Math.ceil(this.h/24)+1&~1));this.slice(B,B.y,y1);B.y=y1;if(y1>=this.h){this.done(B);this.build=null}
  }
  /* スマホは暗い所だけを自動で明るくすることがある。背景の明るさごとに、今のコマでの明るさを求める */
  tone(F){
    const{w,h}=this,B=Array.from({length:16},()=>[]);if(!this.pts){this.pts=[];let q=7;const rnd=()=>(q=(q*16807)%2147483647)/2147483647;
      for(let i=0;i<9000&&this.pts.length<2600;i++){const y=Math.floor(this.farY+(this.nearY-this.farY)*(.1+.9*rnd())),x=Math.floor(this.xl(y)+(this.xr(y)-this.xl(y))*rnd());if(x>1&&y>1&&x<w-2&&y<h-2)this.pts.push(y*w+x)}}
    for(const p of this.pts){const l=this.bgY.lo[p],u=this.bgY.hi[p];if(u-l<16)B[(l+u)>>5].push(F.Y[p]-(l+u)/2)}
    const T=this.tn||(this.tn=new Float32Array(16)),W=new Float32Array(16);
    for(let i=0;i<16;i++)if(B[i].length>50){T[i]=.45*T[i]+.55*clamp(median(B[i]),-45,45);W[i]=1}
    let oc=0;const idx=[];for(let i=0;i<16;i++)if(W[i])idx.push(i);const L=new Uint8Array(256),G=new Float32Array(256);
    for(let v=0;v<256;v++){let d=0;if(idx.length){const z=v/16-.5;let a=idx[0],b=idx.at(-1);for(const i of idx){if(i<=z)a=i;if(i>=z){b=i;break}}if(z<=idx[0])d=T[idx[0]]*Math.min(1,v/(idx[0]*16+8));else if(z>=idx.at(-1))d=T[idx.at(-1)];else d=T[a]+(b>a?(T[b]-T[a])*(z-a)/(b-a):0)}L[v]=clamp(v+d+.5,0,255);G[v]=clamp((v+d+6)/(v+6),.5,2)}
    F.L=L;F.G=G;for(const p of this.pts)if(F.Y[p]>L[this.bgY.hi[p]]+22||F.Y[p]<L[this.bgY.lo[p]]-22)oc++;this.occ=oc/(this.pts.length||1);
  }
  /* 奥はとても小さく映るので、線だけだと1〜2枚ずれる。立っているピンの位置（決まっている）を物差しにして直す */
  pinRuler(){
    const{w,h}=this,Q=[];
    for(let k=-3;k<=3;k++){const a=Math.abs(k),ft=60+a*.866,b=19.5-k*5.64,[px,py]=this.inv(b,ft),W=this.xr(py)-this.xl(py),sp=W*.134;
      // ピンの胴の高さの明るさから、中心を求める
      const pr=[],x0=px-sp*.95,n=Math.max(16,Math.round(sp*1.9*2));for(let i=0;i<=n;i++){const x=x0+sp*1.9*i/n;let v=0,c=0;for(const e of[.085,.105,.125,.145,.165]){const y=Math.round(py-W*e),X=Math.floor(x),f=x-X;if(y<0||y>=h||X<0||X>=w-1)continue;const p=y*w+X,A=(this.bgY.lo[p]+this.bgY.hi[p])/2,B=(this.bgY.lo[p+1]+this.bgY.hi[p+1])/2;v+=A*(1-f)+B*f;c++}pr.push(c?v/c:0)}
      // ピンの太さ（レーン幅の約11%）の窓で、両わきの暗がりとの差が一番大きい所
      let best=null;const hw=W*.053,F=(c)=>{let a=0,na=0,o=0,no=0;for(let i=0;i<=n;i++){const d=Math.abs(x0+sp*1.9*i/n-c);if(d<hw){a+=pr[i];na++}else if(d<hw*1.45){o+=pr[i];no++}}return na&&no?a/na-o/no:-1};
      const L=[];for(let c=px-sp*.5;c<=px+sp*.5;c+=.25)L.push([F(c),c]);for(const q of L)if(!best||q[0]>best[0])best=q;
      if(best[0]>14){let z=0,zw=0;for(const q of L)if(q[0]>best[0]*.9&&Math.abs(q[1]-best[1])<sp*.2){z+=q[1]*(q[0]-best[0]*.88);zw+=q[0]-best[0]*.88}const X=z/zw;Q.push({k,x:X,m:this.map(X,py)[0],b,v:best[0]})}}
    if(Q.length<5)return;
    // 枚数のずれを、一次式で合わせる。1本だけ外れたものは捨てる
    let U=Q,f=null;for(let i=0;i<3;i++){f=polyfit(U.map(q=>q.m-19.5),U.map(q=>q.b),U.map(()=>1),1);if(!f)return;const e=U.map(q=>Math.abs(poly(f,q.m-19.5)-q.b)),m=Math.max(...e);this.pinErr=m;if(m<.55)break;if(U.length<=5)return;U=U.filter((_,j)=>e[j]<m)}
    if(this.pinErr>.9||Math.abs(f[0]-19.5)>4.5||Math.abs(f[1]-1)>.16)return;
    const c=this.seed?null:this.cal;this.seed=false;this.cal=c?[c[0]*.5+f[0]*.5,c[1]*.5+f[1]*.5]:f;
  }
  /* ---------- 残ったピン ----------
     当たったあと、片づけの板が下りてきても、立っているピンの頭は板の上に見える。投げる前の頭の模様と比べる。
     列は左から 7 / 4 / 2・8 / 1・5 / 3・9 / 6 / 10 */
  heads(Y,ref){
    const{w,h}=this,out=[];
    for(let i=0;i<7;i++){const c=ref?ref[i]:null;let x,py,W;
      if(c)({x,py,W}=c);else{const k=i-3,a=Math.abs(k),q=this.inv(19.5-k*5.64,60+a*.866);py=q[1];W=this.xr(py)-this.xl(py);x=q[0];
        if(this.cal){let b=19.5-k*5.64;for(let n=0;n<4;n++)b+=19.5-k*5.64-poly(this.cal,b-19.5);x=this.inv(b,60+a*.866)[0]}}
      const v=[],m=9,n=11,x0=x-W*.066,dx=W*.132/(m-1),y0=py-W*.37,dy=W*.17/(n-1);
      const at=(sh,sx)=>{const o=new Float32Array(m*n);for(let j=0;j<n;j++)for(let g=0;g<m;g++){const X=clamp(x0+g*dx+sx,0,w-2),Q=clamp(y0+j*dy+sh,0,h-2),a=X|0,b=Q|0,f=X-a,e=Q-b,p=b*w+a;o[j*m+g]=(Y[p]*(1-f)+Y[p+1]*f)*(1-e)+(Y[p+w]*(1-f)+Y[p+w+1]*f)*e}return o};
      const st=o=>{let s=0,q=0;for(const u of o){s+=u;q+=u*u}return[s/o.length,Math.sqrt(Math.max(0,q/o.length-(s/o.length)**2))]};
      if(!c){let best=null;for(let sx=-W*.03;sx<=W*.031;sx+=W*.01)for(let sh=-W*.04;sh<=W*.041;sh+=W*.01){const o=at(sh,sx);let I=0,O=0,ni=0,no=0;for(let j=2;j<n;j++)for(let g=0;g<m;g++)if(Math.abs(g-4)<2){I+=o[j*m+g];ni++}else if(g===0||g===8){O+=o[j*m+g];no++}let T=0;for(let g=3;g<6;g++)T+=o[g];const z=I/ni-O/no-.5*Math.max(0,T/3-O/no);if(!best||z>best.z)best={z,sh,sx,o}}
        const[mu,sd]=st(best.o);out.push({x:x+best.sx,py:py+best.sh,W,p:best.o,mu,sd,z:best.z})}
      else{let b=null;for(const sh of[-2,-1,0,1,2])for(const sx of[-1,0,1]){const o=at(sh*W*.012,sx*W*.01),[mu,sd]=st(o);let q=0;for(let i=0;i<o.length;i++)q+=(o[i]-mu)*(c.p[i]-c.mu);const cc=q/o.length/((sd*c.sd)||1);if(!b||cc>b.cc)b={cc,k:sd/(c.sd||1),sh}}out.push(b)}
    }return out;
  }
  /* 投げる前に立っていたピンの列を調べ、数え始める */
  watch(hit){
    const m=new Uint8Array(this.w*this.h);for(let i=0;i<m.length;i++)m[i]=(this.bgY.lo[i]+this.bgY.hi[i])>>1;
    let ref=this.heads(m),top=Math.max(...ref.map(c=>c.z)),be=ref.map((c,i)=>c.z>Math.max(14,top*[.22,.3,.4,.45,.4,.3,.22][i]));
    if(this.full){const f=this.heads(m,this.full).map(c=>c.cc>.72&&c.k>.5&&c.k<2);if(f.filter(Boolean).length<be.filter(Boolean).length)this.full=null;else be=f}   // 10本そろっていた時と比べる。合わなければ、カメラが動いたとみなす
    if(be.every(Boolean)&&top>30)this.full=ref;else if(this.full)ref=this.full;
    this.pw={hit,ref,be,ok:top>30||!!this.full,A:[]};
  }
  count(F,ev,force){
    const P=this.pw,d=F?F.t-P.hit:9;if(F&&d>.4&&d<1.95){P.A.push([d,this.heads(F.Y,P.ref).map(c=>[c.cc>.72&&c.k>.5&&c.k<2,c.k>.5&&c.cc<=.72])]);return}
    if(!force&&d<1.95)return;this.pw=null;
    const E=P.A.filter(a=>a[0]>=1.03),M=P.A.filter(a=>a[0]<.72),half=(L,i,j)=>L.length>0&&L.filter(a=>a[1][i][j]).length*2>L.length,cols=[];let sure=P.ok&&E.length>=5;
    const Q=E.length>=3?E:M.slice(-4);if(Q.length<3||!P.ok){ev.push({type:'pins',before:P.be,cols:null,sure:false,hit:P.hit});return}
    for(let i=0;i<7;i++){const up=P.be[i]&&half(Q,i,0);cols.push(up);if(half(Q,i,1)||(!up&&P.be[i]&&half(M.slice(-3),i,0)))sure=false}
    ev.push({type:'pins',before:P.be,cols,sure,hit:P.hit});
  }
  /* 奥ほど強く効く補正（手前は線のまま） */
  fix(b,ft){if(!this.cal)return b;const W=f=>{const[x,y]=this.inv(19.5,f);return[y,this.xr(y)-this.xl(y)]},[y,wd]=W(Math.min(ft,62)),[yf,wf]=W(60),[y0]=W(0),k=clamp((y0-y)/(y0-yf)*wf/wd,0,1.05);return b+k*(poly(this.cal,b-19.5)-b)}
  /* 1コマの中で、ボールらしい丸を最大10個さがす */
  candidates(F){
    const{w,h,cw,ch}=this,W1=w+1,{Y,C,L:T,G}=F,yl=this.bgY.lo,yh=this.bgY.hi,cl=this.bgC.lo,chh=this.bgC.hi;
    const I=this.I||(this.I=new Float64Array(W1*(h+1))),L=this.L||(this.L=new Float64Array(W1*(h+1)));
    for(let y=0;y<h;y++){let a=0,b=0;const cy=Math.min(ch-1,y>>1)*cw;for(let x=0;x<w;x++){
      const p=y*w+x,v=Y[p],q=(cy+Math.min(cw-1,x>>1))*2;
      const lo=T[yl[p]],hi=T[yh[p]],g=G[yh[p]];let d=1.5*(v>hi?v-hi:v<lo?lo-v:0);
      for(let k=0;k<2;k++){const u=C[q+k],a0=(cl[q+k]-128)*g+128,a1=(chh[q+k]-128)*g+128;d+=1.5*(u>a1?u-a1:u<a0?a0-u:0)}
      a+=d>36?1:d/36;b+=v;const o=(y+1)*W1+x+1;I[o]=I[o-W1]+a;L[o]=L[o-W1]+b}}
    const box=(S,x0,y0,x1,y1)=>{x0=clamp(Math.round(x0),0,w-1);x1=clamp(Math.round(x1),x0+1,w);y0=clamp(Math.round(y0),0,h-1);y1=clamp(Math.round(y1),y0+1,h);
      return(S[y1*W1+x1]-S[y0*W1+x1]-S[y1*W1+x0]+S[y0*W1+x0])/((x1-x0)*(y1-y0))};
    const out=[];
    for(let y=Math.min(this.guide.bl[1],this.guide.br[1])-this.farW*.03;y<this.nearY;){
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
  /* ---------- ガター ----------
     溝の中（レーンの外、少し低い所）だけを見て、奥へ進むボールをさがす。レーンの上から落ちた分は、つなげて追う */
  gutK(F){
    const{w,h}=this,W1=w+1,I=this.I,K=[],box=(x0,y0,x1,y1)=>{x0=Math.round(x0);x1=Math.round(x1);y0=clamp(Math.round(y0),0,h-1);y1=clamp(Math.round(y1),y0+1,h);if(x0<0||x1>w||x1<=x0)return null;return(I[y1*W1+x1]-I[y0*W1+x1]-I[y1*W1+x0]+I[y0*W1+x0])/((x1-x0)*(y1-y0))};
    for(let g=0;g<2;g++){const b=g?43.7:-4.7,[xa,ya]=this.inv(b,3),[xb,yb]=this.inv(b,56);if(!(ya>yb))continue;const L=[];
      for(let y=yb;y<ya;){const x=xb+(xa-xb)*(y-yb)/(ya-yb),R=.1024*(this.xr(y)-this.xl(y));let m=null;
        for(const dr of[.25,.65,1.05])for(const dx of[-.5,-.25,0,.25,.5]){const X=x+dx*R,c=y-R+dr*R,q=R*.62,i0=box(X-q,c-q,X+q,c+q*.8);if(i0==null)continue;
          const up=box(X-R*.5,c-R*1.6,X+R*.5,c-R*1.15)??0,l=box(X-R*1.6,c-R*.5,X-R*1.15,c+R*.3)??0,q2=box(X+R*1.15,c-R*.5,X+R*1.6,c+R*.3)??0,v=i0-Math.max(up,(l+q2)/2,Math.min(l,q2))-.06*Math.abs(dx);if(!m||v>m.s)m={x:X,y,c,r:R,s:v}}
        if(m&&m.s>.22){m.ft=this.map(x,y)[1];m.g=g;m.n=Math.abs(this.map(x,y-1)[1]-m.ft)*1.6+.5;L.push(m)}y+=Math.max(1,R/6)}
      L.sort((a,b)=>b.s-a.s);let k=0;for(const c of L){if(k>=5)break;if(!K.some(z=>z.g===g&&Math.abs(z.y-c.y)<z.r*.8)){K.push(c);k++}}}
    return K;
  }
  gutter(F,ev){
    const t=F.t,K=this.gutK(F),Q=this.GH||(this.GH=[]);
    for(const c of K){c.t=t;c.v=c.s-.25;c.len=1;c.p=null;c.ln=null;c.f0=c.ft;c.u=22;
      for(let i=Q.length-1;i>=0;i--){const dt=t-Q[i].t;if(dt>.3)break;for(const d of Q[i].K){if(d.g!==c.g)continue;const df=c.ft-d.ft,ns=(c.n+d.n)*.8;if(df<7*dt-ns||df>46*dt+ns)continue;const al=Math.min(1,dt/.2),u=d.u*(1-al)+al*df/dt;if(d.len>5&&(u<6||u>48))continue;const v=d.v+c.s-.25-.05*dt*30;if(v>c.v){c.v=v;c.u=u;c.p=d;c.len=d.len+1;c.ln=d.ln;c.f0=d.f0}}}
      if(c.len<4)for(let i=this.H.length-1;i>=0;i--){const dt=t-this.H[i].t;if(dt>.42)break;if(dt<=0)continue;for(const d of this.H[i].K){if(d.v<.8||d.len<5||(c.g?d.b<33:d.b>6))continue;const df=c.ft-d.ft,ns=(c.n+d.n)*.8;if(df<6*dt-ns-1||df>46*dt+ns+2)continue;const v=d.v+c.s-.25;if(v>c.v){c.v=v;c.p=null;c.len=1;c.ln=d;c.f0=c.ft}}}
    }
    Q.push({t,K});while(Q.length&&Q[0].t<t-6)Q.shift();if(t<(this.gq||0))return false;
    for(const c of K){if(c.ft<40||c.len<7||(this.gp&&this.gp.c.v>=c.v))continue;const tr=c.ft-c.f0;if(tr<(c.ln?7:20))continue;this.gp={c,t}}
    const G=this.gp;if(!G)return false;const A=[];for(let c=G.c;c;c=c.p)A.unshift(c);let W=A.map(p=>1/(.5+p.ft/20)),q=null;for(let k=0;k<4;k++){q=polyfit(A.map(p=>p.t-A[0].t),A.map(p=>p.ft),W,1);if(!q)break;W=A.map(p=>{const e=Math.abs(poly(q,p.t-A[0].t)-p.ft)/(1+p.ft/22);return(e<1?1:1/(e*e*e))/(.5+p.ft/20)})}
    const no=()=>{this.gp=null;return false};if(!q||q[1]<8||q[1]>42)return t>G.t+.6?no():false;
    const est=A[0].t+(60-q[0])/q[1];if(t<est+.45)return false;
    const e=median(A.map(p=>Math.abs(poly(q,p.t-A[0].t)-p.ft))),sc=A.reduce((a,p)=>a+p.s,0)/A.length,fill=A.length/Math.max(1,this.GH.filter(z=>z.t>=A[0].t&&z.t<=A.at(-1).t).length);this.gdbg={e,sc,fill,n:A.length,f0:A[0].ft,f1:A.at(-1).ft,v:q[1],ln:!!G.c.ln};
    if((!G.c.ln&&A[0].ft<9)||e>4.2||sc<.42||fill<.55||this.impact(est,0)!=null||this.impact(est,39)!=null)return no();
    // 落ちる前にレーンの上を転がった分が、ボールらしい速さで、溝の中の速さとつながっているか（人の動きや、隣のレーンを拾わない）
    if(q[1]<11)return no();if(G.c.ln){const Y=[];for(let c=G.c.ln;c;c=c.p)Y.unshift(c);const y=Y.filter(p=>p.t>Y.at(-1).t-.6),g=y.length>3?polyfit(y.map(p=>p.t-y[0].t),y.map(p=>p.ft),y.map(()=>1),1):null,rs=g&&median(y.map(p=>Math.abs(poly(g,p.t-y[0].t)-p.ft)));if(!g||g[1]<13||g[1]>42||rs>1.6||q[1]/g[1]<.5||q[1]/g[1]>1.7||y.at(-1).ft-y[0].ft<3)return no()}
    const Z=[];for(let c=G.c.ln;c;c=c.p)Z.unshift(c);while(Z.length&&Z[0].ft<10.5)Z.shift();const sd=G.c.g?40.6:-1.6,fell=Z.length?(Z.at(-1).ft+A[0].ft)/2:A[0].ft<16?null:A[0].ft,P=[];
    const bL=Z.length>6?p=>{const N=Z.filter(z=>Math.abs(z.t-p.t)<.3),f=polyfit(N.map(z=>z.t-p.t),N.map(z=>z.b),N.map(z=>Math.max(.05,z.s)),1);return f?f[0]:p.b}:p=>p.b;
    const at=(o,b)=>{[o.x,o.y]=this.inv(b,o.ft);return o};for(const z of Z){const b=bL(z);P.push(at({t:z.t,ft:z.ft,b:clamp(this.fix(b,z.ft),0,39)},b))}for(const a of A)P.push(at({t:a.t,ft:clamp(poly(q,a.t-A[0].t),0,PIN_FT),b:sd},G.c.g?43.7:-4.7));
    const ts=P[0].t,out=[],px=[];let fm=0;for(const z of P){if(z.ft<fm)continue;fm=z.ft;out.push([+(z.t-ts).toFixed(3),+z.ft.toFixed(2),+z.b.toFixed(2)]);px.push([+z.t.toFixed(3),+z.x.toFixed(1),+z.y.toFixed(1)])}
    while(out.length>95)for(let i=out.length-2;i>0;i-=2){out.splice(i,1);px.splice(i,1)}
    const a15=Z.length&&Z[0].ft<17.5&&Z.at(-1).ft>15?Z.reduce((a,z)=>Math.abs(z.ft-15)<Math.abs(a.ft-15)?z:a):null;
    this.gp=null;this.pend=null;this.H=[];this.GH=[];this.quiet=this.gq=t+1.2;if(this.pw)this.pw=null;if(out.length<6)return false;
    ev.push({type:'shot',ok:true,gutter:G.c.g?2:1,fell:fell==null?null:+fell.toFixed(1),speed:clamp(q[1]*1.09728,6,48),arrowB:a15?clamp(this.fix(bL(a15),15),0,39):0,arrowOk:!!a15,entryB:G.c.g?39:0,impact:false,ruler:!!this.cal,p:out,px,start:ts,hit:est,mem:{cal:this.cal,full:this.full}});return true;
  }
  /* 1コマ進める：候補をつなぎ、奥へ進む一番自然な道すじを育てる */
  step(F,ev){
    this.tone(F);const t=F.t,K=this.candidates(F),H=this.H;
    this.keep.push(F);while(this.keep.length&&(this.keep[0].t<t-3.6||this.keep.length>215))this.keep.shift();
    for(const c of K){
      c.t=t;c.v=c.ft<24?c.s-.25:-1e9;c.p=null;c.len=1;c.u=24;
      for(let g=H.length-1,sk=0;g>=0;g--,sk++){const dt=t-H[g].t;if(dt>.34)break;for(const d of H[g].K){if(d.v<-1e8)continue;
        const df=c.ft-d.ft,ns=(c.n+d.n)*.8;if(df<9*dt-ns||df>46*dt+ns||Math.abs(c.b-d.b)>(c.ft<33?17:36)*dt+1.3)continue;
        const al=Math.min(1,dt/.16),u=d.u*(1-al)+al*df/dt;if(d.len>7&&(u<8||u>50))continue;   // 止まっているものは、ボールではない
        const v=d.v+(c.s-.25)*this.dt-sk*.06*this.dt-.012*Math.abs(c.b-d.b);if(v>c.v){c.v=v;c.p=d;c.len=d.len+1;c.u=u}}}
    }
    if(this.tp!=null)this.dt=.8*this.dt+.2*clamp((t-this.tp)*30,.3,1.5);this.tp=t;
    H.push({t,K});while(H.length&&H[0].t<t-5)H.shift();
    if(this.pw)this.count(F,ev,false);
    if(this.gutter(F,ev))return;
    if(t<this.quiet)return;
    // 転がっている途中の位置を知らせる
    let live=null;for(const c of K)if(c.v>1.2&&c.len>=6&&(!live||c.v>live.v))live=c;
    if(live){let a=live,k=0;while(a.p&&k<40&&live.t-a.t<.25){a=a.p;k++}const sp=(live.ft-a.ft)/(live.t-a.t||1);if(sp>10&&sp<45&&live.ft<58&&!(this.pend&&this.pend.hit)){this.last={t,c:live};ev.push({type:'ball',t,ft:+live.ft.toFixed(2),b:+this.fix(live.b,live.ft).toFixed(2)})}}
    for(const c of K)if(c.ft>44&&c.v>1.5&&(!this.pend||c.v>this.pend.c.v)){let a=c;while(a.p)a=a.p;if(a.ft<24&&c.t-a.t>.6){this.pend=this.pend||{};this.pend.c=c}}
    if(this.pend)this.finish(ev,false);
  }
  /* 奥まで来た投球をまとめる。ピンに当たるのを待つ */
  finish(ev,force){
    const P=[];for(let c=this.pend.c;c;c=c.p)P.unshift(c);const now=this.tp,end=(e)=>{this.pend=null;this.H=[];this.quiet=now+1.2;ev.push(e);if(e.type==='shot'){this.gp=null;this.GH=[];this.gq=e.hit+7;if(this.pw)this.count(null,ev,true);this.watch(e.hit);e.mem={cal:this.cal,full:this.full}}};
    let pt=P.map(c=>({t:c.t,ft:c.ft,b:c.b,s:c.s,x:c.x,y:c.y,r:c.r})).filter(p=>p.ft>10.5);
    // 一直線に進む点だけを残す（投げた人の手足などを、はじめに拾った分を捨てる）
    const line=(A)=>{let bst=null;for(let i=0;i<A.length;i+=2)for(let j=i+4;j<A.length;j+=3){const dt=A[j].t-A[i].t;if(dt<.35)continue;const v=(A[j].ft-A[i].ft)/dt;if(v<13||v>42)continue;let n=0;for(const p of A)if(Math.abs(A[i].ft+v*(p.t-A[i].t)-p.ft)<1.4+p.ft*.05)n++;if(!bst||n>bst.n)bst={n,v,t:A[i].t,f:A[i].ft}}return bst};
    const L=line(pt.filter(p=>p.ft<54));if(L)pt=pt.filter(p=>p.ft>=54||Math.abs(L.f+L.v*(p.t-L.t)-p.ft)<2.2+p.ft*.07);
    for(let i=pt.length-1;i>0;i--)if(pt[i].t-pt[i-1].t>.25&&pt[i].ft<30){pt=pt.slice(i);break}
    const mid=pt.filter(p=>p.ft>13&&p.ft<48),q0=mid.length>7?polyfit(mid.map(p=>p.t-mid[0].t),mid.map(p=>p.ft),mid.map(p=>1/(.5+p.ft/20)),1):null;
    if(!q0||q0[1]<10){if(force||now>this.pend.c.t+1)end({type:'miss',code:'notfound'});return}
    const est0=mid[0].t+(PIN_FT-q0[0])/q0[1],before=pt.filter(p=>p.t<=est0),hit=before.length?this.impact(est0,before.at(-1).b):null;
    if(!force&&hit==null&&now<est0+.95)return;
    if(!force&&hit!=null&&now<hit+.04)return;
    end(this.result(pt,hit));
  }
  result(pt,hit){
    const fail=code=>({type:'miss',code});
    const cut=hit!=null?pt.findIndex(p=>p.t>hit+.01):pt.findIndex(p=>p.ft>=57)+3;if(cut>3)pt.length=Math.min(pt.length,cut);
    if(pt.length<10)return fail('notfound');
    const t0=pt[0].t,fit=(anchor)=>{let W=pt.map(p=>p.ft<13||p.ft>60?0:1/(.5+p.ft/20)),q=null;
      for(let k=0;k<4;k++){const t=pt.map(p=>p.t-t0),v=pt.map(p=>p.ft),w=W.slice();if(anchor!=null){t.push(anchor-t0);v.push(PIN_FT);w.push(.05*W.reduce((a,b)=>a+b,0)+1)}
        q=polyfit(t,v,w,anchor!=null?2:1);if(!q)return null;W=pt.map(p=>{const e=Math.abs(poly(q,p.t-t0)-p.ft)/(1+p.ft/22);return(p.ft<13||p.ft>60?0:1)/(.5+p.ft/20)*(e<1?1:1/(e*e*e))})}return q};
    const q1=fit(null);if(!q1||q1[1]<12||q1[1]>42)return fail('speed');
    const est=t0+(PIN_FT-q1[0])/q1[1],tHit=hit??est,q=fit(tHit)||q1,ftAt=t=>poly(q,t-t0);
    // 横位置は、近くのコマの平均的な流れでなめらかにする
    let bAt=(t)=>{t=Math.min(t,pt.at(-1).t+.03);const A=pt.filter(p=>Math.abs(p.t-t)<.4);let W=A.map(p=>Math.exp(-(((p.t-t)/.18)**2))*Math.max(.05,p.s)),s=null;
      for(let k=0;k<3;k++){s=polyfit(A.map(p=>p.t-t),A.map(p=>p.b),W,A.length>=6?2:1);if(!s)break;W=A.map((p,i)=>{const e=Math.abs(poly(s,p.t-t)-p.b);return Math.exp(-(((p.t-t)/.18)**2))*Math.max(.05,p.s)*(e<.8?1:.64/(e*e))})}
      return s?s[0]:pt.reduce((a,p)=>Math.abs(p.t-t)<Math.abs(a.t-t)?p:a).b};
    let ts=t0;while(ts<tHit&&ftAt(ts)<11)ts+=.005;
    const b1=bAt,fine=this.refine(ftAt,b1,ts,tHit);let used=pt;
    if(fine.length>=Math.max(14,pt.length*.6)){used=fine;
      bAt=t=>{t=clamp(t,fine[0].t,fine.at(-1).t+.05);const hw=.17,A=fine.filter(p=>Math.abs(p.t-t)<hw*2.2);let W=null,s=null;for(let k=0;k<4;k++){W=A.map((p,i)=>{const e=s?Math.abs(poly(s,p.t-t)-p.b):0;return Math.exp(-(((p.t-t)/hw)**2))*p.s*(e<.45?1:.2/(e*e))});const q=polyfit(A.map(p=>p.t-t),A.map(p=>p.b),W,A.length>=7?2:1);if(!q)break;s=q}return s?s[0]:b1(t)}}
    const endOk=used.at(-1).t>tHit-.13;
    const N=60,out=[];for(let i=0;i<N;i++){const t=ts+(tHit-ts)*i/(N-1);out.push([+(t-ts).toFixed(3),+clamp(ftAt(t),0,PIN_FT).toFixed(2),+clamp(this.fix(bAt(t),ftAt(t)),0,39).toFixed(2)])}
    // 画像の中での通り道（動画に線を重ねる時に使う）
    const px=out.map(o=>{const t=ts+o[0],[x,y]=this.inv(bAt(t),clamp(ftAt(t),0,PIN_FT));return[+t.toFixed(3),+x.toFixed(1),+y.toFixed(1)]});
    // 着地まで、線を手前へのばす
    const bk=this.back(used.filter(p=>p.t>=ts-.05),ts);let t0b=ts;if(bk.length){const J=[...bk,...used.filter(p=>p.t>=ts&&p.t<ts+.3)],bs=t=>{const A=J.filter(p=>Math.abs(p.t-t)<.2),q=polyfit(A.map(p=>p.t-t),A.map(p=>p.b),A.map(p=>Math.exp(-(((p.t-t)/.11)**2))),1);return q?q[0]:A[0].b},fs=polyfit(bk.map(p=>p.t-ts),bk.map(p=>p.ft),bk.map(()=>1),bk.length>7?2:1),f1=out[0][1];
      t0b=bk[0].t;const m=Math.min(16,bk.length),E=[],Q=[];for(let i=0;i<m;i++){const t=t0b+(ts-t0b)*i/m,ft=Math.min(f1-.05,Math.max(0,fs?poly(fs,t-ts):bk[0].ft)),b=bs(t),[x,y]=this.inv(b,ft);if(E.length&&ft<=E.at(-1)[1])continue;E.push([+(t-t0b).toFixed(3),+ft.toFixed(2),+clamp(this.fix(b,ft),0,39).toFixed(2)]);Q.push([+t.toFixed(3),+x.toFixed(1),+y.toFixed(1)])}
      if(E.length){for(const o of out)o[0]=+(o[0]+ts-t0b).toFixed(3);out.unshift(...E);px.unshift(...Q)}else t0b=ts}
    let t15=ts;while(t15<tHit&&ftAt(t15)<15)t15+=.002;
    const speed=(PIN_FT-Math.max(15,ftAt(t15)))/(tHit-t15)*1.09728;let gap=0;for(let i=1;i<pt.length;i++)gap=Math.max(gap,pt[i].t-pt[i-1].t);
    const vel=t=>q[1]+2*(q[2]||0)*(t-t0),vr=vel(t15)/vel(tHit);
    const res=median(pt.filter(p=>p.ft>13&&p.ft<58).map(p=>Math.abs(ftAt(p.t)-p.ft)));
    const eg=b=>b<.9||b>38.1,tl=out.filter(o=>o[1]>38);if(speed>9&&speed<40&&pt[0].ft<=24&&res<3&&tl.length>8&&tl.filter(o=>eg(o[2])).length>tl.length*.8){const L=out.at(-1)[2]<19.5,k=out.findIndex((o,i)=>out.slice(i).every(z=>eg(z[2])));if(k>=0){for(let i=k;i<N;i++)out[i][2]=L?-1.6:40.6;return{type:'shot',ok:true,gutter:L?1:2,fell:out[k][1],speed,arrowB:this.fix(bAt(t15),15),ruler:!!this.cal,arrowOk:used[0].ft<17.5&&out[k][1]>16,entryB:L?0:39,p:out,impact:false,start:t0b,hit:tHit,px}}}
    // ピンの手前で落ちた分：ピンは動かず、最後はレーンの端より外にいる
    const bE=out.at(-1)[2];if(hit==null&&speed>10&&speed<36&&pt[0].ft<=24&&res<3&&eg(bE)){const L=bE<19.5,k=out.findIndex(o=>o[1]>20&&(L?o[2]<1:o[2]>38));if(k>0){for(let i=k;i<N;i++)out[i][2]=L?-1.6:40.6;return{type:'shot',ok:true,gutter:L?1:2,fell:out[k][1],speed,arrowB:this.fix(bAt(t15),15),ruler:!!this.cal,arrowOk:used[0].ft<17.5,entryB:L?0:39,p:out,impact:false,start:t0b,hit:tHit,px}}}
    if(this.rdy!=null&&pt[0].ft>16.5&&ts-this.rdy<3)return fail('unsure');   // 開始してすぐで、背景の準備が足りない時
    if(!(speed>12&&speed<48)||pt[0].ft>24||res>3||(hit==null&&(pt[0].ft>17||pt.at(-1).ft<50||res>1.5)))return fail('unsure');   // あやしい時は数字を出さない
    return{type:'shot',ok:true,speed,arrowB:this.fix(bAt(t15),15),ruler:!!this.cal,vr,first:pt[0].ft,arrowOk:used[0].ft<17.5,entryB:out.at(-1)[2],land:this.landing(out[0][2],out[0][1],bk.length),p:out,gap,res,impact:hit!=null&&endOk,start:t0b,hit:tHit,track:used,px,fine:used===fine};
  }
  /* 道すじが決まったあと、1コマずつ正確な横位置を測り直す */
  refine(ftAt,bAt,ts,te){
    // 奥の線が上下に少しずれていても追えるように、まず縦のずれを測り、次に横を細かく測る
    const A=this.trace(ftAt,bAt,ts,te,()=>0,.75,.19,3).filter(p=>p.s>.3);if(A.length<12)return this.trace(ftAt,bAt,ts,te,()=>0,.12,.12);
    let W=A.map(p=>p.s),q=null;for(let k=0;k<4;k++){q=polyfit(A.map(p=>p.t-ts),A.map(p=>p.dy/p.r),W,1);if(!q)break;W=A.map(p=>{const e=Math.abs(poly(q,p.t-ts)-p.dy/p.r);return p.s*(e<.15?1:.0225/(e*e))})}
    return this.trace(ftAt,bAt,ts,te,q?t=>clamp(poly(q,t-ts),-.7,.7):()=>0,.12,.12);
  }
  trace(ftAt,bAt,ts,te,off,span,sy,every=1){
    const{w,h}=this,Y1=this.bgY,C1=this.bgC,cw=this.cw,ch=this.ch;let pr=[];
    let nf=0;for(const F of this.keep){if(F.t<ts||F.t>te+.004||nf++%every)continue;
      const f=ftAt(F.t);let b=bAt(F.t);
      if(pr.length>=(every>1?4:8)){const A=pr.slice(-22),k=polyfit(A.map(p=>p.t-F.t),A.map(p=>p.b),A.map(p=>Math.exp((p.t-F.t)*5)*p.s),A.at(-1).t-A[0].t>.2?2:1);if(k)b=clamp(k[0],Math.max(-1,A.at(-1).b-3),Math.min(40,A.at(-1).b+3))}
      const[x0,y0]=this.inv(b,f),r=.1024*(this.xr(y0)-this.xl(y0)),R=Math.ceil(r*2.9)+2,n=2*R+1,X0=Math.round(x0)-R,d0=off(F.t)*r,Yc=y0-r,Y0=Math.round(Yc)-R;
      // まわりだけを、背景との差の地図にする
      const D=new Float32Array(n*n);for(let j=0;j<n;j++){const y=Y0+j;if(y<0||y>=h)continue;for(let i=0;i<n;i++){const x=X0+i;if(x<0||x>=w)continue;const p=y*w+x,v=F.Y[p],q=(Math.min(ch-1,y>>1)*cw+Math.min(cw-1,x>>1))*2;const lo=F.L[Y1.lo[p]],hi=F.L[Y1.hi[p]],g=F.G[Y1.hi[p]];let d=1.5*(v>hi?v-hi:v<lo?lo-v:0);for(let k=0;k<2;k++){const u=F.C[q+k],a0=(C1.lo[q+k]-128)*g+128,a1=(C1.hi[q+k]-128)*g+128;d+=1.5*(u>a1?u-a1:u<a0?a0-u:0)}D[j*n+i]=d>30?1:d/30}}
      const sc=(dx,dy)=>{let a=0,na=0,o=0,no=0;const cx=x0+dx-X0,cy=Yc+dy-Y0,m=Math.ceil(r*1.5),sp=r>26?3:r>13?2:1;for(let j=Math.max(0,Math.floor(cy-m));j<=Math.min(n-1,cy+r*.95);j+=sp)for(let i=Math.max(0,Math.floor(cx-m));i<=Math.min(n-1,cx+m);i+=sp){const q=Math.hypot(i-cx,j-cy)/r,v=D[j*n+i];if(q<=.96){a+=v;na++}else if(q>=1.1&&q<=1.45&&j<cy+r*.45){o+=v;no++}}return a/(na||1)-.8*o/(no||1)};
      const st=Math.max(.5,every>1?r/7:r/12),m=r*1.05,L=[];let bs=null;for(let dx=-m;dx<=m;dx+=st){let v=-9,by=0;for(let dy=-span;dy<=span+.001;dy+=sy){const u=sc(dx,d0+dy*r)-.05*Math.abs(dy);if(u>v){v=u;by=d0+dy*r}}v-=.12*Math.abs(dx)/r;L.push(v);if(!bs||v>bs.v)bs={v,dx,by,i:L.length-1}}
      if(bs.v<.18)continue;const a=L[bs.i-1],c=L[bs.i+1];let dx=bs.dx;if(a!=null&&c!=null&&a+c-2*bs.v<-1e-6)dx+=st*clamp((a-c)/(2*(a+c-2*bs.v)),-.5,.5);
      pr.push({t:F.t,dy:bs.by,b:this.map(x0+dx,y0)[0],s:clamp(bs.v,.1,1),ft:f,x:x0+dx,y:y0,r});
    }
    return pr;
  }
  /* 投げた瞬間まで、1コマずつさかのぼって追う。ボールが浮いている間（レーンに着く前）と、体に隠れた所で止める */
  /* 着地点：フェアウェイに触れる前（浮いている時）まで見えていた時だけ。画面の端や人の体で見えなくなっただけの時は、測らない */
  landing(b,ft,n){if(ft<=1)return+ft.toFixed(2);if(n<3||ft>10||!this.air)return null;const y=this.inv(b,Math.max(0,ft-1.2))[1];return y>this.h*.985?null:+ft.toFixed(2)}
  back(A,ts){
    const{w,h}=this,Y1=this.bgY,C1=this.bgC,cw=this.cw,ch=this.ch,Fs=this.keep.filter(F=>F.t<ts-.004&&F.t>ts-1.1&&F.L).reverse(),P=(this.air=false,A).slice(0,14).map(p=>({t:p.t,ft:p.ft,b:p.b})),out=[];let miss=0,far=0;if(P.length<6)return out;
    for(const F of Fs){
      const N=[...out.slice(-9),...P].sort((a,b)=>a.t-b.t).slice(0,15),q=polyfit(N.map(p=>p.t-F.t),N.map(p=>p.ft),N.map(()=>1),1),z=polyfit(N.map(p=>p.t-F.t),N.map(p=>p.b),N.map(()=>1),1);if(!q||!z)break;const f0=q[0],b0=clamp(z[0],-1,40);if(f0<-.6)break;
      const[x0,y0]=this.inv(b0,Math.max(-.3,f0)),r=.1024*(this.xr(y0)-this.xl(y0)),R=Math.ceil(r*2.1)+2,n=2*R+1,X0=Math.round(x0)-R,Yc=y0-r,Y0=Math.round(Yc)-R,st=Math.max(1,Math.round(r/9)),D=new Float32Array(n*n);
      for(let j=0;j<n;j+=st)for(let i=0;i<n;i+=st){const y=Y0+j,x=X0+i;if(y<0||y>=h||x<0||x>=w){D[j*n+i]=-1;continue}const p=y*w+x,v=F.Y[p],c=(Math.min(ch-1,y>>1)*cw+Math.min(cw-1,x>>1))*2,lo=F.L[Y1.lo[p]],hi=F.L[Y1.hi[p]],g=F.G[Y1.hi[p]];let d=1.5*(v>hi?v-hi:v<lo?lo-v:0);for(let k=0;k<2;k++){const u=F.C[c+k],a0=(C1.lo[c+k]-128)*g+128,a1=(C1.hi[c+k]-128)*g+128;d+=1.5*(u>a1?u-a1:u<a0?a0-u:0)}D[j*n+i]=d>36?1:d/36}
      const sc=(dx,dy)=>{let a=0,na=0,o=0,no=0;const cx=x0+dx-X0,cy=Yc+dy-Y0,m=Math.ceil(r*1.42);for(let j=0;j<n;j+=st){if(Math.abs(j-cy)>m)continue;for(let i=0;i<n;i+=st){if(Math.abs(i-cx)>m)continue;const v=D[j*n+i];if(v<0)continue;const e=Math.hypot(i-cx,j-cy)/r;if(e<=.94){a+=v;na++}else if(e>=1.12&&e<=1.4&&j<cy+r*.35){o+=v;no++}}}return na<20||no<12?-1:a/na-.75*o/no};
      let b=[-9,0,0];const e=r/6;for(let dy=-r*.6;dy<=r*.6;dy+=e)for(let dx=-r*.7;dx<=r*.7;dx+=e){const v=sc(dx,dy)-.1*Math.hypot(dx,dy)/r;if(v>b[0])b=[v,dx,dy]}
      const X=x0+b[1],Y=y0+b[2],[bb,ft]=this.map(X,Y),dF=ft-f0;if(b[0]>.35&&dF>5)far++;
      if(b[0]<.42||dF>5){if(++miss>2||far>1){this.air=far>0;break}continue}
      if(out.length>1&&dF>Math.max(1.1,(q[1]||25)*.045)){if(++miss>1){this.air=true;break}continue}   // 予想より奥に見える＝浮いている
      if(ft<-1.2)break;miss=0;out.push({t:F.t,ft:Math.max(0,ft),b:bb,x:X,y:Y});
    }
    out.reverse();while(out.length>2&&out[1].ft<out[0].ft)out.shift();return out.length>=3?out:[];
  }
  /* ピンが動き出したコマ（ボールと反対側のピンで見る） */
  impact(est,b){
    const k=b<19.5?1:2,M0=this.M.filter(m=>m[1]+m[2]>.4),M=M0.length>this.M.length*.5?M0:this.M,pre=M.filter(m=>m[0]>est-1.3&&m[0]<est-.35).map(m=>m[k]);if(pre.length<5)return null;
    const base=median(pre),sd=1.5*median(pre.map(v=>Math.abs(v-base))),th=base+Math.max(2.5,6*sd,.3*base);
    for(let i=0;i<M.length-2;i++)if(M[i][0]>est-.3&&M[i][0]<est+.9&&M[i][k]>th&&M[i+1][k]>th&&M[i+2][k]>th)return M[i][0];
    // 見つからない時は、当たる直前だけの静けさとくらべて、はっきり大きい動きをさがす
    const q=M.filter(m=>m[0]>est-.75&&m[0]<est-.12);if(q.length<6)return null;
    for(const j of[k,3-k]){const v=q.map(m=>m[j]),b0=median(v),s0=1.5*median(v.map(x=>Math.abs(x-b0))),t0=b0+Math.max(8,5*s0,.8*b0);for(let i=0;i<M.length-2;i++)if(M[i][0]>est-.15&&M[i][0]<est+.5&&M[i][j]>t0&&M[i+1][j]>t0*.8&&M[i+2][j]>t0*.6)return M[i][0]}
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
  const Y0=new Float32Array(W*H);for(let i=0,j=0;i<W*H;i++,j+=4)Y0[i]=(rgba[j]*77+rgba[j+1]*150+rgba[j+2]*29)/256;
  // カメラの傾き：横に長い線（ピンの上の看板など）の角度から求め、まっすぐに直してからさがす
  const B=new Float32Array(141);for(let y=Math.floor(H*.15);y<H*.8;y+=2)for(let x=3;x<W-3;x+=2){const q=y*W+x,gx=Y0[q+1]-Y0[q-1]+.5*(Y0[q+1-W]-Y0[q-1-W]+Y0[q+1+W]-Y0[q-1+W]),gy=Y0[q+W]-Y0[q-W]+.5*(Y0[q+W-1]-Y0[q-W-1]+Y0[q+W+1]-Y0[q-W+1]),m=Math.hypot(gx,gy);
    if(m<50)continue;const a=-Math.atan(gx/gy)*57.296;if(Math.abs(a)<6.9)B[Math.round((a+7)*10)]+=Math.min(m,120)}
  let ra=0,rb=-1;for(let i=6;i<135;i++){let v=0;for(let k=-5;k<=5;k++)v+=B[i+k]*(1-Math.abs(k)/6);if(v>rb){rb=v;ra=i}}
  const an=(ra/10-7)/57.296,cs=Math.cos(an),sn=Math.sin(an),cx=W/2,cy=H/2;let Y=Y0;
  if(Math.abs(an)>.004){Y=new Float32Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const X=clamp(cx+(x-cx)*cs-(y-cy)*sn,0,W-1.01),Z=clamp(cy+(x-cx)*sn+(y-cy)*cs,0,H-1.01),a=X|0,b=Z|0,f=X-a,g=Z-b,q=b*W+a;Y[y*W+x]=(Y0[q]*(1-f)+Y0[q+1]*f)*(1-g)+(Y0[q+W]*(1-f)+Y0[q+W+1]*f)*g}}
  const gs=detectStraight(Y,W,H);if(!gs.length)return null;
  const n=q=>{const x=q[0]-cx,y=q[1]-cy;return[(cx+x*cs-y*sn)/W,(cy+x*sn+y*cs)/H]};
  const out=gs.map(g=>({fl:n(g.fl),fr:n(g.fr),bl:n(g.bl),br:n(g.br),quality:g.quality,score:g.score,pins:g.pins,ra:g.ra}));out[0].lanes=out.slice(0,4).map(g=>({...g}));return out[0];
}
function detectStraight(Y,W,H){
  const D=Math.max(W,H),at=(x,y)=>{x=clamp(x,0,W-1.01);y=clamp(y,0,H-1.01);const a=x|0,b=y|0,fx=x-a,fy=y-b,p=b*W+a;return(Y[p]*(1-fx)+Y[p+1]*fx)*(1-fy)+(Y[p+W]*(1-fx)+Y[p+W+1]*fx)*fy},nn=(x,y)=>Y[(y|0)*W+(x|0)];
  // 1) ピン：等間隔の白い縦じま7本と、その間の暗がり。wはレーンの幅、yは奥の線の高さ
  const comb=(get,cx,y,w)=>{let mn=0,mb=0,lo=999;for(const h of[.11,.17]){const v=y-w*h;for(let k=-3;k<=3;k++){const u=get(cx+w*.134*k,v);mn+=u;if(u<lo)lo=u}for(let k=-3;k<=2;k++)mb+=get(cx+w*.134*(k+.5),v)}
    mn/=14;mb/=12;return(mn-mb)*.55+(lo-mb)*.45};
  let C=[];const w0=D*.04,w1=Math.min(W*.42,D*.26);
  for(let w=w0;w<w1;w*=1.07)for(let y=Math.max(H*.2,w*.3);y<H*.8;y+=Math.max(2,w*.035))for(let cx=w*.45;cx<W-w*.45;cx+=Math.max(1,w*.022)){const v=comb(nn,cx,y,w);if(v>26)C.push([v,cx,y,w])}
  C.sort((a,b)=>b[0]-a[0]);const K=[];for(const c of C){if(K.length>=7)break;if(K.every(k=>Math.hypot(k[1]-c[1],k[2]-c[2])>k[3]*.45))K.push(c)}
  const all=[];
  for(let[v,cx,y,w]of K){
    for(const f of[.03,.015,.007])for(let n=0;n<5;n++){let mv=false;for(const[a,b,c]of[[f,0,0],[-f,0,0],[0,f,0],[0,-f,0],[0,0,f],[0,0,-f]]){const q=comb(at,cx+a*w,y+b*w,w*(1+c));if(q>v){v=q;cx+=a*w;y+=b*w;w*=1+c;mv=true;break}}if(!mv)break}
    if(v<30)continue;
    // 2) 奥の線：ピンのすき間の暗がりから、レーンの板へ変わる高さ
    const lo=q=>{const A=[];for(let i=1;i<24;i++)A.push(at(cx+w*(-.44+.88*i/24),q));A.sort((a,b)=>a-b);return A[2]};let far=null;
    for(let q=y+w*.22;q>y-w*.2;q-=.5){let dn=0,up=255;for(let k=0;k<5;k++)dn+=lo(q+k*w*.012+.5)/5;for(let k=1;k<=4;k++)up=Math.min(up,lo(q-k*.8));if(dn-up>13&&up<dn*.6){let bq=q,bd=-1;for(let e=q+1;e>q-w*.05-2;e-=.5){const d=lo(e+1.2)-lo(e-1.2);if(d>bd){bd=d;bq=e}}far={d:dn-up,y:bq};break}}
    if(!far)continue;
    // カメラがふつうの位置の場合と、ずっと後ろの場合の両方で考え、証拠がはっきり強い時だけ「後ろ」を選ぶ
    const near=lane(at,W,H,D,cx-w/2,cx+w/2,far.y-.5,w,.257),back=lane(at,W,H,D,cx-w/2,cx+w/2,far.y-.5,w,.335);const L=back&&(!near||back.q>near.q+MARGIN)?back:near;if(!L)continue;
    let mx=0,mc=0;for(let i=0;i<=8;i++){const a=clamp(L.bl[0]+(L.fl[0]-L.bl[0])*i/8,0,W),b=clamp(L.br[0]+(L.fr[0]-L.br[0])*i/8,0,W);if(b>a){mx+=(a+b)/2;mc++}}mx/=(mc||1);
    L.pins=v;L.score=L.q*(.5+Math.min(1,v/70))*Math.exp(-(((mx-W/2)/(D*.17))**2));L.quality=L.q;if(L.q>=QMIN)all.push(L);
  }
  // 同じレーンを二重に数えない。良い順に返す
  all.sort((a,b)=>b.score-a.score);const one=[];for(const L of all)if(one.every(o=>Math.abs((o.bl[0]+o.br[0]-L.bl[0]-L.br[0])/2)>(o.br[0]-o.bl[0])*.6||Math.abs(o.bl[1]-L.bl[1])>(o.br[0]-o.bl[0])*.6))one.push(L);return one;
}
const QMIN=2.6,ST=2,K1=[1,1.4,1,.5,1,1.5],MARGIN=1.1;
/* 奥の左右の角から、レーンの縁をたどる */
function lane(at,W,H,D,xl,xr,yf,w,RC){
  const N=Math.min(Math.floor((H-3-yf)/1.5),Math.floor(D*.4/1.5)),st=1.5;if(N<20)return null;
  // u＝1画素下がるごとの横の進み。線の両側の明るさの差を、奥から順にためておく
  const ray=(x0,u,sg)=>{const S=new Float32Array(N+1),P=new Float32Array(N+1),M=new Float32Array(N+1),C=new Float32Array(N+1),l=Math.hypot(u,1);
    for(let i=1;i<=N;i++){const dy=i*st+1,x=x0+u*dy,y=yf+dy,g=.9+dy*.011*820/D,nx=g/l,ny=-u*g/l;let d=0,c=0;if(x>g+1&&x<W-g-2&&y-Math.abs(ny)>1&&y+Math.abs(ny)<H-2){d=sg*(at(x+nx,y+ny)-at(x-nx,y-ny));c=1}
      S[i]=S[i-1]+clamp(d,-32,32);P[i]=P[i-1]+(d>4.5?1:0);M[i]=M[i-1]+(d<-4.5?1:0);C[i]=C[i-1]+c}return{u,x0,S,P,M,C}};
  const sc=(r,k)=>{const c=r.C[k];if(c<Math.max(9,k*.16))return null;const pos=r.P[k]>=r.M[k],T=pos?r.P:r.M;let th=1;for(let z=0;z<3;z++){const a=Math.floor(k*z/3),b=Math.floor(k*(z+1)/3),n=r.C[b]-r.C[a];if(n>4)th=Math.min(th,(T[b]-T[a])/n)}
    return(Math.abs(r.S[k])/c/26+T[k]/c)*(.45+.55*th)*(pos?1:.93)*(.8+.2*Math.min(1,c/k*1.6))};
  const mk=(x,sg)=>{const R=[];for(const dx of[-.03,-.015,0,.015,.03])for(let u=sg>0?-5.6:-1.6;u<=(sg>0?1.6:5.6);u+=.013*Math.max(1,Math.abs(u)*1.1))R.push(ray(x+dx*w,u,sg));return R};
  const RL=mk(xl,1),RR=mk(xr,-1),kOf=(s,ra)=>Math.round(w*(1/ra-1)/s/st);
  // 縁の候補を絞る（長さは、ふつうの立ち位置を仮定）
  const pre=(R,o)=>{const A=[];for(const r of R){let b=0;for(const s of[1,1.5,2.4,4]){const k=kOf(s,RC);if(k<N&&k>14)b=Math.max(b,sc(r,k)||0)}if(b)A.push([b,r])}A.sort((a,b)=>b[0]-a[0]);const Z=[];for(const a of A){if(Z.length>=26)break;if(Z.filter(z=>Math.abs(z[1].u-a[1].u)<.02*(1+Math.abs(a[1].u))).length<1)Z.push(a)}return Z.map(z=>z[1])};
  const A=pre(RL),B=pre(RR),Q=[];
  for(const l of A)for(const r of B){const s=r.u-l.u,wd=r.x0-l.x0;if(s<.5||s>6)continue;
    for(const ra of RC<.3?[.215,.235,.255,.275,.3,.33]:[.28,.305,.33,.36,.4]){const k=Math.round(wd*(1/ra-1)/s/st);if(k>=N-2||k<14)continue;const a=sc(l,k),b=sc(r,k);if(a==null||b==null)continue;
      Q.push({l,r,s,wd,v:K1[0]*(a+b)-K1[3]*Math.abs(l.x0-xl+(r.x0-xr))/w*4-.1*(((ra-RC)/.035)**2)-K1[5]*Math.log(s)})}}
  if(!Q.length)return null;Q.sort((a,b)=>b.v-a.v);
  // ファウルライン：縁の線が終わり、溝の帯が床に変わる高さ
  let best=null;const seen=new Set();
  for(const q of Q){const id=q.l.u.toFixed(2)+q.r.u.toFixed(2);if(seen.has(id))continue;seen.add(id);if(seen.size>24)break;const{l,r,s,wd}=q;
    const step=(R,sg,k)=>{const y=yf+k*st+1;if(y>H-7)return null;let sum=0,ab=0,n=0;for(let i=0;i<10;i++){const x=R.x0+R.u*(k*st+1)+sg*s*(k*st+wd/s)*(.02+.03*i);if(x<1||x>W-2)continue;const d=(at(x,y+2.2)+at(x,y+4))-(at(x,y-2.2)+at(x,y-4));sum+=d/2;ab+=Math.abs(d)/2;n++}return n<4?null:.6*Math.abs(sum/n)+.4*ab/n};
    const drop=(R,k)=>{const m=Math.max(6,Math.round(k*.16));if(k+m>N)return null;const pos=R.P[k]>=R.M[k],T=pos?R.P:R.M,c0=R.C[k]-R.C[k-m],c1=R.C[k+m]-R.C[k];if(c0<m*.6||c1<m*.6)return null;return(T[k]-T[k-m])/c0-(T[k+m]-T[k])/c1};
    const k0=Math.max(14,Math.round(wd*(1/(RC<.3?.345:.43)-1)/s/st)),k1=Math.min(N-4,Math.round(wd*(1/(RC<.3?.19:.27)-1)/s/st));
    for(let k=k0;k<=k1;k++){const a=sc(l,k),b=sc(r,k);if(a==null||b==null)continue;const ra=wd/(wd+s*k*st);
      const h=[step(l,-1,k),step(r,1,k)].filter(v=>v!=null),dr=[drop(l,k),drop(r,k)].filter(v=>v!=null);
      const v=K1[0]*(a+b)+K1[1]*(h.length?Math.min(ST,Math.max(...h)/26):0)+K1[2]*(dr.length?Math.max(...dr):0)-K1[4]*.3*(((ra-RC)/.035)**2)-K1[3]*2*Math.abs((l.x0-xl)+(r.x0-xr))/w-K1[5]*Math.log(s);
      if(!best||v>best.q)best={q:v,l,r,k,s,wd,ra}}
  }
  if(!best)return null;const y=yf+best.k*st+1;
  return{q:best.q,ra:best.ra,bl:[best.l.x0,yf],br:[best.r.x0,yf],fl:[best.l.x0+best.l.u*(y-yf),y],fr:[best.r.x0+best.r.u*(y-yf),y]};
}
/* 2枚の絵のずれ。線を決めたあとにカメラが少し動いた分を求める。[横, 縦, 合わなさ]（人で隠れた所は、合わないものとして外す） */
function drift(a,b,w,h){
  const S=16,n=w*h,g=q=>{const o=new Uint8Array(n);for(let i=0,j=0;i<n;i++,j+=4)o[i]=(q[j]*77+q[j+1]*150+q[j+2]*29)>>8;return o},A=g(a),B=g(b),L=[];
  for(let y=4;y+S<h-4;y+=S)for(let x=4;x+S<w-4;x+=S){let u=0,v=0;for(let j=0;j<S;j+=2)for(let i=0;i<S;i+=2){const p=(y+j)*w+x+i;u+=Math.abs(A[p+1]-A[p-1]);v+=Math.abs(A[p+w]-A[p-w])}if(u+v>420)L.push([Math.min(u,v)+.2*(u+v),x,y])}
  L.sort((p,q)=>q[0]-p[0]);const K=L.slice(0,150);if(K.length<14)return[0,0,99];
  const cost=(dx,dy,t)=>{const C=[];for(const[,x,y]of K){if(x+dx<0||y+dy<0||x+dx+S>w||y+dy+S>h)continue;let s=0,e=0,c=0;for(let j=0;j<S;j+=t)for(let i=0;i<S;i+=t){const d=A[(y+j)*w+x+i]-B[(y+dy+j)*w+x+dx+i];s+=Math.abs(d);e+=d;c++}C.push(Math.max(0,s-.7*Math.abs(e))/c)}if(C.length<K.length*.45)return 99;C.sort((p,q)=>p-q);const m=Math.ceil(C.length*.6);let z=0;for(let i=0;i<m;i++)z+=C[i];return z/m};
  const M=Math.round(Math.max(w,h)*.13);let z=[99,0,0];for(let dy=-M;dy<=M;dy+=2)for(let dx=-M;dx<=M;dx+=2){const c=cost(dx,dy,4)+.006*Math.hypot(dx,dy);if(c<z[0])z=[c,dx,dy]}
  const[,X,Y]=z;z=[99,X,Y];for(let dy=Y-2;dy<=Y+2;dy++)for(let dx=X-2;dx<=X+2;dx++){const c=cost(dx,dy,2);if(c<z[0])z=[c,dx,dy]}
  const sub=(p,o,q)=>{const d=p+q-2*o;return d>0&&p<99&&q<99?clamp((p-q)/(2*d),-.5,.5):0},c0=cost(z[1],z[2],2);
  return[z[1]+sub(cost(z[1]-1,z[2],2),c0,cost(z[1]+1,z[2],2)),z[2]+sub(cost(z[1],z[2]-1,2),c0,cost(z[1],z[2]+1,2)),z[0]];
}
/* 画面側とのやりとり */
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  let A=null;
  self.onmessage=({data:m})=>{
    try{
      if(m.type==='lane')postMessage({type:'lane',id:m.id,guide:detectLane(new Uint8ClampedArray(m.buf),m.w,m.h)});
      else if(m.type==='init')A=new Analyzer({w:m.w,h:m.h,guide:m.guide,lag:m.lag,mem:m.mem});
      else if(m.type==='drift')postMessage({type:'drift',id:m.id,d:drift(new Uint8ClampedArray(m.a),new Uint8ClampedArray(m.b),m.w,m.h)})
      else if(m.type==='frame'){const ev=A?A.frame(new Uint8ClampedArray(m.buf),m.t):[];for(const e of ev)delete e.track;postMessage({type:'did',job:m.job,ev,t:m.t,s:A?A.shift:null})}
      else if(m.type==='end'){const ev=A?A.flush():[];A=null;for(const e of ev)delete e.track;postMessage({type:'ended',id:m.id,ev})}
      else if(m.type==='stop')A=null;
    }catch(e){A=null;postMessage({type:'error',id:m.id,job:m.job,message:String(e&&e.stack||e)})}
  };
}
if(typeof module!=='undefined')module.exports={drift,Analyzer,detectLane,homography,median,clamp};
