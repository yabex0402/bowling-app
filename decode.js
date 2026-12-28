'use strict';
/* 動画を、再生せずにコマへ直接ほどく（WebCodecs）。使えない端末や形式では null を返し、これまで通り再生しながら分析する */
async function openMp4(blob){
  if(typeof VideoDecoder==='undefined'||typeof EncodedVideoChunk==='undefined')return null;
  try{
    const rd=async(a,b)=>new Uint8Array(await blob.slice(a,b).arrayBuffer()),nm=(U,o)=>String.fromCharCode(U[o],U[o+1],U[o+2],U[o+3]);let mo=null;
    for(let p=0,n=0;p+8<=blob.size&&n<60;n++){const H=await rd(p,p+16),V=new DataView(H.buffer);let z=V.getUint32(0);if(z===1)z=Number(V.getBigUint64(8));else if(z===0)z=blob.size-p;if(z<8)return null;const t=nm(H,4);if(t==='moof')return null;if(t==='moov'){if(z>6e7)return null;mo=await rd(p,p+z)}p+=z;if(mo)break}
    if(!mo)return null;const D=new DataView(mo.buffer),kids=(a,b)=>{const r=[];while(a+8<=b){const n=D.getUint32(a);if(n<8||a+n>b)break;r.push({t:nm(mo,a+4),a:a+8,e:a+n});a+=n}return r},ks=k=>kids(k.a,k.e),get=(k,...P)=>{for(const t of P){k=k&&ks(k).find(q=>q.t===t)}return k},u=(k,o)=>D.getUint32(k.a+o);
    const root={a:8,e:mo.length},mts=(k=>mo[k.a]?u(k,20):u(k,12))(get(root,'mvhd'));if(get(root,'mvex'))return null;
    const table=(tr,st,ts)=>{
      const tab=(t,f)=>{const k=get(st,t);if(!k)return null;const n=u(k,4),r=[];for(let i=0;i<n;i++)r.push(f(k.a+8,i));return r},tt=tab('stts',(o,i)=>[D.getUint32(o+i*8),D.getUint32(o+i*8+4)]),ct=tab('ctts',(o,i)=>[D.getUint32(o+i*8),D.getInt32(o+i*8+4)]),ss=tab('stss',(o,i)=>D.getUint32(o+i*4)),sc=tab('stsc',(o,i)=>[D.getUint32(o+i*12),D.getUint32(o+i*12+4)]),co=tab('stco',(o,i)=>D.getUint32(o+i*4))||tab('co64',(o,i)=>Number(D.getBigUint64(o+i*8)));
      const zk=get(st,'stsz'),z1=u(zk,4),N=u(zk,8);if(!N||!tt||!sc||!co)return null;
      let sh=0;const el=get(tr,'edts','elst');if(el){const v=mo[el.a],n=u(el,4);let o=el.a+8,d=0;for(let i=0;i<n;i++){const du=v?Number(D.getBigUint64(o)):D.getUint32(o),mt=v?Number(D.getBigInt64(o+8)):D.getInt32(o+4);if(mt<0)d+=du/mts;else{sh=d-mt/ts;break}o+=v?20:12}}
      const S=[],key=ss&&new Set(ss);let i=0,t=0,ti=0,tn=0,ci=0,cn=0;for(let c=0,q=0;c<co.length&&i<N;c++){while(q+1<sc.length&&sc[q+1][0]<=c+1)q++;let o=co[c];for(let k=0;k<sc[q][1]&&i<N;k++){while(ti<tt.length&&tn>=tt[ti][0]){ti++;tn=0}while(ct&&ci<ct.length&&cn>=ct[ci][0]){ci++;cn=0}const n=z1||u(zk,12+i*4),d=ti<tt.length?tt[ti][1]:0;S.push({o,n,d,t:(t+(ct&&ct[ci]?ct[ci][1]:0))/ts+sh,k:!key||key.has(i+1)});t+=d;tn++;cn++;o+=n;i++}}
      return{S,t,N}};
    const sound=()=>{for(const tr of ks(root).filter(k=>k.t==='trak')){const md=get(tr,'mdia'),hd=get(md,'hdlr');if(!hd||nm(mo,hd.a+8)!=='soun')continue;const mh=get(md,'mdhd'),ts=mo[mh.a]?u(mh,20):u(mh,12),st=get(md,'minf','stbl'),sd=get(st,'stsd');if(!sd)return null;const Z=table(tr,st,ts);return Z&&Z.S.length?{S:Z.S,ts,stsd:mo.slice(sd.a-8,sd.e),fmt:nm(mo,sd.a+12)}:null}return null};
    for(const tr of ks(root).filter(k=>k.t==='trak')){
      const md=get(tr,'mdia'),hd=get(md,'hdlr');if(!hd||nm(mo,hd.a+8)!=='vide')continue;
      const mh=get(md,'mdhd'),ts=mo[mh.a]?u(mh,20):u(mh,12),st=get(md,'minf','stbl'),sd=get(st,'stsd'),e0=sd.a+8,fmt=nm(mo,e0+4),W0=D.getUint16(e0+32),H0=D.getUint16(e0+34),ex=kids(e0+86,e0+D.getUint32(e0));let codec='',desc=null;const hex=v=>v.toString(16).padStart(2,'0');
      if(/^avc[13]$/.test(fmt)){const c=ex.find(k=>k.t==='avcC');if(!c)return null;desc=mo.slice(c.a,c.e);codec=`avc1.${hex(desc[1])}${hex(desc[2])}${hex(desc[3])}`}
      else if(/^h(vc|ev)1$/.test(fmt)){const c=ex.find(k=>k.t==='hvcC');if(!c)return null;desc=mo.slice(c.a,c.e);let f=0,v=new DataView(desc.buffer).getUint32(2);for(let i=0;i<32;i++){f=(f<<1|v&1)>>>0;v>>>=1}let cs=[...desc.slice(6,12)];while(cs.length&&!cs.at(-1))cs.pop();codec=`${fmt}.${['','A','B','C'][desc[1]>>6]}${desc[1]&31}.${f.toString(16)}.${desc[1]&32?'H':'L'}${desc[12]}${cs.map(x=>'.'+x.toString(16)).join('')}`}
      else return null;
      const th=get(tr,'tkhd'),mx=th.a+(mo[th.a]?52:40),a=D.getInt32(mx),b=D.getInt32(mx+4),rot=((Math.round(Math.atan2(b,a)*2/Math.PI)*90)+360)%360;
      const Z=table(tr,st,ts);if(!Z)return null;const{S,t,N}=Z;
      if(!S.length||S.at(-1).o+S.at(-1).n>blob.size)return null;const cf={codec,description:desc,codedWidth:W0,codedHeight:H0,optimizeForLatency:false};let ok=false;for(const h of['prefer-hardware','no-preference'])try{if((await VideoDecoder.isConfigSupported({...cf,hardwareAcceleration:h})).supported){cf.hardwareAcceleration=h;ok=true;break}}catch(x){}
      if(!ok)return null;const T=rot%180;return{cf,S,rot,W:T?H0:W0,H:T?W0:H0,cw:W0,ch:H0,audio:sound(),dur:Math.max(...S.slice(-40).map(s=>s.t))+t/ts/N,blob};
    }return null;
  }catch(e){return null}
}
/* 上下を正しくして、必要な所だけを描く。[x0,y0,x1,y1] は正しい向きでの場所 */
function drawFrame(x,f,M,B,w,h){const[x0,y0,x1,y1]=B,kx=w/(x1-x0),ky=h/(y1-y0);x.setTransform(kx,0,0,ky,-x0*kx,-y0*ky);if(M.rot===90){x.translate(M.W,0);x.rotate(Math.PI/2)}else if(M.rot===180){x.translate(M.W,M.H);x.rotate(Math.PI)}else if(M.rot===270){x.translate(0,M.H);x.rotate(-Math.PI/2)}x.drawImage(f,0,0,M.cw,M.ch);x.setTransform(1,0,0,1,0,0)}
/* コマの中の必要な所を、色の形を変えずにそのまま取り出す（描くより、ずっと速い）。できない形式なら null */
function copyFrame(f,M,B){
  if(!/^(I420|NV12)$/.test(f.format||''))return null;const[x0,y0,x1,y1]=B,W=M.W,H=M.H,q=M.rot===90?[y0,W-x1,y1,W-x0]:M.rot===180?[W-x1,H-y1,W-x0,H-y0]:M.rot===270?[H-y1,x0,H-y0,x1]:[x0,y0,x1,y1],v=f.visibleRect,a=q[0]&~1,b=q[1]&~1,c=Math.min(v.width,q[2]+1&~1),d=Math.min(v.height,q[3]+1&~1),rect={x:v.x+a,y:v.y+b,width:c-a&~1,height:d-b&~1};
  const buf=new ArrayBuffer(f.allocationSize({rect}));return f.copyTo(buf,{rect}).then(L=>({buf,L:L.map(l=>({offset:l.offset,stride:l.stride})),fw:rect.width,fh:rect.height,rot:M.rot,full:!!(f.colorSpace&&f.colorSpace.fullRange)}));
}
/* L＝ほどくコマの一覧。1コマごとに each(frame,秒) を呼ぶ。wait()＝計算が追いつくまで待つ */
async function decodeRun(M,L,each,wait,alive){
  let err=null,last=performance.now(),n=0;const V=new VideoDecoder({output:f=>{last=performance.now();n++;let z=null;try{if(!err&&alive())z=each(f,f.timestamp/1e6)}catch(e){err=e}if(z&&z.then)z.catch(e=>{err=err||e}).finally(()=>f.close());else f.close()},error:e=>{err=e}});V.configure(M.cf);
  try{let i=0;while(i<L.length&&alive()&&!err){ // となり合うコマは、まとめて読む
      let j=i,z=L[i].o,e=z;while(j<L.length&&j-i<90&&L[j].o>=e&&L[j].o-e<2e5&&L[j].o+L[j].n-z<6e6){e=L[j].o+L[j].n;j++}if(j===i){e=L[i].o+L[i].n;j=i+1}
      const U=new Uint8Array(await M.blob.slice(z,e).arrayBuffer());
      for(;i<j&&alive()&&!err;i++){const s=L[i];while(V.decodeQueueSize>10&&!err&&alive()){await new Promise(r=>setTimeout(r,4));if(performance.now()-last>6000)throw new Error('stall')}await wait();if(err||!alive()||V.state!=='configured')break;V.decode(new EncodedVideoChunk({type:s.k?'key':'delta',timestamp:Math.round(s.t*1e6),data:U.subarray(s.o-z,s.o-z+s.n)}))}}
    if(!err&&alive()&&V.state==='configured')await Promise.race([V.flush(),new Promise((_,no)=>{const k=setInterval(()=>{if(err||!alive()||performance.now()-last>6000||V.state==='closed'){clearInterval(k);no(err||new Error('stall'))}},300);V.flush.k=k})]);
  }finally{clearInterval(V.flush&&V.flush.k);if(V.state!=='closed')V.close()}
  if(err)throw err;return n;
}
/* from〜to秒のコマの一覧（手前のキーフレームから） */
function span(M,a,b){const S=M.S;let i=S.findIndex(s=>s.t>=a);if(i<0)i=S.length-1;while(i>0&&!S[i].k)i--;while(i>0&&S[i].t>a){i--;while(i>0&&!S[i].k)i--}let j=i;for(let k=i;k<S.length;k++)if(S[k].t<=b)j=k;return S.slice(i,j+1)}
/* 投げた所だけをさがす：とびとびのコマ（キーフレーム）でピンのあたりを見て、動いた所の前後を返す */
async function findThrows(M,P,alive){
  const K=M.S.filter(s=>s.k),all=[[0,M.dur+1]];if(M.dur<9||K.length<6||M.dur/K.length>2.2)return all;
  const fw=P.br[0]-P.bl[0],yf=(P.bl[1]+P.br[1])/2,B=[Math.max(0,P.bl[0]),Math.max(0,yf-fw*.36),Math.min(M.W,P.br[0]),Math.max(4,yf-fw*.05)];if(!(B[2]-B[0]>8&&B[3]-B[1]>4))return all;
  const c=document.createElement('canvas');c.width=48;c.height=20;const x=c.getContext('2d',{willReadFrequently:true}),A=[];
  await decodeRun(M,K,(f,t)=>{drawFrame(x,f,M,B,48,20);const d=x.getImageData(0,0,48,20).data,g=new Uint8Array(960);for(let i=0;i<960;i++)g[i]=(d[i*4]*77+d[i*4+1]*150+d[i*4+2]*29)>>8;A.push([t,g])},async()=>{},alive);
  if(A.length<6)return all;A.sort((a,b)=>a[0]-b[0]);const D=[];for(let i=1;i<A.length;i++){let s=0;for(let k=0;k<960;k++)s+=Math.abs(A[i][1][k]-A[i-1][1][k]);D.push([A[i-1][0],A[i][0],s/960])}
  const v=D.map(d=>d[2]).sort((a,b)=>a-b),th=Math.max(5,v[v.length>>2]*2.6),R=[];
  for(let i=0;i<D.length;i++){if(D[i][2]<th||(i&&D[i-1][2]>=th))continue;const a=Math.max(0,D[i][0]-4.4),b=D[i][1]+4.4;/* 静かな所から動き始めた所 */const l=R.at(-1);if(l&&a<l[1]+.8)l[1]=Math.max(l[1],b);else R.push([a,b])}
  if(!R.length)return all;const n=R.reduce((s,r)=>s+Math.min(M.dur,r[1])-r[0],0);return n>M.dur*.8?all:R;
}
