'use strict';
/* ---------- リアルタイム対戦（1対1） ----------
   部屋（rooms/合言葉）に、自分のスコアだけを書きこむ。相手の分は読むだけ。
   S.vs＝いまの対戦 {c:合言葉, s:'h'作った側/'g'入った側, k:'f'フレンド/'m'だれか, gid:自分のゲーム, free:記録を残さない}
   スコアは、カメラで投げた球だけ。直せるのは「？」とガターの時だけで、直した時の写真は相手にも出る */
let vsR=null,vsUn=null,vsF=null,vsLast='',vsSeen=null,vsErr='',vsHand=false,vsBusy=false,vsEndAt=0;
const vsMine=()=>S.vs&&S.vs.gid?DB.games.find(g=>g.id===S.vs.gid)||null:null,vsOn=g=>!!(g&&g.vs&&S.vs&&S.vs.c===g.vs&&!S.vs.res),vsLock=()=>{if(f2On())return true;const g=vsMine();return!!g&&vsOn(g)&&!over(g)};
const camGames=()=>tally(DB.games.filter(g=>{const B=g.f.flat();return B.length&&B.filter(b=>b.id).length>=B.length*.8})).done.filter(d=>!d.q);
const vsAv=()=>{const D=camGames().slice(-RKN);return D.length>=3?+(D.reduce((a,d)=>a+d.v,0)/D.length).toFixed(1):null};
async function vsDb(){if(!Cloud.user)throw{code:'login'};if(!vsF){const fs=await import(`${FBV}firebase-firestore.js`);vsF={fs,db:fs.getFirestore(Cloud.app())}}return vsF}
const vsMsg=e=>{const c=String(e&&e.code||e||'');if(c==='login')return'ログインが必要です。';if(/permission/.test(c))return'対戦の準備が、まだできていません（Firestoreのルール）。';if(c==='none')return'その合言葉の部屋は、見つかりませんでした。';if(c==='full')return'その部屋には、もう相手がいます。';if(c==='mine')return'自分で作った部屋です。相手に合言葉を伝えてください。';if(/unavailable|network|deadline/.test(c)||!navigator.onLine)return'つながりませんでした。電波のいい所で、もう一度試してください。';return'うまくいきませんでした。もう一度試してください。'};
const vsMe=()=>({uid:Cloud.user.uid,n:myName()||'名前なし',ic:myPick('ic')[0],tt:myPick('tt')[0],bn:myPick('bn')[0],bz:myBadges().map(b=>b[0]),av:vsAv(),rt:vsRt(),lv:lvTxt(),rk:rkPack(),sy:S.sy||'',...(S.fg!=='off'&&ctOk(S.ct)?{ct:S.ct,pf:pfOk(S.ct,S.pf)}:{})});
/* 相手から来た物は、形を確かめてから使う */
function vsP(p){if(!p||typeof p!=='object')return null;const f=(k,L)=>L.find(x=>x[0]===p[k])||L[0];return{uid:String(p.uid||''),n:nameOut([...String(p.n||'').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069]/g,'')].slice(0,12).join(''))||'名前なし',ic:f('ic',ICONS),tt:titleOf(p.tt),bn:f('bn',BANS),sy:(STY.find(x=>x[0]===p.sy)||[])[1]||'',ct:ctOk(p.ct),pf:pfOk(ctOk(p.ct),p.pf),rk:rkUn(p.rk),bz:(Array.isArray(p.bz)?p.bz:[]).slice(0,3).map(i=>BADGES.find(b=>b[0]===i)).filter(Boolean),av:num(p.av,0,300)?p.av:null,rt:num(p.rt,0,340)?p.rt:null,lv:/^(★\d{0,2} ?)?Lv\.\d{1,3}$/.test(p.lv)?p.lv:''}}
function vsG(j){let o=null;try{o=JSON.parse(j||'null')}catch(e){}if(!o||typeof o!=='object')return null;const f=Array.from({length:10},(_,i)=>{const F=Array.isArray(o.f)&&Array.isArray(o.f[i])?o.f[i].slice(0,3):[];return norm(F.filter(b=>Array.isArray(b)&&num(b[0],0,1023)&&b[0]%1===0).map(b=>({l:b[0],q:!!b[1],u:!!b[2],g:!!b[3],h:!!b[4]})),i)});return{f,r:!!o.r,o:o.o===2?2:o.o?1:0,t:num(o.t,1e12,1e14)?o.t:0,x:num(o.x,0,1e8)?o.x:0,e:num(o.e,1e12,1e14)?o.e:0,fx:num(o.fx,0,99)?o.fx:0,l:vsL(o.l)}}
/* 相手の最後の投球（ライン・球速） */
function vsL(l){if(!l||typeof l!=='object'||!Array.isArray(l.p)||l.p.length>40||!l.p.every(q=>Array.isArray(q)&&num(q[0],0,20)&&num(q[1],0,70)&&num(q[2],-3,43)))return null;return{n:num(l.n,0,99)?l.n:0,p:l.p,v:num(l.v,5,70)?l.v:null,rp:num(l.rp,0,700)?l.rp:null,a:num(l.a,-2,42)?l.a:null,e:num(l.e,-2,42)?l.e:null,hd:l.hd==='left'?'left':'right',g:l.g?1:0}}
function vsLast1(g){let id='',n=0;for(const F of g.f)for(const b of F){n++;if(b.id)id=b.id}const s=id&&byId(id);if(!s)return null;const P=s.p,k=Math.max(1,Math.ceil(P.length/16)),R1=v=>+v.toFixed(2);return{n,p:P.filter((_,i)=>i%k===0||i===P.length-1).map(q=>[R1(q[0]),R1(q[1]),R1(q[2])]),v:s.impact?s.speed:null,rp:s.rpm||null,a:s.arrowOk===false?null:s.arrowB,e:s.impact?s.entryB:null,hd:s.hand,g:s.gt?1:0}}
const vsState=(o=0)=>{const g=vsMine();return JSON.stringify({x:Math.round(S.vs&&S.vs.x||0),fx:S.vs&&S.vs.fx||0,...(S.vs&&S.vs.e?{e:S.vs.e}:{}),...(g?{l:vsLast1(g)}:{}),r:g?1:0,f:g?g.f.map(F=>F.map(b=>[b.l,+!!b.q,+!!b.u,+!!b.g,+!!b.h])):[],o})};
/* いまの様子をまとめる */
function vsView(){
  if(!S.vs||!vsR)return null;const h=S.vs.s==='h',R=vsR,me=vsP(h?R.h:R.g),op=vsP(h?R.g:R.h),og=vsG(h?R.gs:R.hs),g=vsMine();let a=0,b=0;
  if(R.hcp&&me&&op&&me.av!=null&&op.av!=null){const d=Math.round(Math.abs(me.av-op.av)*.8);me.av<op.av?a=d:b=d}
  const cl=x=>!!x&&over(x)&&!x.f.some(F=>F.some(z=>z.q||z.u));return{me,op,og,g,ha:a,hb:b,mt:g?total(g)+a:0,ot:og&&og.r?total(og)+b:0,md:cl(g),od:cl(og),pic:h?R.gp:R.hp}}
/* サーバーの時計とのずれと、つながりの見張り。書けた時刻（S.vs.lb）の間があいたら、切れていた時間（S.vs.x）に足す */
let vsOff=0,vsClk=0,vsBt=0,vsUpAt=0,vsWn=0;const vsNow=()=>Date.now()+vsOff,vsMs=x=>x&&typeof x.toMillis==='function'?x.toMillis():0,vsF1=()=>S.vs.s,vsF2=()=>S.vs.s==='h'?'g':'h',MLEN=25*6e4,CUTM=3e5,GAPM=75e3;
function vsPut(o){const c=S.vs.c;vsBt=Date.now();return vsF.fs.updateDoc(vsF.fs.doc(vsF.db,'rooms',c),{...o,[vsF1()+'b']:vsF.fs.serverTimestamp()}).then(()=>{if(!S.vs||S.vs.c!==c)return;const n=vsNow();let up=false;if(S.vs.gid&&!S.vs.res&&!S.vs.e&&S.vs.lb&&n-S.vs.lb>GAPM){S.vs.x=(S.vs.x||0)+n-S.vs.lb-4e4;up=true}S.vs.lb=n;save(1);if(up)vsTick()})}
function vsTick(o){ // 記録が変わったら呼ばれる。変わった時だけ送る
  if(!S.vs||S.vs.res||!vsR||!vsF)return;const g=vsMine();if(g&&over(g)&&!g.f.some(F=>F.some(z=>z.q||z.u))){if(!S.vs.e){S.vs.e=vsNow();save(1)}}else if(S.vs.e)delete S.vs.e;
  const j=vsState(o||0);if(j===vsLast)return;vsLast=j;const x=JSON.parse(j);x.t=Date.now();vsPut({[vsF1()+'s']:JSON.stringify(x)}).catch(e=>{vsLast='';vsErr=vsMsg(e);vsDraw()});vsDraw()}
function vsPic(cv,i,n){if(!S.vs||!vsF||!cv||cv.hidden)return;try{const c=document.createElement('canvas');c.width=320;c.height=200;c.getContext('2d').drawImage(cv,0,0,320,200);const d=c.toDataURL('image/jpeg',.55);if(d.length<38000)vsPut({[S.vs.s+'p']:JSON.stringify({i,n,d})}).catch(()=>{})}catch(e){}}
const vsStop=()=>{if(vsUn){vsUn();vsUn=null}btStop();clearInterval(vsClk);vsClk=0;vsR=null;vsSeen=null;vsLast='';vsUpAt=0;vsWn=0};
async function vsListen(){
  vsStop();const{fs,db}=await vsDb(),c=S.vs.c;vsUn=fs.onSnapshot(fs.doc(db,'rooms',c),d=>{if(!S.vs||S.vs.c!==c)return;if(!d.exists()){if(!S.vs.res){const w=!!S.vs.gid;vsQuitLocal();if(ST.v==='vs')paintVs();toast(w?'部屋がなくなったので、対戦を終わりました':'部屋がなくなりました',3500)}return}vsErr='';if(d.data().k==='m'&&S.vs.s==='g'&&!S.vs.gid&&!S.vs.res&&(S.bl||[]).includes(d.data().h.uid)){vsF.fs.updateDoc(vsF.fs.doc(db,'rooms',c),{gs:JSON.stringify({r:0,f:[],o:1,t:Date.now()})}).catch(()=>{});vsQuitLocal();setTimeout(()=>{if(!S.vs&&!MQ)mqStart()},1500);return}const first=!vsR,o=vsR;vsR=d.data();if(first){vsUpAt=Date.now();vsClk=vsClk||setInterval(vsLoop,1000)}if(!(d.metadata&&d.metadata.hasPendingWrites)){const b=vsMs(vsR[vsF1()+'b']);if(b&&(!o||vsMs(o[vsF1()+'b'])!==b)&&Date.now()-vsBt<8000)vsOff=b-Date.now()}vsNews(first);vsTick();vsJudge();btNews(o);vsDraw();vsIntro()},e=>{vsErr=vsMsg(e);vsDraw()})}
/* 相手の新しい投球を、ひとことで知らせる */
function vsNews(first){
  const V=vsView();if(!V)return;const n=V.og?V.og.f.reduce((a,F)=>a+F.length,0):0,k=[V.op?1:0,n,V.og&&V.og.r?1:0].join(),o=vsSeen;vsSeen=k;if(first||o===k||o==null)return;const[p0,n0,r0]=o.split(',').map(Number);
  if(V.op&&!p0){se('result');toast(`${V.op.n}さんが来ました！`,3500);return}if(V.og&&V.og.r&&!r0){toast(`${V.op.n}さんが始めました`);return}
  if(n>n0&&S.vs.gid&&!btOn){let L=null;V.og.f.forEach((F,i)=>F.forEach((b,j)=>L={F,i,j}));if(!L)return;const m=mark(L.F,L.j);toast(`${V.op.n}さん：${m==='X'?'ストライク！':m==='/'?'スペア！':m==='G'?'ガター':/\?/.test(m)?'本数を確かめています':m==='-'?'0本':m+'本'}`,2600)}}
/* 2人がそろって始めた時刻 */
const vsT0=()=>{if(!vsR)return 0;const a=vsMs(vsR.ht),b=vsMs(vsR.gt);return a&&b?Math.max(a,b):0},vsLeft=()=>{const t=vsT0();return t&&S.vs.k==='m'?t+MLEN-vsNow():null};
/* 相手が切れているか。{gap:いま切れている長さ, all:合計} */
function vsGap(){const V=vsView();if(!V||!V.og||!V.og.r||V.og.e||!S.vs.gid)return null;const b=vsMs(vsR[vsF2()+'b']);if(!b)return null;const g=vsNow()-b;return{gap:g,off:g>GAPM,all:V.og.x+(g>GAPM?g-4e4:0)}}
/* 勝ち負け。r：w l d n（なし） out：1 途中でやめた 2 切断 3 時間切れ */
function vsJudge(){
  const V=vsView();if(!V||S.vs.res||!V.op)return;const m=S.vs.k==='m',go=(r,out=0)=>vsFin(r,V,out);if(V.og&&V.og.o){const s=S.vs.gid&&V.og.r;return go(s?'w':'n',V.og.o)}
  const lim=V.og&&m&&vsT0()?vsT0()+MLEN+5000:1e15,me=V.md&&(S.vs.e||0)<=lim,op=V.od&&(V.og.e||0)<=lim;if(me&&op)return go(V.mt>V.ot?'w':V.mt<V.ot?'l':'d');
  if(!m||!S.vs.gid)return;const G=vsGap(),fresh=vsUpAt&&Date.now()-vsUpAt>6000&&S.vs.lb&&vsNow()-S.vs.lb<6e4,cut=G&&G.all>CUTM;
  if((S.vs.x||0)>CUTM&&!me){if(!vsUpAt||Date.now()-vsUpAt<4000)return;return cut?go('n',2):(vsTick(2),go('l',2))}
  if(cut&&fresh&&!op)return go('w',2);
  const t0=vsT0();if(t0&&vsNow()>t0+MLEN+8000&&fresh){if(V.md&&!me||!V.md)return go(op?'l':V.od||!G||!G.off?'d':'l',3);if(me&&!op&&(!G||!G.off))return go('w',3)}}
/* 1秒ごと：残り時間・つながりの印・始めない時の打ち切り */
function vsLoop(){
  if(!S.vs||S.vs.res||!vsR)return;const V=vsView();if(!V||!V.op)return;{const w=Date.now()-vsBt;if(S.vs.gid&&(!S.vs.e&&w>4e4||S.vs.e&&S.vs.k==='m'&&w>2e4&&((vsGap()||{}).off||(vsLeft()??1)<0)))vsPut({}).catch(()=>{})}
  if(S.vs.k==='m'){const t0=vsT0();if(!t0){const a=vsMs(vsR.at);if(a&&vsNow()-a>18e4&&vsUpAt&&Date.now()-vsUpAt>5000){const s=!!S.vs.gid;toast(s?'相手が始めなかったので、対戦はなくなりました':'3分たったので、対戦はなくなりました',4500);if(s)rkDay().n=Math.max(0,rkDay().n-1);vsQuitLocal();if(ST.v==='vs')paintVs();return}}
    else{const l=t0+MLEN-vsNow();if(!V.md)for(const m of[5,1])if(l<=m*6e4&&l>0&&(vsWn||9)>m){vsWn=m;if(l>m*6e4-5000){toast(`残り${m}分です`,4000);se('result');say(`残り${m}分です`)}}}}
  vsJudge();if(S.vs)btClock()}
function vsFin(r,V,out){
  const free=S.vs.free,k=S.vs.k;S.vs.res={r,out:out||0,mt:V.mt,ot:V.ot,ha:V.ha,hb:V.hb,op:{uid:V.op.uid,n:V.op.n,ic:V.op.ic[0],tt:V.op.tt[0],bn:V.op.bn[0]},f:V.g?V.g.f.map(F=>F.map(b=>({l:b.l,g:b.g}))):[],of:V.og?V.og.f:[],k,free:!!free};
  if(k==='m'){vsRate(r,V,k,out);if(r!=='n'){S.opl=[...(S.opl||[]),V.op.uid].slice(-10);S.fxl=[...(S.fxl||[]),S.vs.fx||0].slice(-10);if(r==='l'&&out||r==='d'&&out===3)S.vs.res.pn=pnAdd()}}
  if(r!=='n'&&!free){DB.vl=DB.vl||{};DB.vl[`${Date.now()}`]={n:V.op.n,ic:V.op.ic[0],m:V.mt,o:V.ot,r,k,x:out?1:0};const K=Object.keys(DB.vl).sort();while(K.length>200)delete DB.vl[K.shift()]}
  if(free)vsDrop();save();saveDB();clearInterval(vsClk);vsClk=0;btStop();btPaint();checkBadges(true,2600);if(k==='m'){setTimeout(susSend,3000);setTimeout(rankPut,1500)}else if(r!=='n'&&V.op.uid){S.frd=[V.op.uid,...(S.frd||[]).filter(u=>u!==V.op.uid)].slice(0,40);save()}
  if(r!=='n'){const o=el('div'),d=el('div');o.id='mfx';o.className='vfx '+r;o.setAttribute('role','status');d.append(el('span','',`${V.op.n}さんとの対戦`),el('b','',r==='w'?'勝ち！':r==='l'?'負け':'引き分け'),el('p','',out?vsOut(r,out):`${V.mt} − ${V.ot}`));o.append(d);const f=()=>{if(o.isConnected){o.remove();if(ST.v==='cam'&&state!=='rec')go('vs');const q=S.vs&&S.vs.res;if(q)setTimeout(()=>rkFx(q),300)}};o.onclick=f;document.body.append(o);se(r==='w'?'strike':'result');setTimeout(f,4600)}}
const vsOut=(r,o)=>o===1?r==='l'?'途中でやめました':'相手が、途中でやめました':o===2?r==='l'?'切断が、合計5分をこえました':r==='n'?'2人とも、切断が長く続きました':'相手の切断が、合計5分をこえました':r==='d'?'2人とも、時間内に終わりませんでした':r==='l'?'時間内に終わりませんでした':'相手が、時間内に終わりませんでした';
/* 無料版：対戦の球とスコアは、記録に残さない。その日の1ゲームに数える */
function vsDrop(){const g=vsMine();S.vd=today();if(!g)return;const I=new Set(g.f.flat().map(b=>b.id).filter(Boolean));DB.games=DB.games.filter(x=>x!==g);DB.shots=DB.shots.filter(s=>!I.has(s.id));refresh()}
function vsQuitLocal(){if(S.vs&&S.vs.free&&S.vs.gid&&!S.vs.res)vsDrop();vsStop();S.vs=null;vsErr='';save();saveDB();vsBar()}
async function vsLeave(){
  const V=vsView();if(!S.vs)return;if(S.vs.res){const c=S.vs.c,h=S.vs.s==='h';vsStop();S.vs=null;save();vsBar();paintVs();if(h){S.vo=[...(S.vo||[]).filter(Array.isArray),[c,Date.now()]].slice(-20);save()}return}
  if(!confirm(S.vs.gid&&V&&V.op&&V.og&&V.og.r?'対戦をやめますか？あなたの負けになります。'+(S.vs.k==='m'?'\n1週間に3回で、24時間ランク戦ができなくなります。':''):'部屋を出ますか？'))return;
  try{if(V&&V.op){const b=S.vs.gid;vsLast='';vsTick(1);if(b&&V.og&&V.og.r){vsFin('l',V,1);paintVs();return}}else if(vsF&&S.vs.s==='h')await vsF.fs.deleteDoc(vsF.fs.doc(vsF.db,'rooms',S.vs.c))}catch(e){}vsQuitLocal();paintVs()}
/* 部屋を作る・入る */
async function vsRun(f){if(vsBusy)return;vsBusy=true;vsErr='';vsDraw();try{await f()}catch(e){vsErr=vsMsg(e)}vsBusy=false;vsDraw()}
const vsNew=(k,h,g)=>({v:1,k,h,g,hcp:k==='f'&&S.vh!=='off',hs:'',gs:'',hp:'',gp:'',ht:null,gt:null,hb:null,gb:null,hc:'',gc:'',at:vsF.fs.serverTimestamp()});
const vsMake=()=>vsRun(async()=>{const{fs,db}=await vsDb();for(const o of S.vo||[])if(!Array.isArray(o)||Date.now()-o[1]>864e5)fs.deleteDoc(fs.doc(db,'rooms',Array.isArray(o)?o[0]:o)).catch(()=>{});S.vo=(S.vo||[]).filter(o=>Array.isArray(o)&&Date.now()-o[1]<=864e5);let c='';for(let i=0;i<6&&!c;i++){const t=String(Math.floor(1e5+Math.random()*9e5)),r=fs.doc(db,'rooms',t);if((await fs.getDoc(r)).exists())continue;await fs.setDoc(r,vsNew('f',vsMe(),null));c=t}if(!c)throw 0;S.vs={c,s:'h',k:'f',gid:null,free:!Plan.paid()};save();await vsListen()});
const vsJoin=c=>vsRun(async()=>{const{fs,db}=await vsDb(),r=fs.doc(db,'rooms',c);await fs.runTransaction(db,async t=>{const d=await t.get(r);if(!d.exists()||d.data().k!=='f')throw'none';const R=d.data();if(R.h.uid===Cloud.user.uid)throw'mine';if(R.g&&R.g.uid!==Cloud.user.uid)throw'full';if(R.at&&R.at.toMillis&&Date.now()-R.at.toMillis()>108e5)throw'none';if(!R.g)t.update(r,{g:vsMe()})});S.vs={c,s:'g',k:'f',gid:null,free:!Plan.paid()};save();await vsListen()});
function vsStart(){
  const V=vsView();if(!V||!V.op||S.vs.gid)return;if(!Plan.paid()&&plDone()){planAsk('play');return}const z=DB.games[0];if(z&&!over(z)&&z.f.some(F=>F.length)&&Date.now()-z.u<216e5&&!confirm('いま途中のゲームは、そこで終わりになります。対戦を始めますか？'))return;
  const m=S.vs.k==='m';pplAsk(()=>{if(!S.vs||S.vs.gid)return;if(S.count==='off'){S.count='on';toast('対戦のため、投球をスコアに入れる設定にしました',3000)}const g=newGame();g.vs=S.vs.c;if(m)g.vk='m';DB.games.unshift(g);S.vs.gid=g.id;S.vs.lb=vsNow();if(m){const q=rkDay();q.n++;q.u=[...(q.u||[]),V.op.uid]}save();saveDB();vsPut({[vsF1()+'t']:vsF.fs.serverTimestamp()}).catch(e=>{vsErr=vsMsg(e);vsDraw()});vsTick();goCam(1)},m)}
/* カメラが測れなかった1投を、手で入れる（相手にも「手入力」と出る） */
function vsAdd(){const g=vsMine(),c=g&&cursor(g);if(!c)return;vsHand=true;sheet(g,c.i,c.n)}
/* ---------- 画面 ---------- */
function vsDraw(){vsBar();if(ST.v==='vs'&&!OVL.length&&!(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#vsList form')))paintVs()}
function vsBar(){
  btPaint();
  const b=$('vsBar'),V=vsView();if(MQ||V&&V.op&&!S.vs.gid&&!S.vs.res){b.hidden=false;b.replaceChildren(el('span','vsq',MQ?`相手をさがしています… ${mqT()}`:`${V.op.n}さんとの対戦を始められます ›`));return}b.hidden=true;return;const n=g=>{const c=cursor(g);return c?`${c.i+1}F`:'終了'};
  b.replaceChildren(el('span','','あなた'),el('b','',V.mt),el('em','',V.g?n(V.g):'終了'),el('i','','対'),el('b','',V.og&&V.og.r?V.ot:'－'),el('em','',V.og&&V.og.r?n(V.og):'まだ'),el('span','',V.op.n));b.setAttribute('aria-label',`対戦 あなた${V.mt} ${V.op.n}さん${V.ot}`)}
function vsCard(p,t,h,sub,win){
  const c=el('div','vsc'+(win?' win':''));banOn(c,p.bn);const d=el('div');d.append(el('b','',p.n),el('span','',p.tt[1]));if(p.lv)d.append(el('span','vlv',p.lv));if(p.rk)d.append(rkEl(p.rk));if(p.ct)d.append(el('span','vhm',homeTxt(p.ct,p.pf)));c.append(iconEl(p.ic),d);const z=el('div','bz3');for(const b of p.bz)z.append(medal(b,true));if(p.bz.length)c.append(z);c.append(el('strong','',t));c.append(el('small','',[h?`ハンデ ＋${h}`:'',sub].filter(Boolean).join('・')));return c}
function vsTable(g){const w=el('div','vst'),U=sums(g);g.f.forEach((F,i)=>{const c=el('div');c.append(el('i','',i+1),el('s',F.some(b=>b.q||b.u)?'q':F[0]&&!F[0].l?'x':'',F.map((_,n)=>mark(F,n)).join(' ')||'\u00a0'),el('b','',U[i]==null?'\u00a0':U[i]));w.append(c)});return w}
const vsList=()=>Object.keys(DB.vl||{}).sort().reverse().map(k=>({t:+k,...DB.vl[k]}));
function paintVs(){
  const L=$('vsList'),y=L.scrollTop,A=S.vs?[el('h2','','対戦')]:[],bt=(t,f,c='sub')=>{const b=el('button',c,t);b.onclick=f;A.push(b);return b},err=()=>{if(vsErr){const e=el('p','err',vsErr);e.setAttribute('role','alert');A.push(e)}};
  if(!S.vs){const r=ST.f2&&(DB.f2||[]).find(x=>x.id===ST.f2);if(r){f2Detail(A,bt,r);L.replaceChildren(...A);return}if(f2On()&&f2Now(A,bt)){L.replaceChildren(...A);L.scrollTop=y;return}}
  const md=ST.c?'f':ST.m||'';if(!S.vs&&!MQ&&!md){vsPick(L);return}
  if(!S.vs&&!MQ&&md==='h'){vsHist(A);f2Hist(A);if(!A.length)A.push(el('h2','','対戦の記録'),el('p','note','まだ対戦していません。'));L.replaceChildren(...A);L.scrollTop=y;return}
  if(!S.vs&&!MQ&&md==='t'){f2Lobby(A,bt);L.replaceChildren(...A);L.scrollTop=y;return}
  if(!Cloud.user){A.push(el('h2','',md==='m'?'ランク戦':'フレンド対戦'));A.push(el('p','','別々のボウリング場にいても、1対1で対戦できます。'),el('p','note','対戦には、ログインが必要です。'));bt(Cloud.ready||!Cloud.was()?'ログインする':'つないでいます…',()=>goProf('ac'),'big');if(Cloud.was()&&!Cloud.ready)Cloud.load().then(()=>{if(ST.v==='vs')paintVs()});err();L.replaceChildren(...A);return}
  if(S.vs&&S.vs.res)vsPaintRes(A,bt);
  else if(S.vs){
    const V=vsView();if(!V){A.push(el('p','note',vsErr?'':'部屋につないでいます…'));err();if(vsErr||!vsUn)bt('もう一度つなぐ',()=>vsRun(vsListen),'big');bt('部屋を出る',vsLeave);L.replaceChildren(...A);return}
    if(!V.op){const c=el('div','card vcd');const cb=el('b','',vsShow===S.vs.c?S.vs.c.replace(/(\d{3})(\d{3})/,'$1 $2'):'●●● ●●●'),sw=el('div','two'),ey=el('button','sub',vsShow===S.vs.c?'かくす':'見る'),cp=el('button','sub','コピー');ey.onclick=()=>{vsShow=vsShow===S.vs.c?'':S.vs.c;paintVs()};cp.onclick=async()=>{try{await navigator.clipboard.writeText(S.vs.c);toast('合言葉をコピーしました')}catch(e){toast('コピーできませんでした。「見る」を押してください',3500)}};sw.append(ey,cp);c.append(el('small','','合言葉'),cb,el('p','','友だちに伝えてください。相手が入ると、ここに出ます。'),sw,el('p','note','配信や録画に映らないよう、最初はかくしています。'));A.push(c);
      if(navigator.share)bt('合言葉を送る',()=>navigator.share({text:`STRIKONで対戦しよう！合言葉：${S.vs.c}`,url:`${location.origin}${location.pathname}?vs=${S.vs.c}`}).catch(()=>{}),'big');err();bt('部屋を消す',vsLeave)}
    else{const w=el('div','vsw'),st=(g,d)=>!g||g.r===false?'まだ始めていません':d?'終了':(c=>c?`${c.i+1}フレーム目`:'「？」を確かめています')(cursor(g));w.append(vsCard(V.me,V.g?V.mt:'－',V.ha,st(V.g,V.md)),el('i','vsx','対'),vsCard(V.op,V.og&&V.og.r?V.ot:'－',V.hb,st(V.og,V.od)));A.push(w);err();
      const q=V.g&&V.g.f.flatMap((F,i)=>F.map((b,n)=>({b,i,n}))).find(x=>x.b.q||x.b.u)||(V.g&&V.g.f.map((F,i)=>({b:{},i,n:F.length,k:F.length&&need(F,i)&&V.g.f.slice(i+1).some(x=>x.length)})).find(x=>x.k));
      if(!V.g){bt('始める',vsStart,'big');if(S.vs.k==='f'){A.push(el('p','lab','自分の投球の映像'),segOf([['off','送らない'],['on','送る']],S.vs.vd?'on':'off',v=>{S.vs.vd=v==='on';save(1);paintVs()},'映像'),el('p','note','レーンの所だけを、投げたあとに送ります。1試合で数MBくらい使います。'))}A.push(el('p','note',S.vs.k==='m'?`2人がそろって始めてから、25分以内に10フレーム投げます。レーンは2人までにしてください。スコアを直せるのは2回までで、写真が相手にも出ます。途中でやめる・切断が合計5分・時間切れは、負けになります。`:`自分のペースで10フレーム投げます。スコアは、カメラで投げた球です。直した時の写真は、相手にも出ます。${S.vs.k==='f'&&vsR.hcp?V.me.av==null||V.op.av==null?'ハンデは、2人とも3ゲーム以上の記録がある時に付きます。':`ハンデは、最近の平均（あなた ${V.me.av}・相手 ${V.op.av}）から付けました。`:''}${S.vs.free?'無料版では、この対戦は記録に残りません。きょうの1ゲームに数えます。':''}`))}
      else{if(q){const c=el('div','card mob1');c.append(el('b','',q.k?'足りない投球があります':'「？」の球があります'),el('p','','残ったピンを決めると、スコアが決まります。'));A.push(c);bt(`${q.i+1}フレームを確かめる`,()=>sheet(V.g,q.i,q.n),'big')}else if(!V.md)bt('投げる（カメラ）',goCam,'big');else A.push(el('p','plt','投げ終わりました。相手が終わるのを待っています。アプリを閉じても大丈夫です。結果は、次に開いた時に出ます。'))}
      if(V.g)A.push(el('p','lab','あなた'),vsTable(V.g));if(V.og&&V.og.r)A.push(el('p','lab',`${V.op.n}さん`),vsTable(V.og));
      let P=null;try{P=JSON.parse(V.pic||'null')}catch(e){}if(P&&typeof P.d==='string'&&P.d.length<40000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(P.d)){const c=el('div','card'),m=el('img','vpic');m.src=P.d;m.alt='相手のピンの写真';c.append(el('p','note',`${V.op.n}さんが、${(P.i|0)+1}フレーム${(P.n|0)+1}投目を直した時の写真`),m);A.push(c)}
      {const l=vsLeft();if(l!=null&&!V.md)A.push(el('p','btl2',`残り ${mmss(l)}`))}const hn=x=>x?x.f.flat().filter(b=>b.h).length:0,a=hn(V.g),b=hn(V.og);if(a||b)A.push(el('p','note',`手で入れた球：あなた ${a}・${V.op.n}さん ${b}`));
      if(V.g&&!V.md&&!q)bt('カメラが測れなかった1投を入れる',vsAdd);
      if(S.vs.k==='f'&&V.g&&V.og&&V.og.t&&Date.now()-V.og.t>9e5&&!V.od){A.push(el('p','note','相手から、15分以上反応がありません。'));bt('引き分けなしで終わる（記録しない）',()=>{if(confirm('この対戦を、勝ち負けなしで終わりますか？')){vsQuitLocal();paintVs()}})}
      bt('対戦をやめる',vsLeave)}}
  else{
    if(MQ||md==='m'){vsLobby(A,bt);err();L.replaceChildren(...A);L.scrollTop=y;return}A.push(el('h2','','フレンド対戦'),el('p','note','合言葉で、友だちと1対1で対戦します。別々のボウリング場でもできます。'));err();
    A.push(el('p','lab','ハンデ（部屋を作る人が決めます）'),segOf([['on','あり'],['off','なし']],S.vh==='off'?'off':'on',v=>{S.vh=v;save();paintVs()},'ハンデ'));bt(vsBusy?'つないでいます…':'部屋を作る',()=>Plan.paid()?vsMake():planAsk('vs'),'big').disabled=vsBusy;
    const f=el('form','vsj'),l=el('label','','合言葉（6けた）'),i=el('input'),b=el('button','sub','入る');i.inputMode='numeric';i.maxLength=7;i.autocomplete='off';i.value=ST.c||'';l.append(i);f.append(l,b);b.disabled=vsBusy;f.onsubmit=e=>{e.preventDefault();const c=i.value.normalize('NFKC').replace(/\D/g,'');if(c.length!==6){toast('6けたの数字を入れてください');return}if(!Plan.paid()&&plDone()){planAsk('play');return}i.blur();vsJoin(c)};A.push(f);if(!Plan.paid())A.push(el('p','note','無料版では、部屋を作れません。友だちの部屋には入れます（1日1ゲームに数え、記録には残りません）。'));
    }
  L.replaceChildren(...A);L.scrollTop=y}
/* 対戦の選択：ななめに切った3枚のパネル */
const VSA={f:'<defs><radialGradient id="vg1" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#e8f6ff"/><stop offset=".3" stop-color="#35a2ff"/><stop offset="1" stop-color="#06225c"/></radialGradient><radialGradient id="vg2" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff0fb"/><stop offset=".3" stop-color="#c04dff"/><stop offset="1" stop-color="#2c0a55"/></radialGradient></defs><g stroke="#9fdcff" stroke-width="3" stroke-linecap="round" opacity=".55"><path d="M0 44h48M8 74h34M0 104h46M260 40h-44M260 72h-34M260 102h-48"/></g><g fill="#fff"><path d="M130 6l9 40 30-30-15 38 42-9-34 26 40 14-42 4 24 34-35-21-3 42-16-39-20 36 4-42-39 17 28-32-42-8 42-11-27-33 37 20z" opacity=".9"/></g><circle cx="84" cy="80" r="43" fill="url(#vg1)"/><circle cx="178" cy="76" r="43" fill="url(#vg2)"/><g fill="#04061a"><circle cx="76" cy="62" r="5.500"/><circle cx="92" cy="60" r="5.500"/><circle cx="86" cy="77" r="6"/><circle cx="170" cy="58" r="5.500"/><circle cx="186" cy="56" r="5.500"/><circle cx="180" cy="73" r="6"/></g>',
 t:'<defs><linearGradient id="vg3" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#2fdc8a" stop-opacity=".75"/><stop offset="1" stop-color="#2fdc8a" stop-opacity=".12"/></linearGradient></defs><path d="M40 160L112 18h36l72 142z" fill="url(#vg3)" stroke="#7dffc0" stroke-width="3"/><g stroke="#7dffc0" stroke-opacity=".4" stroke-width="1.500"><path d="M76 160L121 18M112 160L127 18M148 160L133 18M184 160L139 18"/></g><g fill="#fff"><circle cx="118" cy="15" r="5"/><circle cx="126" cy="13" r="5"/><circle cx="134" cy="13" r="5"/><circle cx="142" cy="15" r="5"/></g><path d="M92 128C76 84 108 58 124 26M170 128C190 86 152 58 136 26" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="3" stroke-dasharray="7 7"/><g><circle cx="90" cy="96" r="13" fill="#35a2ff" stroke="#fff" stroke-width="3"/><path d="M64 150c0-24 11-36 26-36s26 12 26 36z" fill="#35a2ff" stroke="#fff" stroke-width="3"/><circle cx="172" cy="96" r="13" fill="#ffb93d" stroke="#fff" stroke-width="3"/><path d="M146 150c0-24 11-36 26-36s26 12 26 36z" fill="#ffb93d" stroke="#fff" stroke-width="3"/></g>'};
let vsShow='';
function vsPick(L){
  const W=el('div','vpk'),quiet=matchMedia('(prefers-reduced-motion:reduce)').matches,n=camGames().length;let lk='',s=[];
  if(!Cloud.user&&!Cloud.was())s=['ログインすると使えます'];else if(!Plan.paid())lk='有料版で使えます';else if(vsRt()==null)lk=`あと${Math.max(1,3-n)}ゲームで解放`;else{const r=rkNow();s=[rkEl(r),r.w?'':`強さ ${r.s}`,rkStop()?'きょうはおしまい':`きょう あと${Math.max(0,RKD-rkDay().n)}回`]}
  for(const[k,t,x]of[['m','ランク戦',''],['f','フレンド対戦','合言葉で、はなれた友だちと'],['t','対面対戦','スマホ1台で、となりの人と']]){const b=el('button','vp vp-'+k),a=el('div','vpa'),d=el('div','vpt'),q=el('span');a.setAttribute('aria-hidden','true');if(VSA[k])a.innerHTML=`<svg viewBox="0 0 260 165" preserveAspectRatio="xMidYMid meet">${VSA[k]}</svg>`;d.append(el('b','',t));if(k==='m'){if(lk)q.append(el('i','vpl','🔒 '+lk));else q.append(...s.filter(Boolean).map(z=>typeof z==='string'?el('i','',z):z))}else q.append(el('i','',x));d.append(q);b.append(a,d);
    b.onclick=()=>{if(W.dataset.go)return;const f=()=>go('vs',{m:k});if(quiet)return f();W.dataset.go=1;b.classList.add('go');setTimeout(()=>{delete W.dataset.go;b.classList.remove('go');if(ST.v==='vs'&&!ST.m)f()},300)};W.append(b)}
  const R=vsList(),w=R.filter(x=>x.r==='w').length+(DB.f2||[]).filter(x=>x.r==='w').length,c=R.length+(DB.f2||[]).length,h=el('button','sub vph',c?`対戦の記録（${c}試合 ${w}勝）`:'対戦の記録');h.append(el('u','','›'));h.onclick=()=>go('vs',{m:'h'});const old=L.querySelector('.vpk');if(old)W.classList.add('st');L.replaceChildren(W,h)}
function vsHist(A){const R=vsList();if(R.length){const w=R.filter(x=>x.r==='w').length,l=R.filter(x=>x.r==='l').length;A.push(el('h2','','対戦の記録'),el('p','note',`${w}勝${l}敗${R.length-w-l?`${R.length-w-l}分け`:''}`));for(const x of R.slice(0,30)){const d=el('div','item vsi '+x.r);d.append(iconEl(ICONS.find(i=>i[0]===x.ic)||ICONS[0]),el('b','',x.r==='w'?'勝ち':x.r==='l'?'負け':'分け'),el('span','',`${x.m} − ${x.o}　${x.n}さん`),el('small','',when(x.t).split(' ')[0]));A.push(d)}}}
function f2Hist(A){const R=DB.f2||[];if(!R.length)return;A.push(el('h2','','対面対戦の記録'));for(const x of R.slice(0,30)){const d=el('button','item vsi '+x.r);d.append(el('b','',x.r==='w'?'勝ち':x.r==='l'?'負け':'分け'),el('span','',`${x.m} − ${x.o}　${x.n}さん`),el('small','',when(x.t).split(' ')[0]+' ›'));d.onclick=()=>go('vs',{f2:x.id});A.push(d)}}
function vsPaintRes(A,bt){
  const r=S.vs.res,g=x=>({f:x}),op=vsP(r.op),c=el('div','card vcd '+r.r);c.append(el('small','',`${op.n}さんとの対戦`),el('b','',r.r==='w'?'勝ち！':r.r==='l'?'負け':r.r==='n'?'勝負なし':'引き分け'),el('p','',r.out?vsOut(r.r,r.out):`${r.mt} − ${r.ot}${r.ha||r.hb?`（ハンデ あなた＋${r.ha}・相手＋${r.hb}）`:''}`));if(r.dr)c.append(el('p','note',r.dr));A.push(c);if(r.pn)A.push(el('p','err',r.pn));if(r.k==='m'){const q=rkNow();if(q){const d=el('p','rkl');d.append('いまのランク　',rkEl(q));A.push(d)}}
  if(r.f.length&&r.f.some(F=>F.length))A.push(el('p','lab','あなた'),vsTable(g(r.f)));if(r.of.length&&r.of.some(F=>F.length))A.push(el('p','lab',`${op.n}さん`),vsTable(g(r.of)));if(r.free)A.push(el('p','note','無料版なので、この対戦は記録に残していません。'));if(r.r!=='n'&&r.f.length)A.push(shBtn('結果をシェア',()=>shSheet('vs',r.r==='w'?'ボウリングの対戦で勝ちました！':'ボウリングで対戦しました！',(q,h)=>shVs({t:r.k==='m'?'ランク戦':'フレンド対戦',r:r.r,m:r.mt,o:r.ot,f:r.f,of:r.of.length?r.of:null,n:op.n},q,h),true)));bt('終わる',vsLeave,'big');vsBlock(A,bt);if(r.op.uid)bt('通報する',()=>repSheet(r.op.uid,r.op.n,S.vs&&S.vs.c))}
const mmss=l=>{const s=Math.max(0,Math.floor(l/1000));return`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`};
/* 開き直した時に、続きからつなぐ */
function vsBoot(){const m=/[?&]vs=(\d{6})\b/.exec(location.search);if(m){history.replaceState(history.state,'',location.pathname);if(!S.vs)go('vs',{c:m[1]})}if(S.vs&&!S.vs.res&&Cloud.was())setTimeout(()=>Cloud.load().then(()=>{if(Cloud.user&&S.vs)vsRun(vsListen)}),900)}

/* ---------- ランク戦の相手さがし ----------
   待ち合わせ（queue/自分の番号）に、強さと時刻を書いて待つ。近い強さの人がいたら、部屋を作って、2人分に部屋の名前を書く */
let MQ=null;
const mqW=()=>MQ?20+20*Math.floor((Date.now()-MQ.t0)/6e4):20;
function mqEnd(){if(!MQ)return;const q=MQ;MQ=null;clearInterval(q.k1);clearInterval(q.k2);clearInterval(q.k3);if(q.un)q.un();if(vsF&&Cloud.user)vsF.fs.deleteDoc(vsF.fs.doc(vsF.db,'queue',q.uid)).catch(()=>{});vsDraw()}
async function mqFound(c){const m=MQ&&MQ.mk===c;mqEnd();if(S.vs)return;S.vs={c,s:m?'h':'g',k:'m',gid:null,free:false};save();await vsListen();se('result');if(state==='rec')toast(state==='rec'?'対戦相手が見つかりました！「終了」を押してください':'対戦相手が見つかりました！',4500);if(state!=='rec'&&!OVL.length&&ST.v!=='cam'&&ST.v!=='vs')go('vs')}
const mqStart=()=>vsRun(async()=>{
  const{fs,db}=await vsDb(),uid=Cloud.user.uid,r=vsRt();if(r==null||S.vs||MQ)return;{const w=rkStop();if(w){toast(w,4500);return}}const me=fs.doc(db,'queue',uid);await fs.setDoc(me,{p:vsMe(),r,t:fs.serverTimestamp(),room:null});
  const q=MQ={uid,t0:Date.now(),mk:''};q.un=fs.onSnapshot(me,d=>{if(MQ===q&&d.exists()&&d.data().room)mqFound(d.data().room).catch(e=>{vsErr=vsMsg(e);vsDraw()})},e=>{vsErr=vsMsg(e);mqEnd()});
  const find=async()=>{if(MQ!==q||q.busy||!navigator.onLine)return;q.busy=true;try{
      const L=[];(await fs.getDocs(fs.query(fs.collection(db,'queue'),fs.where('t','>',fs.Timestamp.fromMillis(Date.now()-6e4)),fs.limit(30)))).forEach(d=>{const v=d.data();if(d.id!==uid&&!v.room&&num(v.r,0,340)&&Math.abs(v.r-r)<=mqW()&&!(S.bl||[]).includes(d.id)&&!(rkDay().u||[]).includes(d.id))L.push([Math.abs(v.r-r),d.id])});L.sort((a,b)=>a[0]-b[0]);
      for(const[,id]of L.slice(0,3)){if(MQ!==q)break;const c='m'+Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>(x%36).toString(36)).join(''),ot=fs.doc(db,'queue',id);q.mk=c;
        try{await fs.runTransaction(db,async t=>{const a=await t.get(me),b=await t.get(ot);if(!a.exists()||!b.exists()||a.data().room||b.data().room)throw'skip';t.set(fs.doc(db,'rooms',c),{...vsNew('m',a.data().p,b.data().p),hcp:false});t.update(ot,{room:c});t.update(me,{room:c})});break}catch(e){q.mk='';if(e!=='skip'&&/permission/.test(e&&e.code||''))throw e}}
    }catch(e){vsErr=vsMsg(e)}q.busy=false};
  q.k1=setInterval(find,8000);q.k2=setInterval(()=>{if(MQ===q)fs.updateDoc(me,{t:fs.serverTimestamp()}).catch(()=>{})},25000);q.k3=setInterval(()=>{if(MQ!==q)return;if(Date.now()-q.t0>3e5){mqEnd();toast('近い強さの相手が見つかりませんでした。時間を変えて、試してください',4500)}else{vsBar();const e=$('mqT');if(e)e.textContent=mqT()}},1000);find()});
const mqT=()=>{const s=Math.floor((Date.now()-MQ.t0)/1000);return`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`};
function vsLobby(A,bt){
  A.push(el('h2','','ランク戦'));const r=vsRt(),k=rkNow();
  if(MQ){const c=el('div','card vcd'),t=el('b','',mqT());t.id='mqT';c.append(el('small','','相手をさがしています'),t,el('p','',`強さ ${r} の近く（±${mqW()}）。1分ごとに広げて、5分でやめます。`));A.push(c);bt('待つ間に投げる（カメラ）',()=>goCam(),'big');bt('さがすのをやめる',mqEnd);return}
  if(r==null){const n=camGames().length;A.push(el('p','note','いま投げている人の中から、強さの近い人と1対1で対戦します。'),el('p','',`カメラで3ゲーム記録すると、使えます（いま${Math.min(3,n)}/3）。`));return}
  const z=szNow(),c=el('div','card rkc'),h=el('div');c.style.setProperty('--rk',k.w?'#8f9ab8':RK[k.i][2]);h.append(el('small','',szName(z.k)),el('b','',rkTxt(k)),el('span','',k.w?`あと${k.d-k.n}ゲームで、ランクが決まります`:`強さ ${r}${k.i<5?`・次の${RK[k.i+1][0]}まで ${(RK[k.i+1][1]-r).toFixed(1)}`:''}`),el('span','',`${z.w}勝${z.l}敗${z.t?`${z.t}分け`:''}`));c.append(el('i','rkm'),h);A.push(c);
  {const q=el('div','row'),b=el('button','sub','ランキング');b.onclick=()=>go('rank');q.append(b);if(!k.w)q.append(shBtn('シェア',()=>shRank(k)));A.push(q)}const w=rkStop();if(w)A.push(el('p','err',w));else bt(vsBusy?'つないでいます…':'相手をさがす',()=>Plan.paid()?mqStart():planAsk('vsm'),'big').disabled=vsBusy;
  A.push(el('p','note',`きょう あと${Math.max(0,RKD-rkDay().n)}ゲーム。1試合25分です。ハンデはありません。`));
  const d=el('details','card'),s=el('summary','','ランクの決まり方'),t=el('table','rows');RK.forEach((q,i)=>{const e=el('tr'),th=el('th');const b=el('span','rkb',q[0]);b.style.setProperty('--rk',q[2]);th.append(b);e.append(th,el('td','',i?i<5?`${q[1]}〜${RK[i+1][1]-1}`:`${q[1]}〜`:'〜159'));t.append(e)});
  d.append(s,t,el('p','note','強さは、カメラで記録した最新30ゲームの平均に、ランク戦の勝ち負け分（最大30）を足した数字です。強い人に勝つほど上がり、上のランクほど、負けた時に大きく下がります。3か月ごとにシーズンが変わり、勝ち負け分は0に戻ります。'));A.push(d)}
function vsBlock(A,bt){const r=S.vs.res,u=r.op.uid;if(r.k!=='m'||!u||u.length>128)return;const on=(S.bl||[]).includes(u);bt(on?'この人とは、もう当たりません':'この人とは、もう当たらないようにする',()=>{if(on)return;S.bl=[...(S.bl||[]),u].slice(-100);save();paintVs()}).disabled=on}
