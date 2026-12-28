'use strict';
/* ---------- 対戦中の画面 ----------
   上：自分の上空図と映像、真ん中：2人のスコア、下：相手の上空図（フレンド対戦で映像があれば、となりに出す） */
let btOn=false,btVu=null,btVid=null,btVt=0,btKey='',btMsg='',btMt=0,btSent=0;
const btIs=()=>{if(f2On())return!!f2A();const V=vsView();return!!(V&&V.op&&S.vs.gid&&!S.vs.res)};
function btRow(p,g,t,w,left){
  const r=el('button','btr '+w),b=el('div','btb'),f=el('div','btf');banOn(b,p.bn);b.append(iconEl(p.ic),el('b','',p.n));r.append(b);
  g&&g.f.forEach((F,i)=>{const c=el('i',F.some(b=>b.q||b.u)?'q':F[0]&&!F[0].l&&!F[0].u?'x':'',F.map((_,n)=>mark(F,n)).join(''));if(F.length===0)c.textContent='';const k=cursor(g);if(k&&k.i===i)c.classList.add('nw');f.append(c)});
  if(!g)f.append(el('span','','まだ始めていません'));r.append(f,el('strong','',g?t:'－'));return r}
function btPaint(){
  const B=$('btl'),on=btIs()&&ST.v==='cam'&&clip.hidden;$('cam').classList.toggle('bt',on);if(on!==btOn){btOn=on;btKey='';if(on)btListen()}B.hidden=!on;if(!on)return;const F2=f2On(),V=F2?f2View():vsView(),m=!F2&&S.vs.k==='m',og=V.og&&V.og.r?V.og:null,G=F2?null:vsGap(),l=og&&og.l;
  const a=btRow(V.me,V.g,V.mt,'a'),b=btRow(V.op,og,V.ot,'b');a.setAttribute('aria-label',`あなた ${V.mt}点。くわしく見る`);b.setAttribute('aria-label',`${V.op.n}さん ${V.ot}点。ひとこと送る`);a.onclick=()=>{if(state!=='rec')go('vs')};b.onclick=()=>F2?state!=='rec'&&go('vs'):btChat();$('btRows').replaceChildren(a,b);
  const st=G&&G.off?`切断中 ${mmss(Math.min(CUTM,G.all))} / 5:00`:!og?'始めるのを待っています':V.od&&!F2?'投げ終わりました':'';$('btSt').textContent=st;$('btSt').hidden=!st;$('btSt').className=G&&G.off?'off':'';btClock();
  const k=[$('opLane').clientWidth,$('opLane').clientHeight,l?l.n+'/'+l.p.length:'',btVid?btVid.i:'',S.theme,V.op.uid].join('|');if(k===btKey)return;btKey=k;const cv=$('opLane'),X=$('opX');
  requestAnimationFrame(()=>{if(!btOn)return;l?drawLane(99,cv,l.p,false,l.hd,null,null,null):drawLane(99,cv,[],false,'right',null,null,null)});
  if(btVid&&!m){btPlay();return}clearInterval(btVt);const j=l&&!l.g&&l.e!=null?judge({entryB:l.e,impact:true,ruler:true,hand:l.hd,gt:0,p:l.p,arrowOk:true,arrowB:l.a}):null,D=(t,v,u)=>{const d=el('div');d.append(el('span','',t));const b=el('b','',v);b.append(el('small','',u));d.append(b);return d};
  X.className='opn';X.replaceChildren(...(l?[D('球速',l.v==null?'－':l.v.toFixed(1),' km/h'),D('スパット',l.a==null?'－':boardNo(l.a,l.hd),' 枚目'),D('ピン手前',l.g||l.e==null?'－':boardNo(l.e,l.hd),' 枚目'),el('p',`opj j-${l.g?'out':j?j.k:'out'}`,l.g?'ガター':j?j.t:'判定なし')]:[el('p','note',`${V.op.n}さんが投げると、ここに出ます`)]))}
/* 残り時間 */
function btClock(){const t=$('btT'),l=S.vs&&vsR?vsLeft():null,V=l!=null&&vsView();t.hidden=l==null||!V||V.md;if(t.hidden)return;t.textContent=`残り ${mmss(l)}`;t.classList.toggle('hot',l<3e5);const G=vsGap(),s=$('btSt');if(btOn&&G&&(G.off!==(s.className==='off')||G.off))s.className='',btPaintSt(G)}
function btPaintSt(G){const s=$('btSt');if(G.off){s.textContent=`切断中 ${mmss(Math.min(CUTM,G.all))} / 5:00`;s.className='off';s.hidden=false}else btPaint()}
const btStop=()=>{if(btVu){btVu();btVu=null}clearInterval(btVt);btVid=null;btOn=false;btKey='';$('btl').hidden=true;$('cam').classList.remove('bt')};

/* ---------- ひとこと（決まった文だけ） ---------- */
const CHAT=['よろしくお願いします！','ありがとうございました！','またやりましょう！','ナイスストライク！','ナイスカバー！','ドンマイ！','少し待ってください','お待たせしました'];
function btChat(){
  if($('sheet')||!S.vs||!vsR)return;const o=el('div'),d=el('div');o.id='sheet';d.setAttribute('role','dialog');d.setAttribute('aria-label','ひとこと');d.append(el('h2','','ひとこと送る'));const g=el('div','chg');
  CHAT.forEach((t,i)=>{const b=el('button','sub',t);b.onclick=()=>{if(Date.now()-btSent<5000){toast('少し待ってから送ってください');return}btSent=Date.now();S.vs.cn=(S.vs.cn||0)+1;vsPut({[vsF1()+'c']:`${S.vs.cn}|${i}`}).catch(()=>{});history.back();toast(`送りました：${t}`)};g.append(b)});
  d.append(g,el('p','lab','相手の文'),segOf([['on','出す'],['off','出さない']],S.cm==='off'?'off':'on',v=>{S.cm=v;save();history.back()},'相手の文'));const x=el('button','sub','閉じる');x.onclick=()=>history.back();d.append(x);o.append(d);o.onclick=e=>{if(e.target===o)history.back()};document.body.append(o);ovl(()=>o.remove())}
/* 相手のひとこと・映像 */
function btNews(o){
  if(!S.vs||S.vs.res)return;const k=vsF2()+'c',m=/^(\d+)\|(\d)$/.exec(vsR[k]||'');if(m&&o&&vsR[k]!==o[k]&&S.cm!=='off'&&CHAT[m[2]]){const V=vsView();if(V&&V.op){const p=$('bub');if(p)p.remove();const b=el('div','',CHAT[m[2]]);b.id='bub';b.prepend(el('small','',V.op.n));b.setAttribute('role','status');document.body.append(b);se('tap');setTimeout(()=>b.remove(),3400)}}}

/* ---------- フレンド対戦の映像 ----------
   レーンのまわりだけを小さなコマ送りにして、数字を送った後に送る。遅い回線では、自動でやめる */
let btSlow=0;
async function btClip(id){
  if(!S.vs||S.vs.res||S.vs.k!=='f'||!S.vs.vd||btSlow>=2||!vsF)return;let o=null;for(let k=0;k<30;k++){o=OV.get(id);if(o&&o.src)break;await pause(300)}if(!o||!o.src||!S.vs||!o.g)return;const c=S.vs.c,v=ovVideo(o.src);
  try{await v.ok;const[a,b]=ovSpan(o,v),t0=Math.max(a,o.start-o.base-.2),t1=Math.min(b,o.hit-o.base+1.1),W=v.videoWidth,H=v.videoHeight,w=240,h=300,cv=document.createElement('canvas');cv.width=w;cv.height=h;const x=cv.getContext('2d'),g=o.g,cw=Math.min(W,g.wb*W*4.2),ch=Math.min(H,cw*h/w),X=Math.min(W-cw,Math.max(0,g.xb*W-cw/2)),Y=Math.min(H-ch,Math.max(0,g.yb*H-ch*.32)),F=[],N=14;
    for(let i=0;i<N;i++){v.currentTime=t0+(t1-t0)*i/(N-1);await new Promise(r=>{const k=setTimeout(r,1200);v.onseeked=()=>{clearTimeout(k);r()}});x.save();x.translate(-X*w/cw,-Y*h/ch);x.scale(w/cw,h/ch);x.drawImage(v,0,0,W,H);ovPath(x,o,v.currentTime,W,H);x.restore();F.push(cv.toDataURL('image/jpeg',.5).slice(23))}
    const d=JSON.stringify({f:F,s:+((t1-t0)/N).toFixed(2)});if(d.length>690000||!S.vs||S.vs.c!==c)return;const t=Date.now();await vsF.fs.setDoc(vsF.fs.doc(vsF.db,'rooms',c,'v',vsF1()),{d,i:id.slice(0,38),at:vsF.fs.serverTimestamp()});if(Date.now()-t>9000){btSlow++;if(btSlow>=2)toast('回線が遅いので、映像を送るのをやめました。スコアは送ります',4500)}}catch(e){btSlow++}finally{v.end()}}
async function btListen(){if(f2On()||btVu||!S.vs||S.vs.k!=='f')return;const c=S.vs.c,{fs,db}=await vsDb();if(btVu||!S.vs||S.vs.c!==c)return;btVu=fs.onSnapshot(fs.doc(db,'rooms',c,'v',vsF2()),d=>{if(!d.exists())return;let q=null;try{q=JSON.parse(d.data().d)}catch(e){}if(!q||!Array.isArray(q.f)||q.f.length>30||!q.f.every(x=>typeof x==='string'&&x.length<90000&&/^[A-Za-z0-9+/=]+$/.test(x)))return;btVid={i:String(d.data().i),f:q.f,s:num(q.s,.05,2)?q.s:.3};btKey='';btPaint()},()=>{})}
function btPlay(){clearInterval(btVt);const X=$('opX'),im=el('img');im.alt='相手の投球';X.className='opv';X.replaceChildren(im);const F=btVid.f;let i=0;const f=()=>{im.src='data:image/jpeg;base64,'+F[Math.min(F.length-1,i)];i=(i+1)%(F.length+5)};f();btVt=setInterval(f,btVid.s*1000)}

/* ---------- 対戦相手が見つかった時の画面 ---------- */
function viCard(p,k){
  const c=el('div','vic '+k),q=el('div','vin'),t=el('div','vit'),h=el('div','vih');banOn(q,p.bn);h.append(el('b','',p.n),el('span','',p.tt[1]));t.append(iconEl(p.ic),h);const a=el('div','via');a.append(el('small','','平均'),el('strong','',p.av==null?'－':Math.round(p.av)));
  const s=el('div','vis');if(p.rk)s.append(rkEl(p.rk));if(p.lv)s.append(el('span','',p.lv));if(p.sy)s.append(el('span','',p.sy));if(p.ct)s.append(el('span','',homeTxt(p.ct,p.pf)));const z=el('div','bz3');for(const b of p.bz)z.append(medal(b,true));q.append(t,a,s);if(p.bz.length)q.append(z);c.append(q);return c}
function viShow(me,op,txt,done){
  if($('vsi'))return;const o=el('div'),b=el('button','big',txt||'始める'),v=el('div','viv');o.id='vsi';o.setAttribute('role','dialog');o.setAttribute('aria-label',`${me.n} 対 ${op.n}`);o.append(viCard(me,'a'),v,viCard(op,'b'));v.append(b);document.body.append(o);se('strike');let ok=false;b.style.visibility='hidden';setTimeout(()=>b.style.visibility='',1300);ovl(()=>{o.remove();if(ok)done()});b.onclick=()=>{ok=true;history.back()};return o}
function vsIntro(){const V=vsView();if(!V||!V.op||!V.me||S.vs.vi||S.vs.gid||S.vs.res||state==='rec'||ST.v!=='vs'||OVL.length||$('vsi'))return;S.vs.vi=1;save(1);viShow(V.me,V.op,'始める',()=>setTimeout(vsStart,60))}

/* ---------- いまから投げる ----------
   レーンに2人以上いる時は、押してから1フレームだけ数える。休みの間の球は、分析も記録もしない */
let TN=null;                                                          // {g,i}＝いまの番のフレーム、null＝休み
const pplN=()=>S.ppl&&Date.now()-S.ppl.t<4*36e5?S.ppl.n:0,tnUse=()=>!f2On()&&pplN()>1&&S.mode==='auto',tnRest=()=>tnUse()&&!TN;
function pplAsk(done,rank){
  if($('sheet'))return;const o=el('div'),d=el('div'),set=n=>{S.ppl={n,t:Date.now()};if(n>1&&S.mode!=='auto'){S.mode='auto';toast('続けて測る「自動」にしました',2600)}save(1);TN=null;ok=true;history.back()};let ok=false;o.id='sheet';d.setAttribute('role','dialog');d.setAttribute('aria-label','このレーンは何人ですか');
  const a=el('button','big','ひとり'),b=el('button','big',rank?'2人':'2人以上');a.onclick=()=>set(1);b.onclick=()=>set(2);d.append(el('h2','','このレーンは何人ですか？'),a,el('p','note','投げた球を、全部自動で測ります。'),b,el('p','note','投げる前に「いまから投げる」を押します。1フレーム終わると、自動で休みになり、ほかの人の球は数えません。'));if(rank)d.append(el('p','plt','ランク戦は25分です。レーンは2人までにしてください。'));
  o.append(d);o.onclick=e=>{if(e.target===o)history.back()};document.body.append(o);ovl(()=>{o.remove();if(ok)done()})}
function tnPaint(){
  if(f2On()){$('turn').hidden=true;return}
  const b=$('turn'),on=tnUse()&&ST.v==='cam'&&(state==='rec'||state==='ready')&&clip.hidden;b.hidden=!on;if(!on)return;b.className=TN?'on':'';const g=DB.games[0],c=g&&!over(g)?cursor(g):null;b.replaceChildren(el('b','',TN?'あなたの番です':'いまから投げる'),el('span','',TN?`${c&&S.count!=='off'?`${c.i+1}フレーム　`:''}押すと休みに戻ります`:'自分の番になったら押してください'))}
document.getElementById('turn').onclick=()=>{if(TN)TN=null;else{const g=DB.games[0],c=S.count!=='off'&&g&&!over(g)?cursor(g):null;TN={g:g&&g.id,i:c?c.i:-1,n:0};se('start');if(state==='ready')startRec()}tnPaint()};
/* 1投の結果が決まった後に呼ぶ。フレームが終わったら休み */
function tnAfter(id){if(!tnUse()||!TN)return;TN.n++;const h=S.count!=='off'&&findBall(id);if(h?!need(h.g.f[h.i],h.i):TN.n>=2||(byId(id)||{}).pd===10){TN=null;setTimeout(()=>{se('stop');tnPaint()},900)}tnPaint()}
