'use strict';
/* ---------- 経験値とレベル（有料版） ----------
   経験値は、日ごとに、その日の記録から計算して残す（DB.xp）。もう一度計算しても二重にはならず、前に投げた分もさかのぼって入る。
   無料版の間は増えないだけで、レベルは残る。100まで行くと★が付いて、また1から */
const XPV={shot:10,pk:5,x:5,game:30,vs:50,win:50,bd:100,pr:50,ms:30},lvNeed=l=>300+40*l,LVR=(()=>{let s=0;for(let l=1;l<=100;l++)s+=lvNeed(l);return s})();
function xpSync(){
  if(!Plan.paid())return;const D={},add=(t,n)=>{const k=dk(t);D[k]=(D[k]||0)+n};
  for(const s of DB.shots){if(s.v||s.o)continue;add(s.t,XPV.shot);const j=judge(s);if(j&&j.k==='pocket')add(s.t,XPV.pk);if(s.pd===10&&!s.pq)add(s.t,XPV.x)}
  for(const d of camGames())add(d.t,XPV.game);for(const k in DB.vl||{})add(+k,XPV.vs+(DB.vl[k].r==='w'?XPV.win:0));for(const k in DB.bd||{})if(DB.bd[k]>1e12)add(DB.bd[k],XPV.bd);for(const k in S.prc||{})if(S.prc[k]>1e12)add(S.prc[k],XPV.pr);if(msAll())D.ms=msAll()*XPV.ms;
  const X=DB.xp=DB.xp||{};let c=false;for(const k in D)if(!(X[k]>=D[k])){X[k]=D[k];c=true}if(c)saveDB()}
const xpAll=()=>Object.values(DB.xp||{}).reduce((a,b)=>a+b,0);
function lvNow(){let x=xpAll();const star=Math.min(99,Math.floor(x/LVR));x-=star*LVR;let l=1;while(l<100&&x>=lvNeed(l)){x-=lvNeed(l);l++}return{star,l,x,n:lvNeed(l),all:star*100+l}}
const lvTxt=()=>{if(!xpAll())return'';const L=lvNow();return`${L.star?`★${L.star} `:''}Lv.${L.l}`};
/* レベルでも手に入る物。むずかしい条件（300点・★全部など）の物は、レベルでは手に入らない */
const LVU=(()=>{const no=new Set(['g300','g250','x500','x9','m72','ms72','d365','b40','w100','tst']),P=new Map();for(const L of[ICONS,BANS,TITLES]){const A=L.filter(x=>x[3]);A.forEach((x,i)=>{const p=i/A.length;if(!no.has(x[3]))P.set(x[3],Math.max(P.get(x[3])||0,p))})}const K=[...P].sort((a,b)=>a[1]-b[1]).map(x=>x[0]);return Object.fromEntries(K.map((k,i)=>[k,Math.round(3+i*92/(K.length-1))]))})();
const lvHas=c=>{const n=LVU[c];if(!n||!xpAll())return false;const L=lvNow();return L.star>0||L.l>=n},hasI=c=>hasC(c)||lvHas(c);
/* プロフィールに出す、レベルの箱 */
function lvBox(){
  if(!Plan.paid()&&!xpAll())return lockBox('lv');xpSync();const L=lvNow(),c=el('div','card lvb'),h=el('div','gh'),b=el('div','lvg'),i=el('i'),nx=Object.entries(LVU).filter(([k,n])=>!L.star&&n>L.l&&!hasC(k)).sort((a,b)=>a[1]-b[1])[0];
  h.append(el('b','',lvTxt()||'Lv.1'),el('span','',`${L.l<100?'次まで':'★まで'} あと ${(L.n-L.x).toLocaleString('ja-JP')}`));i.style.width=`${Math.min(100,L.x/L.n*100)}%`;b.append(i);c.append(h,b);
  if(nx){const it=[...ICONS,...BANS,...TITLES].filter(x=>x[3]===nx[0]).map(x=>`「${x[1]}」`).slice(0,2).join('');c.append(el('p','note',`レベル${nx[1]}で、${it}が手に入ります。`))}
  const d=el('details'),s=el('summary','','経験値のもらい方');d.append(s,el('p','note',`カメラで1投 ${XPV.shot}、ポケット ＋${XPV.pk}、ストライク ＋${XPV.x}、1ゲーム ${XPV.game}、対戦 ${XPV.vs}（勝つと ＋${XPV.win}）、バッジ ${XPV.bd}、練習メニュー ${XPV.pr}、ミッションの★ ${XPV.ms}。${Plan.paid()?'':'無料版の間は増えません。'}`));c.append(d);return c}
/* 上がった時のお知らせ（ホームで出す） */
function lvCheck(){
  xpSync();if(!xpAll())return;{const t=document.querySelector('.pcL .lvt');if(ST.v==='home'&&!OVL.length&&(!t||t.textContent!==lvTxt()))paintHome()}const L=lvNow(),o=num(S.lvs,1,1e5)?S.lvs:0;if(L.all<=o)return;S.lvs=L.all;save();if($('mfx')||$('bfx')||OVL.length)return;const G=o?[...ICONS,...BANS,...TITLES].filter(x=>LVU[x[3]]>(o%100||100)&&LVU[x[3]]<=L.l&&!hasC(x[3])):[];
  const e=el('div'),d=el('div');e.id='mfx';e.setAttribute('role','status');d.append(el('span','',o?'レベルアップ！':'今までの分も入れて'),el('b','',lvTxt()),el('p','',o?G.length?`「${G[0][1]}」${G.length>1?`など${G.length}個`:''}が手に入りました`:'この調子です！':'からスタート！'));e.append(d);e.onclick=()=>e.remove();document.body.append(e);se('badge');setTimeout(()=>e.remove(),4200)}
