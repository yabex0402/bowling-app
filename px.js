'use strict';
/* ---------- 精度テスト（管理者だけ） ----------
   測った投球は v＝3 を付けて、その場だけに置く。成績・バッジ・レベル・対戦・ネット保存には入れない。
   1投ごとに、動画・アプリの答え・正しい答えを、このスマホの中（IndexedDB）に残し、まとめて1つのzipにして書き出す */
let PX=null;                                                          // {mode:元の測り方, n:投数, live, pins, two:次は2投目か}
const pxOn=()=>!!PX;
const pxDb=(()=>{let d=null;const open=()=>d=d||new Promise((ok,no)=>{const r=indexedDB.open('strikon-px',1);r.onupgradeneeded=()=>{r.result.createObjectStore('m',{keyPath:'id'});r.result.createObjectStore('v')};r.onsuccess=()=>ok(r.result);r.onerror=()=>{d=null;no(r.error)}});
  const run=async(m,f)=>{const b=await open();return new Promise((ok,no)=>{const t=b.transaction(['m','v'],m),q=f(t.objectStore('m'),t.objectStore('v'));t.oncomplete=()=>ok(q&&q.result);t.onerror=t.onabort=()=>no(t.error)})};
  return{all:()=>run('readonly',m=>m.getAll()),vid:id=>run('readonly',(m,v)=>v.get(id)),put:(x,b)=>run('readwrite',(m,v)=>{if(b)v.put(b,x.id);return m.put(x)}),del:id=>run('readwrite',(m,v)=>{v.delete(id);return m.delete(id)}),wipe:()=>run('readwrite',(m,v)=>{v.clear();return m.clear()})}})();
function pxStart(){
  if(f2On()||S.vs&&S.vs.gid&&!S.vs.res){toast('対戦が終わってから使ってください',3000);return}
  PX={n:0,live:null,pins:null,two:false};S.pxm=S.mode||'manual';S.mode='manual';save(1);if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
  recTok++;blob=null;shotNow=null;if(state==='done')state='ready';go('cam');if(state==='off')camOn()}
function pxEnd(){
  if(!PX)return;PX=null;S.mode=S.pxm||'manual';delete S.pxm;save(1);recTok++;dropSeg();endWatch();shotNow=null;blob=null;if(['done','ready','rec'].includes(state))state='ready';
  DB.shots=DB.shots.filter(s=>s.v!==3);saveDB();refresh();pxPaint()}
function pxPaint(){
  const B=$('pxBar'),on=pxOn()&&ST.v==='cam'&&clip.hidden;B.hidden=!on;if(!on){if(B.dataset.on){delete B.dataset.on;$('main').disabled=false}return}B.dataset.on=1;
  const w=state==='done',e=el('button','','終わる');$('main').disabled=w;if(w){$('main').textContent='動画を仕上げ中…';$('second').hidden=true}if(state==='ready'||w)$('third').hidden=true;
  e.hidden=state==='rec'||w;e.onclick=()=>go('set',{k:'px'});B.replaceChildren(el('b','','テスト中'),el('span','',PX.n?`${PX.n}投`:'記録には入りません'),e)}
/* 投げた直後の答え（計算し直す前）を取っておく */
const pxShot=s=>s&&{speed:s.speed,arrowB:s.arrowB,arrowOk:s.arrowOk,entryB:s.entryB,impact:s.impact,ruler:s.ruler,rpm:s.rpm,gt:s.gt,gf:s.gf,ld:s.ld,pd:s.pd,pq:s.pq,p:s.p};
function pxLive(s,ov){if(!PX)return;PX.pins=null;PX.live={shot:structuredClone(pxShot(s)),base:ov.base,start:ov.start,hit:ov.hit}}
/* 動画ができた時。id が無いのは、カメラが投球を見つけられなかった時 */
async function pxGot(id,v,g0){
  if(!PX)return;const k=PX,t=Date.now(),b=DB.balls.find(x=>x.id===S.ball),o=oilOf(S.oil),tr=stream&&stream.getVideoTracks()[0],s=id&&byId(id);let cam={};try{const c=tr.getSettings();cam={w:c.width,h:c.height,fps:c.frameRate,zoom:c.zoom}}catch(e){}
  const q={};if(b)for(const[f]of BF)if(b[f])q[f]=b[f];
  const x={id:`p${t}`,t,app:VERSION,src:S.pxs==='screen'?'screen':'lane',ua:navigator.userAgent,cam,vw:video.videoWidth,vh:video.videoHeight,guide:structuredClone(g0||S.guide),hand:S.hand,ball:q,oil:o?{name:o.name,len:o.len}:null,sec:v?v.sec:0,ext:v?v.ext:'',size:v?v.b.size:0,found:!!s,live:id?k.live:null,pins:k.pins,fin:s?structuredClone(pxShot(s)):null,ans:null};
  try{await pxDb.put(x,v&&v.b)}catch(e){toast('保存できませんでした。スマホの空きを確かめてください',4500);if(pxOn())next();return}
  if(PX!==k)return;k.n++;pxPaint();pxAsk(x,id,v&&v.b,async(r)=>{
    if(id){await Promise.race([redoQ,pause(6000)]);const z=byId(id);if(z&&r)r.fin=structuredClone(pxShot(z));if(r)try{await pxDb.put(r)}catch(e){}DB.shots=DB.shots.filter(y=>y.id!==id);refresh()}
    if(PX===k){k.two=!!(r&&r.ans&&r.ans.ball===1&&r.ans.left&&r.ans.left.length);k.pm=k.two?r.ans.left.reduce((m,n)=>m|bit(n),0):0;next()}})}
/* 正しい答えを入れる紙 */
const pxTxt=a=>!a?'答えなし':a.none?'投げていない':[a.gut?'ガター':a.left?a.left.length?`${a.left.join('・')}番が残った`:a.ball===2?'スペア':'ストライク':'',a.sp?`${a.sp}km/h`:'',a.a?`スパット${a.a}枚`:'',a.b?`ピン${a.b}枚`:''].filter(Boolean).join('　')||'答えなし';
/* アプリが数えた残りピン。1投目の答えが分かっていれば、それを元に数える */
function pxGuess(x,two,pm){
  if(!x.found)return null;if(x.fin&&x.fin.gt)return{gut:true,left:null};const e=x.pins;if(!e||!e.cols)return null;
  const z=left(e.cols,two?pm||(e.before?left(e.before,ALL,e.bb).m:ALL):ALL,e.bk,x.fin&&x.fin.impact?x.fin.entryB:null),L=[];for(let k=1;k<=10;k++)if(z.m&bit(k))L.push(k);return{gut:false,left:L,q:z.q||!e.sure}}
function pxAsk(x,id,b,done){
  const o=el('div'),d=el('div'),pm=PX&&PX.two?PX.pm:0,b2=!!(x.pins&&x.pins.before&&!x.pins.before.every(Boolean)),A=x.ans||{ball:PX&&PX.two||b2?2:1},bye=[];let two=A.ball===2,gs=x.ans?null:pxGuess(x,two,pm),left=A.left?new Set(A.left):gs&&gs.left?new Set(gs.left):null,gut=!!A.gut||!!(gs&&gs.gut),r=x,mine=!!x.ans;o.id='sheet';d.className='pxs';d.setAttribute('role','dialog');d.setAttribute('aria-label','正しい答え');o.append(d);document.body.append(o);ovl(()=>{bye.forEach(f=>f());o.remove();done(r)});
  d.append(el('h3','',x.found?'正しい答え':'カメラが見つけられませんでした'),el('p','note',gs?'アプリの答えです。違う時だけ、下で直してください。':x.found?'本数が分かりませんでした。残ったピンを押してください。':'この動画も役に立ちます。分かる所だけ入れてください。'));
  if(id&&OV.get(id))d.append(pinPic(id));else if(b){const v=el('video'),u=URL.createObjectURL(b);v.src=u;v.controls=v.muted=v.playsInline=true;bye.push(()=>{v.removeAttribute('src');v.load();URL.revokeObjectURL(u)});d.append(v)}
  const sg=el('div'),st=el('p','pxt'),T=el('div','pt'),F=el('div','pxf'),I={};
  const paint=()=>{sg.replaceChildren(segOf([['1','1投目'],['2','2投目']],two?'2':'1',v=>{two=v==='2';if(gs&&!mine){gs=pxGuess(x,two,pm);if(gs){left=gs.left?new Set(gs.left):null;gut=gs.gut}}paint()},'何投目か'));st.textContent=gut?'ガター':!left?'残ったピンを押す（まだ入れていません）':left.size?`${[...left].sort((a,b)=>a-b).join('・')}番が残った`+(two?'':`（${10-left.size}本）`):two?'スペア':'ストライク';if(gs&&!mine&&gs.q&&!gut)st.textContent+='　？';ok.textContent=gs&&!mine?'合っている':'残す';for(const q of T.querySelectorAll('[data-k]'))q.setAttribute('aria-pressed',!!(left&&left.has(+q.dataset.k)));sl.textContent=two?'スペア':'ストライク';sl.setAttribute('aria-pressed',!!(left&&!left.size));sr.setAttribute('aria-pressed',gut)};
  for(const L of[[7,8,9,10],[4,5,6],[2,3],[1]]){const w=el('div');for(const k of L){const q=el('button','',k);q.dataset.k=k;q.setAttribute('aria-label',`${k}番ピン`);q.onclick=()=>{mine=true;gut=false;left=left||new Set();left.has(k)?left.delete(k):left.add(k);if(!left.size)left=null;paint()};w.append(q)}T.append(w)}
  const sl=el('button','sub sl',''),sr=el('button','sub sr','ガター');sl.onclick=()=>{mine=true;gut=false;left=left&&!left.size?null:new Set();paint()};sr.onclick=()=>{mine=true;gut=!gut;left=null;paint()};T.append(sl,sr);
  for(const[k,t]of[['sp','球速 km/h'],['a','スパット 枚'],['b','ピン手前 枚']]){const l=el('label','',t),i=el('input');i.inputMode='decimal';i.autocomplete='off';i.value=A[k]??'';l.append(i);F.append(l);I[k]=i}
  const ml=el('label','','メモ（なくてもOK）'),mi=el('input');mi.maxLength=100;mi.autocomplete='off';mi.value=A.memo||'';ml.append(mi);
  const ok=el('button','big','残す'),no=el('button','sub','投げていないのに反応した'),x2=el('button','sub','この投球は残さない'),end=async z=>{ok.disabled=true;r=z;try{z?await pxDb.put(z):await pxDb.del(x.id)}catch(e){toast('保存できませんでした',3000)}history.back()};
  ok.onclick=()=>{const a={ball:two?2:1};if(gs&&!mine)a.same=true;if(gut)a.gut=true;else if(left)a.left=[...left].sort((p,q)=>p-q);for(const[k,lo,hi,t]of[['sp',5,70,'球速'],['a',1,39,'スパットの枚数'],['b',1,39,'ピン手前の枚数']]){const s=I[k].value.normalize('NFKC').trim();if(!s)continue;const n=parseFloat(s);if(!(n>=lo&&n<=hi)){toast(`${t}は${lo}〜${hi}で入れてください`,3000);I[k].focus();return}a[k]=n}if(mi.value.trim())a.memo=mi.value.trim();end({...x,ans:a})};
  no.hidden=!x.found;no.onclick=()=>end({...x,ans:{none:true}});x2.onclick=()=>end(null);
  const de=el('details','card'),su=el('summary','','球速や枚数も入れる（なくてもOK）');de.append(su,F,ml);de.open=!!(A.sp||A.a||A.b||A.memo);
  d.append(sg,st,T,ok,de,no,x2);paint()}
/* 圧縮なしのzip */
const pxCrc=(()=>{const T=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=c&1?3988292384^c>>>1:c>>>1;T[i]=c}return u=>{let c=-1;for(let i=0;i<u.length;i++)c=T[(c^u[i])&255]^c>>>8;return(c^-1)>>>0}})();
async function pxZip(L){ // L=[[名前,Blob]]
  const P=[],C=[];let at=0;const E=new TextEncoder();for(const[n,b]of L){const N=E.encode(n),crc=pxCrc(new Uint8Array(await b.arrayBuffer())),h=new DataView(new ArrayBuffer(30)),c=new DataView(new ArrayBuffer(46));
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(12,33,true);h.setUint32(14,crc,true);h.setUint32(18,b.size,true);h.setUint32(22,b.size,true);h.setUint16(26,N.length,true);P.push(h.buffer,N,b);
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(14,33,true);c.setUint32(16,crc,true);c.setUint32(20,b.size,true);c.setUint32(24,b.size,true);c.setUint16(28,N.length,true);c.setUint32(42,at,true);C.push(c.buffer,N);at+=30+N.length+b.size}
  const n=C.reduce((s,x)=>s+x.byteLength,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,L.length,true);e.setUint16(10,L.length,true);e.setUint32(12,n,true);e.setUint32(16,at,true);return new Blob([...P,...C,e.buffer],{type:'application/zip'})}
async function pxOut(L,no){
  const F=[],M=[];for(const[i,x]of L.entries()){const b=x.size?await pxDb.vid(x.id):null,f=b?`${String(i+1).padStart(2,'0')}.${x.ext}`:'';if(b)F.push([f,b]);M.push({...x,file:f})}
  F.unshift(['data.json',new Blob([JSON.stringify({app:'strikon-px',v:1,shots:M})],{type:'application/json'})]);const d=new Date();return saveFile(await pxZip(F),`strikon_test_${d.getFullYear()}${D2(d.getMonth()+1)}${D2(d.getDate())}_${D2(d.getHours())}${D2(d.getMinutes())}${no?`_${no}`:''}.zip`)}
/* 10投か400MBごとに分ける */
const pxSets=L=>{const R=[];let z=0;for(const x of L){if(!R.length||R.at(-1).length>=10||z+x.size>4e8){R.push([]);z=0}R.at(-1).push(x);z+=x.size}return R};
function pxSum(L){ // アプリの答えと、正しい答えのくらべ
  const O=[],av=(k,f,u)=>{const D=L.filter(x=>x.ans&&x.ans[k]&&x.fin&&!x.fin.gt).map(x=>Math.abs(f(x)-x.ans[k]));if(D.length)O.push([`${u[0]}のずれ`,`平均 ${(D.reduce((a,b)=>a+b)/D.length).toFixed(1)}${u[1]}（${D.length}投）`])},P=L.filter(x=>x.found&&x.ans&&x.ans.left&&x.ans.ball===1&&x.fin&&x.fin.pd!=null),m=L.filter(x=>!x.found).length;
  if(P.length)O.push(['1投目の本数',`${P.filter(x=>x.fin.pd===10-x.ans.left.length).length}/${P.length}投 正解`]);av('sp',x=>x.fin.speed,['球速','km/h']);av('a',x=>boardNo(x.fin.arrowB,x.hand),['スパット','枚']);av('b',x=>boardNo(x.fin.entryB,x.hand),['ピン手前','枚']);if(m)O.push(['見つけられなかった',`${m}投`]);return O}
function paintPx(A){
  if(!Cloud.boss){A.push(el('p','note','この画面は使えません。'));return}
  A.push(el('p','note','ここで測った投球は、成績・バッジ・レベル・ランクに入りません。動画と答えは、このスマホの中だけに残ります。'),el('p','lab','何を撮りますか'),segOf([['lane','本物のレーン'],['screen','画面の動画']],S.pxs==='screen'?'screen':'lane',v=>{S.pxs=v;save(1);paintSet()},'何を撮りますか'));
  if(S.pxs==='screen')A.push(el('p','note','画面の動画では、球速とRPMはあてになりません。本数と線の確認に使います。'));
  const go1=el('button','big','測り始める');go1.onclick=pxStart;A.push(go1);const B=el('div','tsb');A.push(B);
  (async()=>{let L;try{L=await pxDb.all()}catch(e){B.append(el('p','err','保存した物を開けませんでした。'));return}L.sort((a,b)=>a.t-b.t);if(!L.length){B.append(el('p','note','まだありません。'));return}
    const mb=n=>`${Math.max(1,Math.round(n/1e6))}MB`,O=[el('h2','',`たまった投球　${L.length}投`)],Q=pxSum(L);if(Q.length){const c=el('div','card'),T=el('table','rows');for(const[a,b]of Q){const t=el('tr');t.append(el('th','',a),el('td','',b));T.append(t)}c.append(T);O.push(c)}
    const R=pxSets(L);R.forEach((g,i)=>{const s=g.reduce((a,x)=>a+x.size,0),b=el('button','big',R.length>1?`${i+1}つ目を書き出す（${g.length}投・${mb(s)}）`:`まとめて書き出す（${mb(s)}）`);b.onclick=async()=>{b.disabled=true;const t=b.textContent;b.textContent='まとめています…';try{if(await pxOut(g,R.length>1?i+1:0))toast('書き出しました。Claudeのチャットに添付してください',4500)}catch(e){toast('書き出せませんでした',4000)}b.textContent=t;b.disabled=false};O.push(b)});
    O.push(el('p','note','できたzipを、そのままClaudeのチャットに添付してください。人が映るので、ほかの人には送らないでください。'));
    for(const x of L.slice().reverse()){const d=el('div','item'),b=el('button'),z=el('button','del','消す');b.append(el('b','',x.found?x.fin&&x.fin.gt?'ガター':`${x.fin&&x.fin.pd!=null?x.fin.pd+'本　':''}${x.fin?x.fin.speed.toFixed(1)+'km/h':''}`:'見つけられず'),el('span','',`${when(x.t)}　答え：${pxTxt(x.ans)}`));b.onclick=async()=>{const v=x.size?await pxDb.vid(x.id).catch(()=>null):null;pxAsk(x,'',v,()=>paintSet())};z.setAttribute('aria-label',`${when(x.t)}のテストを消す`);z.onclick=async()=>{if(!confirm('この投球を消しますか？'))return;await pxDb.del(x.id);paintSet()};d.append(b,z);O.push(d)}
    const w=el('button','sub del2','全部消す');w.onclick=async()=>{if(!confirm(`${L.length}投を全部消しますか？書き出していない分は、元に戻せません。`))return;await pxDb.wipe();paintSet()};O.push(w);B.replaceChildren(...O)})()}
