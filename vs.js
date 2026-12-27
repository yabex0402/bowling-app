'use strict';
/* ---------- リアルタイム対戦（1対1） ----------
   部屋（rooms/合言葉）に、自分のスコアだけを書きこむ。相手の分は読むだけ。
   S.vs＝いまの対戦 {c:合言葉, s:'h'作った側/'g'入った側, k:'f'フレンド/'m'だれか, gid:自分のゲーム, free:記録を残さない}
   スコアは、カメラで投げた球だけ。直せるのは「？」とガターの時だけで、直した時の写真は相手にも出る */
let vsR=null,vsUn=null,vsF=null,vsLast='',vsSeen=null,vsErr='',vsHand=false,vsBusy=false,vsEndAt=0;
const vsMine=()=>S.vs&&S.vs.gid?DB.games.find(g=>g.id===S.vs.gid)||null:null,vsOn=g=>!!(g&&g.vs&&S.vs&&S.vs.c===g.vs&&!S.vs.res),vsLock=()=>{const g=vsMine();return!!g&&vsOn(g)&&!over(g)};
const camGames=()=>tally(DB.games.filter(g=>{const B=g.f.flat();return B.length&&B.filter(b=>b.id).length>=B.length*.8})).done.filter(d=>!d.q);
const vsAv=()=>{const D=camGames().slice(-10);return D.length>=3?+(D.reduce((a,d)=>a+d.v,0)/D.length).toFixed(1):null};
async function vsDb(){if(!Cloud.user)throw{code:'login'};if(!vsF){const fs=await import(`${FBV}firebase-firestore.js`);vsF={fs,db:fs.getFirestore(Cloud.app())}}return vsF}
const vsMsg=e=>{const c=String(e&&e.code||e||'');if(c==='login')return'ログインが必要です。';if(/permission/.test(c))return'対戦の準備が、まだできていません（Firestoreのルール）。';if(c==='none')return'その合言葉の部屋は、見つかりませんでした。';if(c==='full')return'その部屋には、もう相手がいます。';if(c==='mine')return'自分で作った部屋です。相手に合言葉を伝えてください。';if(/unavailable|network|deadline/.test(c)||!navigator.onLine)return'つながりませんでした。電波のいい所で、もう一度試してください。';return'うまくいきませんでした。もう一度試してください。'};
const vsMe=()=>({uid:Cloud.user.uid,n:myName()||'名前なし',ic:myPick('ic')[0],tt:myPick('tt')[0],bn:myPick('bn')[0],bz:myBadges().map(b=>b[0]),av:vsAv(),rt:vsRt(),lv:typeof lvTxt==='function'?lvTxt():''});
/* 相手から来た物は、形を確かめてから使う */
function vsP(p){if(!p||typeof p!=='object')return null;const f=(k,L)=>L.find(x=>x[0]===p[k])||L[0];return{uid:String(p.uid||''),n:[...String(p.n||'').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069]/g,'')].slice(0,12).join('')||'名前なし',ic:f('ic',ICONS),tt:f('tt',TITLES),bn:f('bn',BANS),bz:(Array.isArray(p.bz)?p.bz:[]).slice(0,3).map(i=>BADGES.find(b=>b[0]===i)).filter(Boolean),av:num(p.av,0,300)?p.av:null,rt:num(p.rt,0,340)?p.rt:null,lv:/^(★\d{0,2} ?)?Lv\.\d{1,3}$/.test(p.lv)?p.lv:''}}
function vsG(j){let o=null;try{o=JSON.parse(j||'null')}catch(e){}if(!o||typeof o!=='object')return null;const f=Array.from({length:10},(_,i)=>{const F=Array.isArray(o.f)&&Array.isArray(o.f[i])?o.f[i].slice(0,3):[];return norm(F.filter(b=>Array.isArray(b)&&num(b[0],0,1023)&&b[0]%1===0).map(b=>({l:b[0],q:!!b[1],u:!!b[2],g:!!b[3],h:!!b[4]})),i)});return{f,r:!!o.r,o:!!o.o,t:num(o.t,1e12,1e14)?o.t:0}}
const vsState=(o=0)=>{const g=vsMine();return JSON.stringify({r:g?1:0,f:g?g.f.map(F=>F.map(b=>[b.l,+!!b.q,+!!b.u,+!!b.g,+!!b.h])):[],o})};
/* いまの様子をまとめる */
function vsView(){
  if(!S.vs||!vsR)return null;const h=S.vs.s==='h',R=vsR,me=vsP(h?R.h:R.g),op=vsP(h?R.g:R.h),og=vsG(h?R.gs:R.hs),g=vsMine();let a=0,b=0;
  if(R.hcp&&me&&op&&me.av!=null&&op.av!=null){const d=Math.round(Math.abs(me.av-op.av)*.8);me.av<op.av?a=d:b=d}
  const cl=x=>!!x&&over(x)&&!x.f.some(F=>F.some(z=>z.q||z.u));return{me,op,og,g,ha:a,hb:b,mt:g?total(g)+a:0,ot:og&&og.r?total(og)+b:0,md:cl(g),od:cl(og),pic:h?R.gp:R.hp}}
function vsTick(o){ // 記録が変わったら呼ばれる。変わった時だけ送る
  if(!S.vs||S.vs.res||!vsR||!vsF)return;const j=vsState(o?1:0);if(j===vsLast)return;vsLast=j;const x=JSON.parse(j);x.t=Date.now();vsF.fs.updateDoc(vsF.fs.doc(vsF.db,'rooms',S.vs.c),{[S.vs.s+'s']:JSON.stringify(x)}).catch(e=>{vsLast='';vsErr=vsMsg(e);vsDraw()});vsDraw()}
function vsPic(cv,i,n){if(!S.vs||!vsF||!cv||cv.hidden)return;try{const c=document.createElement('canvas');c.width=320;c.height=200;c.getContext('2d').drawImage(cv,0,0,320,200);const d=c.toDataURL('image/jpeg',.55);if(d.length<38000)vsF.fs.updateDoc(vsF.fs.doc(vsF.db,'rooms',S.vs.c),{[S.vs.s+'p']:JSON.stringify({i,n,d})}).catch(()=>{})}catch(e){}}
const vsStop=()=>{if(vsUn){vsUn();vsUn=null}vsR=null;vsSeen=null;vsLast=''};
async function vsListen(){
  vsStop();const{fs,db}=await vsDb(),c=S.vs.c;vsUn=fs.onSnapshot(fs.doc(db,'rooms',c),d=>{if(!S.vs||S.vs.c!==c)return;if(!d.exists()){if(!S.vs.res){const w=!!S.vs.gid;vsQuitLocal();if(ST.v==='vs')paintVs();toast(w?'部屋がなくなったので、対戦を終わりました':'部屋がなくなりました',3500)}return}vsErr='';if(d.data().k==='m'&&S.vs.s==='g'&&!S.vs.gid&&!S.vs.res&&(S.bl||[]).includes(d.data().h.uid)){vsF.fs.updateDoc(vsF.fs.doc(db,'rooms',c),{gs:JSON.stringify({r:0,f:[],o:1,t:Date.now()})}).catch(()=>{});vsQuitLocal();setTimeout(()=>{if(!S.vs&&!MQ)mqStart()},1500);return}const first=!vsR;vsR=d.data();vsNews(first);vsTick();vsJudge();vsDraw()},e=>{vsErr=vsMsg(e);vsDraw()})}
/* 相手の新しい投球を、ひとことで知らせる */
function vsNews(first){
  const V=vsView();if(!V)return;const n=V.og?V.og.f.reduce((a,F)=>a+F.length,0):0,k=[V.op?1:0,n,V.og&&V.og.r?1:0].join(),o=vsSeen;vsSeen=k;if(first||o===k||o==null)return;const[p0,n0,r0]=o.split(',').map(Number);
  if(V.op&&!p0){se('result');toast(`${V.op.n}さんが来ました！`,3500);return}if(V.og&&V.og.r&&!r0){toast(`${V.op.n}さんが始めました`);return}
  if(n>n0&&S.vs.gid){let L=null;V.og.f.forEach((F,i)=>F.forEach((b,j)=>L={F,i,j}));if(!L)return;const m=mark(L.F,L.j);toast(`${V.op.n}さん：${m==='X'?'ストライク！':m==='/'?'スペア！':m==='G'?'ガター':/\?/.test(m)?'本数を確かめています':m==='-'?'0本':m+'本'}`,2600)}}
/* 勝ち負け */
function vsJudge(){
  const V=vsView();if(!V||S.vs.res||!V.op)return;let r='';if(V.og&&V.og.o)r=S.vs.gid&&V.og.r?'w':'n';else if(V.md&&V.od)r=V.mt>V.ot?'w':V.mt<V.ot?'l':'d';if(!r)return;vsFin(r,V,V.og&&V.og.o)}
function vsFin(r,V,out){
  const free=S.vs.free,k=S.vs.k;S.vs.res={r,out:!!out,mt:V.mt,ot:V.ot,ha:V.ha,hb:V.hb,op:{uid:V.op.uid,n:V.op.n,ic:V.op.ic[0],tt:V.op.tt[0],bn:V.op.bn[0]},f:V.g?V.g.f.map(F=>F.map(b=>({l:b.l,g:b.g}))):[],of:V.og?V.og.f:[],k,free:!!free};
  if(typeof vsRate==='function')vsRate(r,V,k,out);
  if(r!=='n'&&!free){DB.vl=DB.vl||{};DB.vl[`${Date.now()}`]={n:V.op.n,ic:V.op.ic[0],m:V.mt,o:V.ot,r,k,x:out?1:0};const K=Object.keys(DB.vl).sort();while(K.length>200)delete DB.vl[K.shift()]}
  if(free)vsDrop();save();saveDB();vsTick();checkBadges(true,2600);
  if(r!=='n'){const o=el('div'),d=el('div');o.id='mfx';o.className='vfx '+r;o.setAttribute('role','status');d.append(el('span','',`${V.op.n}さんとの対戦`),el('b','',r==='w'?'勝ち！':r==='l'?'負け':'引き分け'),el('p','',out?'相手が、途中でやめました':`${V.mt} − ${V.ot}`));o.append(d);const f=()=>{if(o.isConnected){o.remove();if(ST.v==='cam'&&state!=='rec')go('vs')}};o.onclick=f;document.body.append(o);se(r==='w'?'strike':'result');setTimeout(f,4600)}}
/* 無料版：対戦の球とスコアは、記録に残さない。その日の1ゲームに数える */
function vsDrop(){const g=vsMine();S.vd=today();if(!g)return;const I=new Set(g.f.flat().map(b=>b.id).filter(Boolean));DB.games=DB.games.filter(x=>x!==g);DB.shots=DB.shots.filter(s=>!I.has(s.id));refresh()}
function vsQuitLocal(){if(S.vs&&S.vs.free&&S.vs.gid&&!S.vs.res)vsDrop();vsStop();S.vs=null;vsErr='';save();saveDB();vsBar()}
async function vsLeave(){
  const V=vsView();if(!S.vs)return;if(S.vs.res){const c=S.vs.c,h=S.vs.s==='h';vsStop();S.vs=null;save();vsBar();paintVs();if(h){S.vo=[...(S.vo||[]),c].slice(-5);save()}return}
  if(!confirm(S.vs.gid&&V&&V.op&&V.og&&V.og.r?'対戦をやめますか？あなたの負けになります。':'部屋を出ますか？'))return;
  try{if(V&&V.op){const b=S.vs.gid;vsLast='';vsTick(1);if(b&&V.og&&V.og.r){vsFin('l',V,false);paintVs();return}}else if(vsF&&S.vs.s==='h')await vsF.fs.deleteDoc(vsF.fs.doc(vsF.db,'rooms',S.vs.c))}catch(e){}vsQuitLocal();paintVs()}
/* 部屋を作る・入る */
async function vsRun(f){if(vsBusy)return;vsBusy=true;vsErr='';vsDraw();try{await f()}catch(e){vsErr=vsMsg(e)}vsBusy=false;vsDraw()}
const vsNew=(k,h,g)=>({v:1,k,h,g,hcp:k==='f'&&S.vh!=='off',hs:'',gs:'',hp:'',gp:'',at:vsF.fs.serverTimestamp()});
const vsMake=()=>vsRun(async()=>{const{fs,db}=await vsDb();for(const o of S.vo||[])fs.deleteDoc(fs.doc(db,'rooms',o)).catch(()=>{});delete S.vo;let c='';for(let i=0;i<6&&!c;i++){const t=String(Math.floor(1e5+Math.random()*9e5)),r=fs.doc(db,'rooms',t);if((await fs.getDoc(r)).exists())continue;await fs.setDoc(r,vsNew('f',vsMe(),null));c=t}if(!c)throw 0;S.vs={c,s:'h',k:'f',gid:null,free:!Plan.paid()};save();await vsListen()});
const vsJoin=c=>vsRun(async()=>{const{fs,db}=await vsDb(),r=fs.doc(db,'rooms',c);await fs.runTransaction(db,async t=>{const d=await t.get(r);if(!d.exists()||d.data().k!=='f')throw'none';const R=d.data();if(R.h.uid===Cloud.user.uid)throw'mine';if(R.g&&R.g.uid!==Cloud.user.uid)throw'full';if(R.at&&R.at.toMillis&&Date.now()-R.at.toMillis()>108e5)throw'none';if(!R.g)t.update(r,{g:vsMe()})});S.vs={c,s:'g',k:'f',gid:null,free:!Plan.paid()};save();await vsListen()});
function vsStart(){
  const V=vsView();if(!V||!V.op||S.vs.gid)return;if(!Plan.paid()&&plDone()){planAsk('play');return}const z=DB.games[0];if(z&&!over(z)&&z.f.some(F=>F.length)&&Date.now()-z.u<216e5&&!confirm('いま途中のゲームは、そこで終わりになります。対戦を始めますか？'))return;
  if(S.count==='off'){S.count='on';toast('対戦のため、投球をスコアに入れる設定にしました',3000)}const g=newGame();g.vs=S.vs.c;DB.games.unshift(g);S.vs.gid=g.id;save();saveDB();vsTick();goCam()}
/* カメラが測れなかった1投を、手で入れる（相手にも「手入力」と出る） */
function vsAdd(){const g=vsMine(),c=g&&cursor(g);if(!c)return;vsHand=true;sheet(g,c.i,c.n)}
/* ---------- 画面 ---------- */
function vsDraw(){vsBar();if(ST.v==='vs'&&!OVL.length&&!(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#vsList form')))paintVs()}
function vsBar(){
  const b=$('vsBar'),V=vsView();if(MQ||V&&V.op&&!S.vs.gid&&!S.vs.res){b.hidden=false;b.replaceChildren(el('span','vsq',MQ?`相手をさがしています… ${mqT()}`:`${V.op.n}さんとの対戦を始められます ›`));return}b.hidden=!(V&&S.vs.gid&&V.op);if(b.hidden)return;const n=g=>{const c=cursor(g);return c?`${c.i+1}F`:'終了'};
  b.replaceChildren(el('span','','あなた'),el('b','',V.mt),el('em','',V.g?n(V.g):'終了'),el('i','','対'),el('b','',V.og&&V.og.r?V.ot:'－'),el('em','',V.og&&V.og.r?n(V.og):'まだ'),el('span','',V.op.n));b.setAttribute('aria-label',`対戦 あなた${V.mt} ${V.op.n}さん${V.ot}`)}
function vsCard(p,t,h,sub,win){
  const c=el('div','vsc'+(win?' win':''));banOn(c,p.bn);const d=el('div');d.append(el('b','',p.n),el('span','',p.tt[1]));if(p.lv)d.append(el('span','vlv',p.lv));c.append(iconEl(p.ic),d);const z=el('div','bz3');for(const b of p.bz)z.append(medal(b,true));if(p.bz.length)c.append(z);c.append(el('strong','',t));c.append(el('small','',[h?`ハンデ ＋${h}`:'',sub].filter(Boolean).join('・')));return c}
function vsTable(g){const w=el('div','vst'),U=sums(g);g.f.forEach((F,i)=>{const c=el('div');c.append(el('i','',i+1),el('s',F.some(b=>b.q||b.u)?'q':F[0]&&!F[0].l?'x':'',F.map((_,n)=>mark(F,n)).join(' ')||'\u00a0'),el('b','',U[i]==null?'\u00a0':U[i]));w.append(c)});return w}
const vsList=()=>Object.keys(DB.vl||{}).sort().reverse().map(k=>({t:+k,...DB.vl[k]}));
function paintVs(){
  const L=$('vsList'),y=L.scrollTop,A=[el('h2','','対戦')],bt=(t,f,c='sub')=>{const b=el('button',c,t);b.onclick=f;A.push(b);return b},err=()=>{if(vsErr){const e=el('p','err',vsErr);e.setAttribute('role','alert');A.push(e)}};
  if(!Cloud.user){A.push(el('p','','別々のボウリング場にいても、1対1で対戦できます。'),el('p','note','対戦には、ログインが必要です。'));bt(Cloud.ready||!Cloud.was()?'ログインする':'つないでいます…',()=>goProf('ac'),'big');if(Cloud.was()&&!Cloud.ready)Cloud.load().then(()=>{if(ST.v==='vs')paintVs()});err();L.replaceChildren(...A);return}
  if(S.vs&&S.vs.res)vsPaintRes(A,bt);
  else if(S.vs){
    const V=vsView();if(!V){A.push(el('p','note',vsErr?'':'部屋につないでいます…'));err();if(vsErr||!vsUn)bt('もう一度つなぐ',()=>vsRun(vsListen),'big');bt('部屋を出る',vsLeave);L.replaceChildren(...A);return}
    if(!V.op){const c=el('div','card vcd');c.append(el('small','','合言葉'),el('b','',S.vs.c.replace(/(\d{3})(\d{3})/,'$1 $2')),el('p','','友だちに伝えてください。相手が入ると、ここに出ます。'));A.push(c);
      if(navigator.share)bt('合言葉を送る',()=>navigator.share({text:`STRIKONで対戦しよう！合言葉：${S.vs.c}`,url:`${location.origin}${location.pathname}?vs=${S.vs.c}`}).catch(()=>{}),'big');err();bt('部屋を消す',vsLeave)}
    else{const w=el('div','vsw'),st=(g,d)=>!g||g.r===false?'まだ始めていません':d?'終了':(c=>c?`${c.i+1}フレーム目`:'「？」を確かめています')(cursor(g));w.append(vsCard(V.me,V.g?V.mt:'－',V.ha,st(V.g,V.md)),el('i','vsx','対'),vsCard(V.op,V.og&&V.og.r?V.ot:'－',V.hb,st(V.og,V.od)));A.push(w);err();
      const q=V.g&&V.g.f.flatMap((F,i)=>F.map((b,n)=>({b,i,n}))).find(x=>x.b.q||x.b.u);
      if(!V.g){bt('始める',vsStart,'big');A.push(el('p','note',`自分のペースで10フレーム投げます。スコアは、カメラで投げた球だけです。直せるのは「？」とガターだけで、直した時の写真は相手にも出ます。${S.vs.k==='f'&&vsR.hcp?V.me.av==null||V.op.av==null?'ハンデは、2人とも3ゲーム以上の記録がある時に付きます。':`ハンデは、最近の平均（あなた ${V.me.av}・相手 ${V.op.av}）から付けました。`:''}${S.vs.free?'無料版では、この対戦は記録に残りません。きょうの1ゲームに数えます。':''}`))}
      else{if(q){const c=el('div','card mob1');c.append(el('b','','「？」の球があります'),el('p','','残ったピンを決めると、スコアが決まります。'));A.push(c);bt(`${q.i+1}フレームを確かめる`,()=>sheet(V.g,q.i,q.n),'big')}else if(!V.md)bt('投げる（カメラ）',goCam,'big');else A.push(el('p','plt','投げ終わりました。相手が終わるのを待っています。'))}
      if(V.g)A.push(el('p','lab','あなた'),vsTable(V.g));if(V.og&&V.og.r)A.push(el('p','lab',`${V.op.n}さん`),vsTable(V.og));
      let P=null;try{P=JSON.parse(V.pic||'null')}catch(e){}if(P&&typeof P.d==='string'&&P.d.length<40000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(P.d)){const c=el('div','card'),m=el('img','vpic');m.src=P.d;m.alt='相手のピンの写真';c.append(el('p','note',`${V.op.n}さんが、${(P.i|0)+1}フレーム${(P.n|0)+1}投目を直した時の写真`),m);A.push(c)}
      const hn=x=>x?x.f.flat().filter(b=>b.h).length:0,a=hn(V.g),b=hn(V.og);if(a||b)A.push(el('p','note',`手で入れた球：あなた ${a}・${V.op.n}さん ${b}`));
      if(V.g&&!V.md&&!q)bt('カメラが測れなかった1投を入れる',vsAdd);
      if(V.g&&V.og&&V.og.t&&Date.now()-V.og.t>9e5&&!V.od){A.push(el('p','note','相手から、15分以上反応がありません。'));bt('引き分けなしで終わる（記録しない）',()=>{if(confirm('この対戦を、勝ち負けなしで終わりますか？')){vsQuitLocal();paintVs()}})}
      bt('対戦をやめる',vsLeave)}}
  else{
    vsLobby(A,bt);if(MQ){err();L.replaceChildren(...A);return}A.push(el('h2','','フレンド対戦'),el('p','note','合言葉で、友だちと1対1で対戦します。別々のボウリング場でもできます。'));err();
    A.push(el('p','lab','ハンデ（部屋を作る人が決めます）'),segOf([['on','あり'],['off','なし']],S.vh==='off'?'off':'on',v=>{S.vh=v;save();paintVs()},'ハンデ'));bt(vsBusy?'つないでいます…':'部屋を作る',()=>Plan.paid()?vsMake():planAsk('vs'),'big').disabled=vsBusy;
    const f=el('form','vsj'),l=el('label','','合言葉（6けた）'),i=el('input'),b=el('button','sub','入る');i.inputMode='numeric';i.maxLength=7;i.autocomplete='off';i.value=ST.c||'';l.append(i);f.append(l,b);b.disabled=vsBusy;f.onsubmit=e=>{e.preventDefault();const c=i.value.normalize('NFKC').replace(/\D/g,'');if(c.length!==6){toast('6けたの数字を入れてください');return}if(!Plan.paid()&&plDone()){planAsk('play');return}i.blur();vsJoin(c)};A.push(f);if(!Plan.paid())A.push(el('p','note','無料版では、部屋を作れません。友だちの部屋には入れます（1日1ゲームに数え、記録には残りません）。'));
    const R=vsList();if(R.length){const w=R.filter(x=>x.r==='w').length,l=R.filter(x=>x.r==='l').length;A.push(el('h2','','対戦の記録'),el('p','note',`${w}勝${l}敗${R.length-w-l?`${R.length-w-l}分け`:''}`));for(const x of R.slice(0,30)){const d=el('div','item vsi '+x.r);d.append(iconEl(ICONS.find(i=>i[0]===x.ic)||ICONS[0]),el('b','',x.r==='w'?'勝ち':x.r==='l'?'負け':'分け'),el('span','',`${x.m} − ${x.o}　${x.n}さん`),el('small','',when(x.t).split(' ')[0]));A.push(d)}}}
  L.replaceChildren(...A);L.scrollTop=y}
function vsPaintRes(A,bt){
  const r=S.vs.res,g=x=>({f:x}),op=vsP(r.op),c=el('div','card vcd '+r.r);c.append(el('small','',`${op.n}さんとの対戦`),el('b','',r.r==='w'?'勝ち！':r.r==='l'?'負け':r.r==='n'?'勝負なし':'引き分け'),el('p','',r.out?'相手が、途中でやめました。':`${r.mt} − ${r.ot}${r.ha||r.hb?`（ハンデ あなた＋${r.ha}・相手＋${r.hb}）`:''}`));if(r.dr)c.append(el('p','note',r.dr));A.push(c);
  if(r.f.length&&r.f.some(F=>F.length))A.push(el('p','lab','あなた'),vsTable(g(r.f)));if(r.of.length&&r.of.some(F=>F.length))A.push(el('p','lab',`${op.n}さん`),vsTable(g(r.of)));if(r.free)A.push(el('p','note','無料版なので、この対戦は記録に残していません。'));bt('終わる',vsLeave,'big');vsBlock(A,bt)}
/* 開き直した時に、続きからつなぐ */
function vsBoot(){const m=/[?&]vs=(\d{6})\b/.exec(location.search);if(m){history.replaceState(history.state,'',location.pathname);if(!S.vs)go('vs',{c:m[1]})}if(S.vs&&!S.vs.res&&Cloud.was())setTimeout(()=>Cloud.load().then(()=>{if(Cloud.user&&S.vs)vsRun(vsListen)}),900)}

/* ---------- だれかと対戦 ----------
   待ち合わせ（queue/自分の番号）に、強さと時刻を書いて待つ。近い強さの人がいたら、部屋を作って、2人分に部屋の名前を書く */
let MQ=null;
const vsRt=()=>{const a=vsAv();return a==null?null:+(a+(num(S.va,-30,30)?S.va:0)).toFixed(1)},mqW=()=>MQ?20+20*Math.floor((Date.now()-MQ.t0)/6e4):20;
function mqEnd(){if(!MQ)return;const q=MQ;MQ=null;clearInterval(q.k1);clearInterval(q.k2);clearInterval(q.k3);if(q.un)q.un();if(vsF&&Cloud.user)vsF.fs.deleteDoc(vsF.fs.doc(vsF.db,'queue',q.uid)).catch(()=>{});vsDraw()}
async function mqFound(c){const m=MQ&&MQ.mk===c;mqEnd();if(S.vs)return;S.vs={c,s:m?'h':'g',k:'m',gid:null,free:false};save();await vsListen();se('result');toast(state==='rec'?'対戦相手が見つかりました！「終了」を押してください':'対戦相手が見つかりました！',4500);if(state!=='rec'&&!OVL.length&&ST.v!=='cam'&&ST.v!=='vs')go('vs')}
const mqStart=()=>vsRun(async()=>{
  const{fs,db}=await vsDb(),uid=Cloud.user.uid,r=vsRt();if(r==null||S.vs||MQ)return;const me=fs.doc(db,'queue',uid);await fs.setDoc(me,{p:vsMe(),r,t:fs.serverTimestamp(),room:null});
  const q=MQ={uid,t0:Date.now(),mk:''};q.un=fs.onSnapshot(me,d=>{if(MQ===q&&d.exists()&&d.data().room)mqFound(d.data().room).catch(e=>{vsErr=vsMsg(e);vsDraw()})},e=>{vsErr=vsMsg(e);mqEnd()});
  const find=async()=>{if(MQ!==q||q.busy||!navigator.onLine)return;q.busy=true;try{
      const L=[];(await fs.getDocs(fs.query(fs.collection(db,'queue'),fs.where('t','>',fs.Timestamp.fromMillis(Date.now()-6e4)),fs.limit(30)))).forEach(d=>{const v=d.data();if(d.id!==uid&&!v.room&&num(v.r,0,340)&&Math.abs(v.r-r)<=mqW()&&!(S.bl||[]).includes(d.id))L.push([Math.abs(v.r-r),d.id])});L.sort((a,b)=>a[0]-b[0]);
      for(const[,id]of L.slice(0,3)){if(MQ!==q)break;const c='m'+Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>(x%36).toString(36)).join(''),ot=fs.doc(db,'queue',id);q.mk=c;
        try{await fs.runTransaction(db,async t=>{const a=await t.get(me),b=await t.get(ot);if(!a.exists()||!b.exists()||a.data().room||b.data().room)throw'skip';t.set(fs.doc(db,'rooms',c),{...vsNew('m',a.data().p,b.data().p),hcp:false});t.update(ot,{room:c});t.update(me,{room:c})});break}catch(e){q.mk='';if(e!=='skip'&&/permission/.test(e&&e.code||''))throw e}}
    }catch(e){vsErr=vsMsg(e)}q.busy=false};
  q.k1=setInterval(find,8000);q.k2=setInterval(()=>{if(MQ===q)fs.updateDoc(me,{t:fs.serverTimestamp()}).catch(()=>{})},25000);q.k3=setInterval(()=>{if(MQ!==q)return;if(Date.now()-q.t0>3e5){mqEnd();toast('近い強さの相手が見つかりませんでした。時間を変えて、試してください',4500)}else{vsBar();const e=$('mqT');if(e)e.textContent=mqT()}},1000);find()});
const mqT=()=>{const s=Math.floor((Date.now()-MQ.t0)/1000);return`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`};
function vsLobby(A,bt){
  A.push(el('h2','','だれかと対戦'));const r=vsRt();
  if(MQ){const c=el('div','card vcd'),t=el('b','',mqT());t.id='mqT';c.append(el('small','','相手をさがしています'),t,el('p','',`強さ ${r} の近く（±${mqW()}）。1分ごとに広げて、5分でやめます。`));A.push(c);bt('待つ間に投げる（カメラ）',goCam,'big');bt('さがすのをやめる',mqEnd);return}
  A.push(el('p','note','いま投げている人の中から、強さの近い人と1対1で対戦します。ハンデはありません。'));
  if(r==null){const n=camGames().length;A.push(el('p','',`カメラで3ゲーム記録すると、使えます（いま${Math.min(3,n)}/3）。`));return}
  A.push(el('p','lab',`あなたの強さ ${r}`),el('p','note','最近10ゲームの平均から始まり、勝ち負けで少しずつ変わります。'));bt(vsBusy?'つないでいます…':'相手をさがす',()=>Plan.paid()?mqStart():planAsk('vsm'),'big').disabled=vsBusy}
/* だれかと対戦した後、強さを動かす。強い人に勝つほど、大きく上がる */
function vsRate(r,V,k){if(k!=='m'||r==='n'||V.me.rt==null||V.op.rt==null)return;const a=vsRt()??V.me.rt,e=1/(1+Math.pow(10,(V.op.rt-V.me.rt)/60)),d=8*((r==='w'?1:r==='d'?.5:0)-e);S.va=+Math.max(-30,Math.min(30,(num(S.va,-30,30)?S.va:0)+d)).toFixed(1);S.vs.res.dr=`強さ ${d>=0?'＋':'−'}${Math.abs(d).toFixed(1)}`}
function vsBlock(A,bt){const r=S.vs.res,u=r.op.uid;if(r.k!=='m'||!u||u.length>128)return;const on=(S.bl||[]).includes(u);bt(on?'この人とは、もう当たりません':'この人とは、もう当たらないようにする',()=>{if(on)return;S.bl=[...(S.bl||[]),u].slice(-100);save();paintVs()}).disabled=on}
