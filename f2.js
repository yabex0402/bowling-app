'use strict';
/* ---------- 対面対戦：1台のスマホで、2人が交代で投げる ----------
   S.f2＝いまの対戦 {id, n:相手の名前, hd:相手の手, cur:'a'自分/'b'相手, gid:自分のゲーム, g:相手のゲーム, ids:相手の投球}
   相手の投球は v＝2 を付けて残し、自分の成績・バッジ・ボールの提案には入れない。終わった試合は DB.f2 に残す */
const f2On=()=>!!(S.f2&&S.f2.gid),f2B=()=>f2On()&&S.f2.cur==='b',f2A=()=>f2On()?DB.games.find(g=>g.id===S.f2.gid)||null:null,f2Bad=g=>!g||!over(g)||g.f.some(F=>F.some(b=>b.q||b.u));
/* いま投げる人のゲーム */
const curGame=()=>f2B()?S.f2.g:f2On()?f2A():DB.games[0];
const f2Card=x=>({uid:'',n:x.n,ic:ICONS[1],tt:['','対面の相手'],bn:BANS[6],bz:[],av:null,rt:null,lv:'',rk:null,sy:'',ct:'',pf:0});
const f2Me=()=>({uid:'',n:myName()||'あなた',ic:myPick('ic'),tt:myPick('tt'),bn:myPick('bn'),bz:myBadges(),av:vsAv(),rt:null,lv:lvTxt(),rk:rkNow(),sy:(STY.find(x=>x[0]===S.sy)||[])[1]||'',ct:ctOk(S.ct),pf:pfOk(ctOk(S.ct),S.pf)});
function f2View(){const g=f2A();if(!g){return null}const b=S.f2.g;return{me:f2Me(),op:f2Card(S.f2),g,og:{f:b.f,r:1,l:vsLast1(b),e:0},mt:total(g),ot:total(b),md:over(g),od:over(b)}}
function f2Start(n,hd){
  const z=DB.games[0];if(z&&!over(z)&&z.f.some(F=>F.length)&&Date.now()-z.u<216e5&&!confirm('いま途中のゲームは、そこで終わりになります。対戦を始めますか？'))return;
  viShow(f2Me(),f2Card({n}),'始める',()=>{const g=newGame(),id='f2-'+Date.now().toString(36);g.vs=id;DB.games.unshift(g);S.count='on';S.mode='auto';S.ppl={n:1,t:Date.now()};S.f2={id,n,hd,cur:'a',gid:g.id,g:newGame(),ids:[]};S.fn=n;S.fh=hd;save();saveDB();TN=null;setTimeout(()=>goCam(1),60)})}
/* 1投の結果が決まった後：フレームが終わったら交代 */
function f2After(id){
  if(!f2On())return;const h=findBall(id);if(h&&!need(h.g.f[h.i],h.i)){const b=h.g===S.f2.g,o=b?f2A():S.f2.g;if(o&&!over(o)&&(S.f2.cur==='b')===b){S.f2.cur=b?'a':'b';setTimeout(()=>{se('stop');say(`次は、${S.f2&&S.f2.cur==='b'?S.f2.n:myName()||'あなた'}さんです`,900);f2Paint()},1200)}}save(1);f2End();f2Paint();btPaint()}
function f2End(){
  if(!f2On())return;const a=f2A(),b=S.f2.g;if(!a){S.f2=null;save();return}if(f2Bad(a)||f2Bad(b))return;const m=total(a),o=total(b),r=m>o?'w':m<o?'l':'d',rec={id:S.f2.id,t:a.t,n:S.f2.n,hd:S.f2.hd,g:a.id,m,o,r,f:b.f.map(F=>F.map(x=>({l:x.l,...(x.g?{g:true}:{}),...(x.h?{h:1}:{})}))),ids:S.f2.ids.slice(0,30)};
  DB.f2=[rec,...(DB.f2||[])].slice(0,100);const n=S.f2.n;S.f2=null;save();saveDB();btPaint();f2Paint();checkBadges(true,2600);
  const e=el('div'),d=el('div');e.id='mfx';e.className='vfx '+(r==='l'?'w':r);e.setAttribute('role','status');d.append(el('span','','対面対戦'),el('b','',r==='d'?'引き分け':`${r==='w'?myName()||'あなた':n}の勝ち！`),el('p','',`${m} − ${o}`));d.querySelector('b').style.fontSize='34px';e.append(d);const f=()=>{if(!e.isConnected)return;e.remove();if(state==='rec')stopRec();go('vs',{f2:rec.id})};e.onclick=f;document.body.append(e);se('strike');setTimeout(f,4600)}
function f2Quit(){if(!confirm('対面対戦をやめますか？相手の記録は消えます。あなたのスコアは残ります。'))return;const I=new Set(S.f2.ids);DB.shots=DB.shots.filter(s=>!I.has(s.id));refresh();S.f2=null;save();saveDB();f2Paint();btPaint();paintVs()}
/* 投げる人を選ぶ、2つの大きなボタン */
function f2Paint(){
  const B=$('turn2'),on=f2On()&&ST.v==='cam'&&(state==='rec'||state==='ready'||state==='done')&&clip.hidden;B.hidden=!on;if(!on)return;
  const mk=(k,n,g)=>{const b=el('button',S.f2.cur===k?'on':''),d=over(g),c=cursor(g);b.append(el('b','',n),el('span','',d?'投げ終わりました':S.f2.cur===k?`の番（${c.i+1}フレーム）`:'に替える'));b.disabled=d;b.setAttribute('aria-pressed',S.f2.cur===k);b.onclick=()=>{if(S.f2.cur===k)return;S.f2.cur=k;save(1);se('tap');f2Paint();btPaint()};return b};const a=f2A();if(!a)return;B.replaceChildren(mk('a',myName()||'あなた',a),mk('b',S.f2.n,S.f2.g))}
/* 対戦の画面に出す部分 */
function f2Lobby(A,bt){
  A.push(el('h2','','対面対戦'),el('p','note','このスマホ1台で、同じレーンの2人が交代で投げます。2人とも、ラインや球速を測れます。相手のログインはいりません。'));
  const f=el('form'),l=el('label','','相手の名前'),i=el('input'),sg=el('div'),b=el('button','big','始める');let hd=S.fh==='left'?'left':'right';i.maxLength=12;i.autocomplete='off';i.value=S.fn||'';l.append(i);const p=()=>sg.replaceChildren(segOf([['right','右投げ'],['left','左投げ']],hd,v=>{hd=v;p()},'相手の投げる手'));sg.onclick=e=>e.preventDefault();p();f.append(l,sg,b);
  f.onsubmit=e=>{e.preventDefault();const n=[...i.value.trim()].slice(0,12).join('');if(!n){toast('相手の名前を入れてください');return}const w=nameBad(n);if(w){toast(w,3500);return}if(!Plan.paid()&&plDone()){planAsk('play');return}i.blur();f2Start(n,hd)};A.push(f)}
function f2Now(A,bt){
  const V=f2View();if(!V){S.f2=null;save();return false}const w=el('div','vsw'),st=(g,d)=>d?'終了':(c=>c?`${c.i+1}フレーム目`:'「？」を確かめています')(cursor(g));A.push(el('h2','','対面対戦'));w.append(vsCard(V.me,V.mt,0,st(V.g,V.md)),el('i','vsx','対'),vsCard(V.op,V.ot,0,st(S.f2.g,V.od)));A.push(w);
  const q=[[V.g,V.me.n],[S.f2.g,V.op.n]].map(([g,n])=>{const x=g.f.flatMap((F,i)=>F.map((b,k)=>({b,i,k}))).find(x=>x.b.q||x.b.u);return x&&{...x,g,n}}).find(Boolean);if(q&&V.md&&V.od||q&&!(V.md&&V.od)){const c=el('div','card mob1');c.append(el('b','',`${q.n}さんに「？」の球があります`),el('p','','残ったピンを決めてください。'));A.push(c);bt(`${q.i+1}フレームを確かめる`,()=>sheet(q.g,q.i,q.k),'big')}
  if(!(V.md&&V.od))bt('投げる（カメラ）',()=>goCam(1),q?'sub':'big');A.push(el('p','lab',V.me.n),vsTable(V.g),el('p','lab',`${V.op.n}さん`),vsTable(S.f2.g));
  bt('カメラが測れなかった1投を入れる',()=>{const g=curGame(),c=g&&cursor(g);if(c)sheet(g,c.i,c.n);else toast('投げ終わっています')});bt('対面対戦をやめる',f2Quit);return true}
/* 1試合のくわしい記録 */
function f2Detail(A,bt,r){
  const g=DB.games.find(x=>x.id===r.g),me=myName()||'あなた',c=el('div','card vcd '+r.r);c.append(el('small','',`${when(r.t)}・対面対戦`),el('b','',r.r==='d'?'引き分け':r.r==='w'?'勝ち！':'負け'),el('p','',`${me} ${r.m} − ${r.o} ${r.n}`));A.push(backBtn(),c);if(g)A.push(el('p','lab',me),vsTable(g));A.push(el('p','lab',`${r.n}さん`),vsTable({f:r.f}));
  const S1=r.ids.map(byId).filter(Boolean),M=S1.filter(s=>s.impact&&!s.gt),P=S1.filter(s=>judge(s)),av=(L,f,d,u)=>L.length?(L.reduce((a,s)=>a+f(s),0)/L.length).toFixed(d)+u:'－',T=el('table','rows'),A1=g?g.f.flat().map(b=>byId(b.id)).filter(Boolean):[],M1=A1.filter(s=>s.impact&&!s.gt),P1=A1.filter(s=>judge(s)),h=el('tr');h.append(el('th','',''),el('td','',me),el('td','',r.n));T.append(h);
  for(const[t,a,b]of[['平均の球速',av(M1,s=>s.speed,1,'km/h'),av(M,s=>s.speed,1,'km/h')],['平均のRPM',av(M1.filter(s=>s.rpm),s=>s.rpm,0,''),av(M.filter(s=>s.rpm),s=>s.rpm,0,'')],['ポケット',`${P1.filter(PK).length}/${P1.length}`,`${P.filter(PK).length}/${P.length}`]]){const e=el('tr');e.append(el('th','',t),el('td','',a),el('td','',b));T.append(e)}const d=el('div','card');d.append(T);A.push(d);A.push(shBtn('結果をシェア',()=>shSheet('vs','ボウリングで対面対戦をしました！',(q,hh)=>shVs({t:'対面対戦',r:r.r,m:r.m,o:r.o,f:g?g.f:null,of:r.f,n:r.n},q,hh),true)));
  if(S1.length){A.push(el('h2','',`${r.n}さんの投球`),el('p','note','あなたの成績には入っていません。押すと、ラインを見られます。'));for(const s of S1.slice().reverse()){const w=el('div','item'),b=el('button'),j=judge(s);b.append(el('b','',s.impact?`${Math.round(s.speed)} km/h`:'－ km/h'),el('span','',`${s.pd==null?'':s.pd+'本・'}${j?j.t:'判定なし'}`));b.onclick=()=>go('top',{ids:[s.id]});w.append(b);A.push(w)}}}
const f2Clean=L=>(Array.isArray(L)?L:[]).filter(r=>r&&/^f2-[\w]{4,20}$/.test(r.id)&&num(r.t,1e12,1e14)&&num(r.m,0,300)&&num(r.o,0,300)&&/^[wld]$/.test(r.r)&&Array.isArray(r.f)&&r.f.length===10&&r.f.every(F=>Array.isArray(F)&&F.length<4&&F.every(b=>b&&num(b.l,0,1023)&&b.l%1===0))).slice(0,100).map(r=>({id:r.id,t:r.t,n:txt(r.n,24),hd:r.hd==='left'?'left':'right',g:txt(r.g,40),m:r.m,o:r.o,r:r.r,f:r.f.map(F=>F.map(b=>({l:b.l,...(b.g?{g:true}:{}),...(b.h?{h:1}:{})}))),ids:(Array.isArray(r.ids)?r.ids:[]).slice(0,30).map(x=>txt(x,40))}));
