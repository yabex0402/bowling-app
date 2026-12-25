'use strict';
/* 録画したMP4を、どのアプリでも正しい長さで再生できる普通の形に組み直す。
   （ブラウザの録画は、細切れの形で、長さの情報も正しくないことがある）うまくいかなければ null を返す */
function fixMp4(buf){
  const D=new DataView(buf),U=new Uint8Array(buf),type=o=>String.fromCharCode(U[o+4],U[o+5],U[o+6],U[o+7]);
  const kids=(a,b)=>{const r=[];while(a+8<=b){let n=D.getUint32(a),h=8;if(n===1){n=Number(D.getBigUint64(a+8));h=16}else if(n===0)n=b-a;if(n<h||a+n>b)break;r.push({t:type(a),a,h,e:a+n});a+=n}return r};
  const find=(p,...path)=>{for(const t of path){p=p&&kids(p.a+p.h,p.e).find(k=>k.t===t)}return p};
  try{
    const top=kids(0,buf.byteLength),moov=top.find(k=>k.t==='moov'),ftyp=top.find(k=>k.t==='ftyp'),moofs=top.filter(k=>k.t==='moof');if(!moov||!moofs.length)return null;
    const traks=kids(moov.a+8,moov.e).filter(k=>k.t==='trak');if(traks.length!==1)return null;
    const trak=traks[0],mvhd=find(moov,'mvhd'),tkhd=find(trak,'tkhd'),mdia=find(trak,'mdia'),mdhd=find(mdia,'mdhd'),hdlr=find(mdia,'hdlr'),minf=find(mdia,'minf'),stbl=find(minf,'stbl'),stsd=find(stbl,'stsd'),trex=find(moov,'mvex','trex');
    const full=(k,o)=>D.getUint32(k.a+k.h+o),defDur=trex?full(trex,12):0,defSize=trex?full(trex,16):0,defFlags=trex?full(trex,20):0;
    const S=[];   // {o:位置, n:大きさ, d:長さ, k:キーフレーム, c:表示のずれ}
    for(const m of moofs)for(const tf of kids(m.a+8,m.e).filter(k=>k.t==='traf')){
      const h=find(tf,'tfhd'),hf=full(h,0)&0xffffff;let q=h.a+h.h+8,base=m.a,dd=defDur,ds=defSize,df=defFlags;
      if(hf&1){base=Number(D.getBigUint64(q));q+=8}if(hf&2)q+=4;if(hf&8){dd=D.getUint32(q);q+=4}if(hf&16){ds=D.getUint32(q);q+=4}if(hf&32){df=D.getUint32(q);q+=4}
      let next=null;
      for(const r of kids(tf.a+tf.h,tf.e).filter(k=>k.t==='trun')){const v=U[r.a+r.h],f=full(r,0)&0xffffff,n=full(r,4);let p=r.a+r.h+8,o=next,ff=null;
        if(f&1){o=base+D.getInt32(p);p+=4}if(o==null)return null;if(f&4){ff=D.getUint32(p);p+=4}
        for(let i=0;i<n;i++){let d=dd,z=ds,fl=i===0&&ff!=null?ff:df,c=0;if(f&0x100){d=D.getUint32(p);p+=4}if(f&0x200){z=D.getUint32(p);p+=4}if(f&0x400){fl=D.getUint32(p);p+=4}if(f&0x800){c=v?D.getInt32(p):D.getUint32(p);p+=4}
          if(o+z>buf.byteLength)return null;S.push({o,n:z,d,k:!(fl&0x10000),c});o+=z}
        next=o}
    }
    if(!S.length)return null;
    const mts=U[mvhd.a+mvhd.h]?full(mvhd,20):full(mvhd,12),ts=U[mdhd.a+mdhd.h]?full(mdhd,20):full(mdhd,12);if(!ts||!mts)return null;
    const last=S.at(-1);if(!last.d&&S.length>1)last.d=S.at(-2).d;const total=S.reduce((a,s)=>a+s.d,0);if(!total)return null;
    // 新しい目次を作る
    const u32=a=>{const b=new Uint8Array(a.length*4),v=new DataView(b.buffer);a.forEach((x,i)=>v.setUint32(i*4,x>>>0));return b};
    const box=(t,...p)=>{let n=8;for(const x of p)n+=x.length;const b=new Uint8Array(n);new DataView(b.buffer).setUint32(0,n);for(let i=0;i<4;i++)b[4+i]=t.charCodeAt(i);let o=8;for(const x of p){b.set(x,o);o+=x.length}return b};
    const copy=k=>U.slice(k.a,k.e),setDur=(k,v0,v1,val)=>{const b=copy(k),v=new DataView(b.buffer);if(b[k.h])v.setBigUint64(k.h+v1,BigInt(val));else v.setUint32(k.h+v0,val);return b};
    const run=key=>{const r=[];for(const s of S){const l=r.length;if(l&&r[l-1]===s[key])r[l-2]++;else r.push(1,s[key])}return r};
    const tts=run('d'),keys=S.map((s,i)=>s.k?i+1:0).filter(Boolean),md=Math.round(total/ts*mts);
    const build=off=>{const parts=[copy(stsd),box('stts',u32([0,tts.length/2,...tts]))];if(keys.length&&keys.length<S.length)parts.push(box('stss',u32([0,keys.length,...keys])));
      if(S.some(s=>s.c)){const c=run('c');parts.push(box('ctts',u32([0x01000000,c.length/2,...c])))}
      parts.push(box('stsc',u32([0,1,1,S.length,1])),box('stsz',u32([0,0,S.length,...S.map(s=>s.n)])),box('stco',u32([0,1,off])));
      const mk=kids(minf.a+8,minf.e).filter(k=>k.t!=='stbl').map(copy);
      return box('moov',setDur(mvhd,16,24,md),box('trak',setDur(tkhd,20,28,md),box('mdia',setDur(mdhd,16,24,total),copy(hdlr),box('minf',...mk,box('stbl',...parts)))))};
    const head=ftyp?copy(ftyp):box('ftyp',new TextEncoder().encode('isom\0\0\x02\0isomiso2avc1mp41')),off=head.length+build(0).length+8,size=S.reduce((a,s)=>a+s.n,0);if(off+size>4e9)return null;
    const out=new Uint8Array(off+size);out.set(head,0);out.set(build(off),head.length);new DataView(out.buffer).setUint32(off-8,size+8);out.set([109,100,97,116],off-4);let o=off;for(const s of S){out.set(U.subarray(s.o,s.o+s.n),o);o+=s.n}
    return out.buffer;
  }catch(e){return null}
}
if(typeof module!=='undefined')module.exports={fixMp4};
