'use strict';
/* 回転数。ボールだけを切り抜いた小さな白黒画像（N×N）の並びから、同じ模様が戻ってくる周期をさがす。
   frames=[{t:秒, g:Float32Array(N*N)}]。模様が見えない（単色など）時は ok:false */
function rpmOf(frames,N,R=2){
  // 同じ絵が続くコマ（変換された動画に多い）は1枚にまとめる
  const F=[];for(const f of frames.slice().sort((a,b)=>a.t-b.t)){const l=F.at(-1);let d=0;if(l)for(let i=0;i<f.g.length;i+=3)d+=Math.abs(f.g[i]-l.g[i]);if(!l||d/f.g.length*3>1.2)F.push(f)}
  const n=F.length;if(n<14||F[n-1].t-F[0].t<.6)return{ok:false,why:'short'};
  const ix=[],wt=[],c=(N-1)/2;for(let y=0;y<N;y++)for(let x=0;x<N;x++){const r=Math.hypot(x-c,y-c)/c;if(r<.8){ix.push(y*N+x);wt.push(1)}}
  const m=ix.length,V=F.map(f=>{const v=new Float32Array(m);let s=0;for(let i=0;i<m;i++)s+=v[i]=f.g[ix[i]];s/=m;for(let i=0;i<m;i++)v[i]-=s;return v});
  // 照明の映り込みは、回転しても動かない。前後のコマの真ん中の値を引いて消す
  const W=V.map((v,k)=>{const o=new Float32Array(m),q=[];const js=[];for(let j=0;j<n;j++)if(Math.abs(F[j].t-F[k].t)<.5)js.push(j);
    for(let i=0;i<m;i++){q.length=0;for(const j of js)q.push(V[j][i]);q.sort((a,b)=>a-b);o[i]=v[i]-q[q.length>>1]}return o});
  // 少しぼかして、位置の小さなずれを許す
  const id=new Int32Array(N*N).fill(-1);ix.forEach((p,i)=>id[p]=i);
  const near=ix.map(p=>[p,p-1,p+1,p-N,p+N,p-N-1,p-N+1,p+N-1,p+N+1].map(q=>id[q]).filter(q=>q>=0));
  const U=W.map(v=>{const o=new Float32Array(m);let s=0;for(let i=0;i<m;i++){let a=0;for(const q of near[i])a+=v[q];s+=o[i]=a/near[i].length}s/=m;for(let i=0;i<m;i++)o[i]=Math.max(-40,Math.min(40,o[i]-s));return o});
  const SH=[];for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){const A=[],B=[];for(let i=0;i<m;i++){const q=id[ix[i]+dy*N+dx];if(q>=0&&q!==undefined){A.push(i);B.push(q)}}SH.push([Int32Array.from(A),Int32Array.from(B),dx*dx+dy*dy])}
  const E=U.map(v=>{let s=0;for(const u of v)s+=u*u;return Math.sqrt(s/m)}),em=[...E].sort((a,b)=>a-b)[n>>1];
  const D=[];for(let a=0;a<n;a++)for(let b=a+1;b<n;b++){const dt=F[b].t-F[a].t;if(dt>1.55)break;let q=-9;for(const[A,B,d]of SH){let s=0,x=0,y=0;for(let i=0;i<A.length;i++){const u=U[a][A[i]],v=U[b][B[i]];s+=u*v;x+=u*u;y+=v*v}const c=s/Math.sqrt(Math.max(x,em*em*A.length*.2)*Math.max(y,em*em*A.length*.2))-d*.01;if(c>q)q=c}D.push([dt,q,Math.min(4,Math.max(.25,(E[a]*E[a]+E[b]*E[b])/2/(em*em)))])}
  // ずれ時間ごとの似かた
  const st=.008,K=Math.ceil(1.7/st),A=new Float32Array(K+1),B=new Float32Array(K+1);for(const[d,v,g]of D){const p=d/st;for(let k=Math.max(0,Math.floor(p-3));k<=Math.min(K,p+3);k++){const w=g*Math.exp(-(((k-p)/1.6)**2));A[k]+=v*w;B[k]+=w}}
  const S=d=>{const p=d/st,k=Math.floor(p);if(k+1>K)return null;const f=p-k,w=B[k]*(1-f)+B[k+1]*f;return w>1?(A[k]*(1-f)+A[k+1]*f)/w:null};
  const sc=T=>{let u=0,l=0,cu=0,cl=0;for(let h=1;h<=3;h++){const a=S(T*h),b=S(T*(h-.5));if(a!=null){u+=a;cu++}if(b!=null){l+=b;cl++}}return cu&&cl?[u/cu-l/cl,u/cu,cu]:[-1,0,0]};
  const L=[];for(let r=120;r<=620;r+=2){const T=60/r,[z,p,h]=sc(T);L.push({r,z,p,h})}
  const pk=L.filter((q,i)=>i&&i<L.length-1&&q.z>=L[i-1].z&&q.z>=L[i+1].z).sort((a,b)=>b.z-a.z);if(!pk.length)return{ok:false,why:'flat'};
  // 本当の周期の2倍・3倍や1.5倍でも似て見えるので、同じくらい強いものの中で一番速い回転を選ぶ
  let b=pk[0];for(const q of pk)if(q.z>pk[0].z*.72&&q.r>b.r)b=q;
  const o=pk.find(q=>Math.abs(q.r/b.r-1)>.1&&![1/4,2/7,1/3,.4,.5,2/3].some(k=>Math.abs(q.r/b.r-k)<.035)),gap=b.z-(o?Math.max(0,o.z):0);
  return{ok:b.z>.115&&gap>.05&&em>2.2&&b.h>=2,rpm:b.r,z:+b.z.toFixed(2),gap:+gap.toFixed(2),e:+em.toFixed(1)};
}
/* 時間の区切りを変えて6回測り、5回以上そろった時だけ数字を出す。コマ数が少ない動画と、模様がうすいボールでは厳しくする */
function rpmShot(frames,N){
  const F=frames.slice().sort((a,b)=>a.t-b.t),n=F.length;if(n<14)return null;
  const fps=n/Math.max(.1,F[n-1].t-F[0].t),lim=fps*15.6,W=[[0,1],[0,.62],[0,.5],[.12,.7],[.2,.8],[.35,1]].map(([a,b])=>rpmOf(F.slice(n*a|0,Math.ceil(n*b)),N)).filter(q=>q.rpm&&q.rpm<lim);
  let B=[],G=0;for(const r of W){const A=W.filter(q=>Math.abs(q.rpm/r.rpm-1)<.06),g=A.reduce((s,q)=>s+Math.max(0,q.gap),0);if(A.length>B.length||(A.length===B.length&&g>G)){B=A;G=g}}
  const e=B.reduce((s,q)=>s+q.e,0)/B.length,v=B.map(q=>q.rpm).sort((a,b)=>a-b);
  return B.length>=5&&(G>=(fps<42?.8:.6)||(e>=12&&G>=.26))?Math.round(v[v.length>>1]/5)*5:null;
}
if(typeof module!=='undefined')module.exports={rpmOf,rpmShot};

if(typeof importScripts==='function')onmessage=({data:m})=>{let r=null;try{r=rpmShot(m.f,32)}catch(e){}postMessage({id:m.id,rpm:r})};
