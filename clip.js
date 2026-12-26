'use strict';
/* 線つきの動画を、再生せずに1コマずつ作る（録画し直さないので、コマが抜けない）。使えない端末では null を返し、再生しながら作る方法に切りかえる
   o:{a,b（使う秒）,W,H,out（描くキャンバス）,paint(元の絵,秒),hold（最後に止める秒）,sound:'mic'|'se'|'off',render(長さ)→AudioBuffer,prog,alive} */
async function fastClip(blob,o){
  if(typeof VideoEncoder==='undefined'||typeof VideoFrame==='undefined')return null;const M=await openMp4(blob);if(!M||!o.alive())return null;
  let cf=null;for(const c of['avc1.64002a','avc1.640028','avc1.4d002a','avc1.42002a','avc1.42e01f']){const q={codec:c,width:o.W,height:o.H,bitrate:o.W>1300?12e6:9e6,framerate:60,avc:{format:'avc'}};try{if((await VideoEncoder.isConfigSupported(q)).supported){cf=q;break}}catch(e){}}if(!cf)return null;
  let err=null,avcC=null,E=null;const V=[];
  try{
    const k=Math.min(1,1440/Math.max(M.W,M.H)),src=document.createElement('canvas');src.width=src.videoWidth=Math.round(M.W*k/2)*2;src.height=src.videoHeight=Math.round(M.H*k/2)*2;const x=src.getContext('2d');
    E=new VideoEncoder({output:(c,m)=>{const d=new Uint8Array(c.byteLength);c.copyTo(d);V.push({data:d,t:c.timestamp/1e6,k:c.type==='key'});const q=m&&m.decoderConfig&&m.decoderConfig.description;if(q)avcC=q instanceof ArrayBuffer?new Uint8Array(q.slice(0)):new Uint8Array(q.buffer.slice(q.byteOffset,q.byteOffset+q.byteLength))},error:e=>err=e});E.configure(cf);
    let last=-1,key=-9,n=0;const put=t=>{const f=new VideoFrame(o.out,{timestamp:Math.round(t*1e6)});E.encode(f,{keyFrame:t-key>=2&&(key=t,true)});f.close();n++},slow=async()=>{while(E.encodeQueueSize>5&&!err&&o.alive())await new Promise(r=>setTimeout(r,3));if(err)throw err},all=o.b-o.a+(o.hold||0);
    await decodeRun(M,span(M,o.a,o.b),(f,t)=>{if(err)throw err;if(t<o.a-.001||t>o.b||t-last<.0145)return;last=t;drawFrame(x,f,M,[0,0,M.W,M.H],src.width,src.height);o.paint(src,t);put(t-o.a);o.prog((t-o.a)/all)},slow,o.alive);
    if(!o.alive()||n<8)return null;const t1=last-o.a;for(let i=1;i<=(o.hold||0)*20;i++){o.paint(src,last+i/20);put(t1+i/20);await slow();if(!o.alive())return null}
    await E.flush();if(err||!avcC||!V.length)return null;const end=t1+(o.hold||0)+.02,T=[];
    V.sort((a,b)=>a.t-b.t);const TS=90000,q=V.map(v=>Math.round(v.t*TS));V.forEach((v,i)=>v.d=Math.max(1,(i<V.length-1?q[i+1]:Math.round(end*TS))-q[i]));T.push({S:V,ts:TS,video:true,stsd:M4.avc1(o.W,o.H,avcC),trak:M4.trak(1,TS,{w:o.W,h:o.H})});
    if(o.sound==='mic'&&M.audio&&/^(mp4a|Opus)$/.test(M.audio.fmt)){ // 元の音は、作り直さずにそのまま使う
      const L=M.audio.S.filter(s=>s.t>=o.a-.012&&s.t<=o.b);if(L.length){const S=[];for(const s of L)S.push({data:new Uint8Array(await blob.slice(s.o,s.o+s.n).arrayBuffer()),d:s.d,k:true});T.push({S,ts:M.audio.ts,stsd:M.audio.stsd,trak:M4.trak(2,M.audio.ts,null)})}}
    if(o.sound==='se'){const A=await encodeSound(await o.render(end));if(!A)return null;T.push(A)}
    const buf=M4.write(M4.ftyp(),T,M4.mvhd(1000),1000);return buf?new Blob([buf],{type:'video/mp4'}):null;
  }catch(e){return null}finally{try{if(E&&E.state!=='closed')E.close()}catch(e){}}
}
/* 計算で作った音 → 動画に入れられる形 */
async function encodeSound(B){
  if(typeof AudioEncoder==='undefined'||typeof AudioData==='undefined')return null;const R=B.sampleRate,X=B.getChannelData(0);
  for(const codec of['mp4a.40.2','opus']){const q={codec,sampleRate:R,numberOfChannels:1,bitrate:128000};try{if(!(await AudioEncoder.isConfigSupported(q)).supported)continue}catch(e){continue}
    const S=[];let desc=null,err=null;const A=new AudioEncoder({output:(c,m)=>{const d=new Uint8Array(c.byteLength);c.copyTo(d);S.push({data:d,d:Math.round((c.duration||(codec==='opus'?20000:1024/R*1e6))*R/1e6),k:true});const z=m&&m.decoderConfig&&m.decoderConfig.description;if(z)desc=new Uint8Array(z instanceof ArrayBuffer?z.slice(0):z.buffer.slice(z.byteOffset,z.byteOffset+z.byteLength))},error:e=>err=e});
    try{A.configure(q);for(let i=0;i<X.length;i+=9600){const d=X.slice(i,i+9600),f=new AudioData({format:'f32-planar',sampleRate:R,numberOfFrames:d.length,numberOfChannels:1,timestamp:Math.round(i/R*1e6),data:d});A.encode(f);f.close()}await A.flush()}catch(e){err=e}finally{try{A.close()}catch(e){}}
    if(err||!S.length||(codec!=='opus'&&!desc))continue;return{S,ts:R,stsd:M4.snd(codec==='opus'?'opus':'mp4a',1,R,desc),trak:M4.trak(2,R,null)}}
  return null;
}
