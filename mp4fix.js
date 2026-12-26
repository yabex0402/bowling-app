'use strict';
/* 録画したMP4を、どのアプリでも正しい長さで再生できる普通の形に組み直す。
   （ブラウザの録画は、細切れの形で、長さの情報も正しくないことがある）うまくいかなければ null を返す */
const M4={
  u32:a=>{const b=new Uint8Array(a.length*4),v=new DataView(b.buffer);a.forEach((x,i)=>v.setUint32(i*4,x>>>0));return b},
  box(t,...p){let n=8;for(const x of p)n+=x.length;const b=new Uint8Array(n);new DataView(b.buffer).setUint32(0,n);for(let i=0;i<4;i++)b[4+i]=t.charCodeAt(i);let o=8;for(const x of p){b.set(x,o);o+=x.length}return b},
  /* T＝[{S:[{data,d,k,c}], ts, stsd, head(stbl,長さ)}]。映像と音を0.5秒ずつ交互に並べる */
  write(ftyp,T,mvhd,mts){
    const{u32,box}=M4,C=[];let D=0;for(const t of T){let q=0,z=0,c=null;t.C=[];for(const s of t.S){if(!c||(q-c.t)/t.ts>=.5){c={t:q,at:q/t.ts,L:[],n:0,tr:t};t.C.push(c);C.push(c)}c.L.push(s);c.n+=s.data.length;q+=s.d}t.dur=q;D=Math.max(D,q/t.ts)}
    C.sort((a,b)=>a.at-b.at);const run=(S,k)=>{const r=[];for(const s of S){const l=r.length;if(l&&r[l-1]===s[k])r[l-2]++;else r.push(1,s[k])}return r};
    const build=off=>{let o=off;for(const c of C){c.o=o;o+=c.n}return box('moov',mvhd(Math.round(D*mts)),...T.map(t=>{const S=t.S,tt=run(S,'d'),K=S.map((s,i)=>s.k?i+1:0).filter(Boolean),P=[t.stsd,box('stts',u32([0,tt.length/2,...tt]))];if(t.video&&K.length&&K.length<S.length)P.push(box('stss',u32([0,K.length,...K])));if(S.some(s=>s.c)){const c=run(S.map(s=>({c:s.c||0})),'c');P.push(box('ctts',u32([0x01000000,c.length/2,...c])))}
      const sc=[];t.C.forEach((c,i)=>{if(!i||t.C[i-1].L.length!==c.L.length)sc.push(i+1,c.L.length,1)});P.push(box('stsc',u32([0,sc.length/3,...sc])),box('stsz',u32([0,0,S.length,...S.map(s=>s.data.length)])),box('stco',u32([0,t.C.length,...t.C.map(c=>c.o)])));return t.trak(box('stbl',...P),Math.round(t.dur/t.ts*mts),t.dur)}))};
    const off=ftyp.length+build(0).length+8,size=C.reduce((a,c)=>a+c.n,0);if(off+size>4e9)return null;const out=new Uint8Array(off+size);out.set(ftyp,0);out.set(build(off),ftyp.length);new DataView(out.buffer).setUint32(off-8,size+8);out.set([109,100,97,116],off-4);for(const c of C){let o=c.o;for(const s of c.L){out.set(s.data,o);o+=s.data.length}}return out.buffer;
  },
  ftyp:()=>M4.box('ftyp',new TextEncoder().encode('isom\0\0\x02\0isomiso2avc1mp41')),
  mvhd:mts=>d=>M4.box('mvhd',M4.u32([0,0,0,mts,d,0x10000,0x01000000,0,0,0x10000,0,0,0,0x10000,0,0,0,0x40000000,0,0,0,0,0,0,9])),
  /* 新しく作る1本分。v＝{w,h}（映像）か null（音） */
  trak:(id,ts,v)=>(stbl,d,md)=>{const{box,u32}=M4,z=t=>new TextEncoder().encode(t),tk=u32([7,0,0,id,0,d,0,0,0,0,0x10000,0,0,0,0x10000,0,0,0,0x40000000,v?v.w<<16:0,v?v.h<<16:0]);if(!v)new DataView(tk.buffer).setUint16(36,0x100);
    return box('trak',box('tkhd',tk),box('mdia',box('mdhd',u32([0,0,0,ts,md,0x55c40000])),box('hdlr',u32([0,0]),z(v?'vide':'soun'),u32([0,0,0]),z('STRIKON\0')),box('minf',v?box('vmhd',u32([1,0,0])):box('smhd',u32([0,0])),box('dinf',box('dref',u32([0,1]),box('url ',u32([1])))),stbl)))},
  avc1(w,h,c){const b=new Uint8Array(78),v=new DataView(b.buffer);v.setUint16(6,1);v.setUint16(24,w);v.setUint16(26,h);v.setUint32(28,0x480000);v.setUint32(32,0x480000);v.setUint16(40,1);v.setUint16(74,24);v.setInt16(76,-1);return M4.box('stsd',M4.u32([0,1]),M4.box('avc1',b,M4.box('avcC',c)))},
  snd(kind,ch,rate,desc){const b=new Uint8Array(28),v=new DataView(b.buffer);v.setUint16(6,1);v.setUint16(16,ch);v.setUint16(18,16);v.setUint32(24,rate<<16);let e;
    if(kind==='mp4a'){const t=(g,...p)=>{const n=p.reduce((a,x)=>a+x.length,0),o=new Uint8Array(n+2);o[0]=g;o[1]=n;let i=2;for(const x of p){o.set(x,i);i+=x.length}return o};e=M4.box('esds',M4.u32([0]),t(3,[0,1,0],t(4,[0x40,0x15,0,0,0,0,1,0xf4,0,0,1,0xf4,0],t(5,desc)),t(6,[2])))}
    else{const q=desc&&desc.length>=19?desc:null,o=new Uint8Array(11),w=new DataView(o.buffer);o[1]=ch;w.setUint16(2,q?q[10]|q[11]<<8:312);w.setUint32(4,rate);e=M4.box('dOps',o)}
    return M4.box('stsd',M4.u32([0,1]),M4.box(kind==='mp4a'?'mp4a':'Opus',b,e))}
};
function fixMp4(buf){
  const D=new DataView(buf),U=new Uint8Array(buf),type=o=>String.fromCharCode(U[o+4],U[o+5],U[o+6],U[o+7]);
  const kids=(a,b)=>{const r=[];while(a+8<=b){let n=D.getUint32(a),h=8;if(n===1){n=Number(D.getBigUint64(a+8));h=16}else if(n===0)n=b-a;if(n<h||a+n>b)break;r.push({t:type(a),a,h,e:a+n});a+=n}return r};
  const find=(p,...path)=>{for(const t of path){p=p&&kids(p.a+p.h,p.e).find(k=>k.t===t)}return p};
  try{
    const top=kids(0,buf.byteLength),moov=top.find(k=>k.t==='moov'),ftyp=top.find(k=>k.t==='ftyp'),moofs=top.filter(k=>k.t==='moof');if(!moov||!moofs.length)return null;
    const traks=kids(moov.a+8,moov.e).filter(k=>k.t==='trak');if(!traks.length||traks.length>2)return null;
    const mvhd=find(moov,'mvhd'),full=(k,o)=>D.getUint32(k.a+k.h+o),mts=U[mvhd.a+mvhd.h]?full(mvhd,20):full(mvhd,12),copy=k=>U.slice(k.a,k.e),setDur=(k,v0,v1,val)=>{const b=copy(k),v=new DataView(b.buffer);if(b[k.h])v.setBigUint64(k.h+v1,BigInt(val));else v.setUint32(k.h+v0,val);return b},trexs=kids((find(moov,'mvex')||{a:0,e:0}).a+8,(find(moov,'mvex')||{e:0}).e).filter(k=>k.t==='trex'),T=[];if(!mts)return null;
    for(const trak of traks){
      const tkhd=find(trak,'tkhd'),mdia=find(trak,'mdia'),mdhd=find(mdia,'mdhd'),hdlr=find(mdia,'hdlr'),minf=find(mdia,'minf'),stsd=find(find(minf,'stbl'),'stsd'),id=full(tkhd,U[tkhd.a+tkhd.h]?20:12),trex=trexs.find(k=>full(k,4)===id),video=type(hdlr.a+hdlr.h+4)==='vide';
      const defDur=trex?full(trex,12):0,defSize=trex?full(trex,16):0,defFlags=trex?full(trex,20):0,S=[];   // d:長さ, k:キーフレーム, c:表示のずれ
      for(const m of moofs)for(const tf of kids(m.a+8,m.e).filter(k=>k.t==='traf')){
        const h=find(tf,'tfhd'),hf=full(h,0)&0xffffff;if(full(h,4)!==id)continue;let q=h.a+h.h+8,base=m.a,dd=defDur,ds=defSize,df=defFlags;
        if(hf&1){base=Number(D.getBigUint64(q));q+=8}if(hf&2)q+=4;if(hf&8){dd=D.getUint32(q);q+=4}if(hf&16){ds=D.getUint32(q);q+=4}if(hf&32){df=D.getUint32(q);q+=4}
        let next=null;
        for(const r of kids(tf.a+tf.h,tf.e).filter(k=>k.t==='trun')){const v=U[r.a+r.h],f=full(r,0)&0xffffff,n=full(r,4);let p=r.a+r.h+8,o=next,ff=null;
          if(f&1){o=base+D.getInt32(p);p+=4}if(o==null)return null;if(f&4){ff=D.getUint32(p);p+=4}
          for(let i=0;i<n;i++){let d=dd,z=ds,fl=i===0&&ff!=null?ff:df,c=0;if(f&0x100){d=D.getUint32(p);p+=4}if(f&0x200){z=D.getUint32(p);p+=4}if(f&0x400){fl=D.getUint32(p);p+=4}if(f&0x800){c=v?D.getInt32(p):D.getUint32(p);p+=4}
            if(o+z>buf.byteLength)return null;S.push({data:U.subarray(o,o+z),d,k:!(fl&0x10000),c});o+=z}
          next=o}
      }
      const ts=U[mdhd.a+mdhd.h]?full(mdhd,20):full(mdhd,12);if(!S.length){if(video)return null;continue}if(!ts)return null;const last=S.at(-1);if(!last.d&&S.length>1)last.d=S.at(-2).d;if(!S.some(s=>s.d))return null;
      const mk=kids(minf.a+8,minf.e).filter(k=>k.t!=='stbl').map(copy);
      T.push({S,ts,video,stsd:copy(stsd),trak:(stbl,md,total)=>M4.box('trak',setDur(tkhd,20,28,md),M4.box('mdia',setDur(mdhd,16,24,total),copy(hdlr),M4.box('minf',...mk,stbl)))});
    }
    return M4.write(ftyp?copy(ftyp):M4.ftyp(),T,d=>setDur(mvhd,16,24,d),mts);
  }catch(e){return null}
}
if(typeof module!=='undefined')module.exports={fixMp4,M4};
