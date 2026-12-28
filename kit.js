'use strict';
/* ---------- 記録の整理 ----------
   スコアはずっと残す。投球のくわしい記録（ライン・球速など）は、新しい50ゲーム分まで。
   それより前のゲームは、まとめの数字（g.m）だけを残す。同じ記録からは同じ結果になるので、スマホを2台使っても数は二重にならない */
const KEEPG=50,KEEPS=1500;
const isCam=g=>g.f.some(F=>F.some(b=>b.id));
/* まとめ：n＝1投目の数 k＝ポケット j＝ぴったり s/c＝球速の合計と数 x＝最高球速 r/q＝回転数の合計と数 a/e＝入射角 */
function gSum(g,M){
  const L=[];for(const F of g.f)F.forEach((b,n)=>{const s=b.id&&M.get(b.id);if(s&&fresh(F,n))L.push(s)});const m={n:0,k:0,j:0,s:0,c:0,x:0,r:0,q:0,a:0,e:0};
  for(const s of L){const J=judge(s);if(J){m.n++;if(J.k==='pocket')m.k++;if(J.n===17||J.n===18)m.j++}if(s.impact&&!s.gt){m.s+=s.speed;m.c++;m.x=Math.max(m.x,s.speed)}if(s.rpm>0){m.r+=s.rpm;m.q++}const a=s.gt?null:angle(s);if(a!=null){m.a+=a;m.e++}}
  m.s=+m.s.toFixed(1);m.a=+m.a.toFixed(1);return m}
function prune(){
  const C=DB.games.filter(isCam);let cut=C.length>KEEPG?C[KEEPG-1].t:0;if(DB.shots.length>KEEPS)cut=Math.max(cut,DB.shots[KEEPS-1].t);if(!cut||!DB.shots.length||DB.shots.at(-1).t>=cut)return false;
  const M=new Map(DB.shots.map(s=>[s.id,s]));
  for(const g of C)if(g.t<cut&&!g.m){g.m=gSum(g,M);for(const F of g.f)for(const b of F){if(b.id)b.id='x';delete b.c}}
  DB.shots=DB.shots.filter(s=>s.t>=cut);DB.ct=Math.max(DB.ct||0,cut);return true}
const cleanM=m=>{if(!m||typeof m!=='object')return null;const o={};for(const k of'nkjscxrqae')o[k]=num(m[k],0,1e5)?m[k]:0;return o};
/* まとめだけになったゲームを合わせる */
const oldM=f=>DB.games.filter(g=>g.m&&(!f||f(g.t))).map(g=>g.m),addM=(L,k)=>L.reduce((a,m)=>a+m[k],0);

/* ---------- 文字の大きさ ---------- */
const FS=[['1','ふつう'],['1.15','大きい'],['1.3','とても大きい']],fsOf=()=>FS.some(x=>x[0]===S.fs)?S.fs:'1';
const fsSet=()=>document.documentElement.style.setProperty('--fs',fsOf());
/* はじめての時に、1回だけ聞く */
function fsAsk(){
  if(S.fs||DB.shots.length||DB.games.length||S.name){if(!S.fs){S.fs='1';save(1)}return}
  const o=el('div'),d=el('div');o.id='sheet';o.className='fsa';d.setAttribute('role','dialog');d.setAttribute('aria-label','文字の大きさ');
  const go=v=>{S.fs=v;save();fsSet();o.remove()};d.append(el('h2','','文字の大きさを選んでください'));for(const[v,t]of FS){const b=el('button','sub',t);b.style.fontSize=`${18*v}px`;b.onclick=()=>go(v);d.append(b)}d.append(el('p','note','あとから「設定」で変えられます。'));o.append(d);document.body.append(o)}

/* ---------- 使い方 ----------
   大きな絵と、短い文 */
const HP=(()=>{const W=(b)=>`<svg viewBox="0 0 320 190" aria-hidden="true">${b}</svg>`,lane='<path d="M118 180 L146 30 H174 L202 180Z" style="fill:color-mix(in srgb,var(--cyan) 22%,var(--panel2));stroke:var(--cyan)" stroke-width="3"/>',pins='<g style="fill:var(--ink)"><circle cx="152" cy="24" r="4"/><circle cx="160" cy="22" r="4"/><circle cx="168" cy="24" r="4"/></g>',ph=(x,y,r=0)=>`<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-13" y="-24" width="26" height="48" rx="5" style="fill:var(--bg);stroke:var(--warn)" stroke-width="3.500"/><circle cx="0" cy="-15" r="3.500" style="fill:var(--warn)"/></g>`,tx=(x,y,t,c='ink',s=15)=>`<text x="${x}" y="${y}" text-anchor="middle" style="fill:var(--${c});font-size:${s}px;font-weight:800">${t}</text>`;
  return[
  ['1. スマホを置く',W(lane+pins+ph(196,150)+'<path d="M196 176v10M196 176l-12 10M196 176l12 10" style="stroke:var(--warn)" stroke-width="3.500"/>'+tx(258,150,'三脚','warn')+tx(258,168,'右投げは右寄り','mute',12)+tx(60,100,'レーン','cyan')),['レーンの後ろに、三脚で立てます。手持ちだと、うまく測れません。','高さは、大人の胸くらいが目安です。','レーンの一番手前から、ピンまで全部映るようにします。']],
  ['2. 線を合わせる',W(lane+pins+'<g style="fill:#fff;stroke:var(--rec)" stroke-width="4"><circle cx="118" cy="176" r="9"/><circle cx="202" cy="176" r="9"/><circle cx="146" cy="32" r="8"/><circle cx="174" cy="32" r="8"/></g>'+tx(262,60,'4つの丸を')+tx(262,80,'板の角に')),['「自動で合わせる」を押すと、だいたい合います。','ずれていたら、丸を指で動かします。','溝（ガター）は入れません。']],
  ['3. 投げる',W(lane+pins+'<path d="M182 178 C190 120 184 80 163 34" fill="none" style="stroke:var(--la)" stroke-width="6" stroke-linecap="round"/><circle cx="185" cy="120" r="12" style="fill:var(--b1);stroke:#fff" stroke-width="2"/>'+tx(258,110,'「開始」を')+tx(258,130,'押して投球')),['「開始」を押してから投げます。結果は、自動で出ます。','設定で「自動」にすると、終了を押すまで続けて測ります。']],
  ['4. 線の見方',W(lane+pins+'<path d="M182 178 C194 120 186 80 163 34" fill="none" style="stroke:var(--la)" stroke-width="5"/><g style="fill:var(--ma,#7ff0ff);stroke:#000" stroke-width="1"><path d="M187 128l-8 14h16z"/><circle cx="189" cy="104" r="7"/></g>'+tx(262,140,'▲ スパット')+tx(262,108,'● 一番外')+tx(262,40,'ピン手前')+tx(64,110,'数字は','mute',13)+tx(64,128,'右はしからの','mute',13)+tx(64,146,'板の枚数','mute',13)),['▲は、スパットを通った板の番号です。','●は、一番外まで行った所です。','左投げの時は、左はしから数えます。']],
  ['5. 残ったピンを直す',W('<g style="fill:none;stroke:var(--mute)" stroke-width="2.500"><circle cx="100" cy="36" r="14"/><circle cx="140" cy="36" r="14"/><circle cx="180" cy="36" r="14"/><circle cx="120" cy="70" r="14"/><circle cx="160" cy="70" r="14"/><circle cx="200" cy="70" r="14"/><circle cx="140" cy="104" r="14"/><circle cx="180" cy="104" r="14"/><circle cx="160" cy="138" r="14"/></g><circle cx="220" cy="36" r="14" fill="#fff" style="stroke:var(--rec)" stroke-width="5"/>'+tx(272,40,'残った')+tx(160,178,'本数の所を押すと直せます','mute',14)),['「？」が付いたら、アプリに自信がない時です。','写真とピンの図が出るので、似ている図を押します。']],
  ['6. ほかの人と投げる時',W('<rect x="60" y="30" width="200" height="86" rx="20" style="fill:#12a35f;stroke:#fff" stroke-width="4"/>'+'<text x="160" y="82" text-anchor="middle" style="fill:#fff;font-size:26px;font-weight:900">いまから投げる</text>'+tx(160,150,'自分の番の前に押す','ink',17)+tx(160,174,'1フレーム終わると、自動で休み','mute',14)),['始める時に「このレーンは何人？」と聞きます。2人以上なら、このボタンが出ます。','休みの間に投げた人の球は、記録に入りません。']],
  ['7. オイル表を使う',W('<rect x="30" y="20" width="76" height="140" rx="6" style="fill:#f3d08a;stroke:var(--mute)" stroke-width="2"/><path d="M30 60h76v100h-76z" fill="#8f9bff"/><path d="M48 76h40v84h-40z" fill="#1a1fb8"/><path d="M122 90h50M158 76l14 14-14 14" fill="none" style="stroke:var(--warn)" stroke-width="5"/><rect x="190" y="20" width="76" height="140" rx="6" style="fill:var(--panel2);stroke:var(--cyan)" stroke-width="3"/><path d="M204 70h48v90h-48z" style="fill:var(--blue);opacity:.7"/>'+tx(68,180,'写真','mute',14)+tx(228,180,'アプリの図','mute',14)),['「マイボール」→「いまのオイルとボールの提案」から、オイル表の写真を撮れます。','表と違う曲がり方が3球続くと、投げている間に知らせます。']]]})();
function paintHelp(){const L=$('helpList'),A=[backBtn(),el('h2','','使い方')];for(const[t,s,X]of HP){const c=el('div','card hpc'),u=el('ul');c.append(el('b','',t));c.insertAdjacentHTML('beforeend',s);for(const x of X)u.append(el('li','',x));c.append(u);A.push(c)}
  const b=el('button','sub','分からない時は、問い合わせる');b.onclick=()=>go('ask');A.push(b);L.replaceChildren(...A)}

/* ---------- おすすめ用品 ---------- */
function paintShop(){
  const L=$('shopList'),A=[backBtn(),el('h2','','おすすめ用品'),el('p','note','いまは、選び方だけをのせています。')],card=(t,p,X)=>{const c=el('div','card hpc'),u=el('ul');c.append(el('b','',t),el('p','',p));for(const x of X)u.append(el('li','',x));c.append(u);A.push(c)};
  card('三脚の選び方','きれいに測るために、一番大切な道具です。',['高さが120〜150cmまで伸びる物。低いと、投げる人に隠れてレーンが見えません。','足を広げても、ぐらつかない物。ピンの音や人の動きで揺れると、線がずれます。','スマホを縦に付けられる、しっかりした留め具の物。','たたんで50cmくらいまでになると、ボールバッグと一緒に運べます。']);
  card('ほかに、あると便利な物','',['モバイルバッテリー：長く撮ると、電池が早く減ります。','白いテープ：ボールに貼ると、回転数（RPM）が測りやすくなります。']);
  card('置く時の注意','',['ほかのお客さんの通り道や、ボールの戻る所には置かないでください。','ボウリング場に、撮影と三脚を使ってよいか聞いてから使ってください。']);L.replaceChildren(...A)}

/* ---------- 問い合わせ ----------
   返事は、アプリの中に届く */
const ASKK=[['bug','不具合'],['wish','要望'],['pay','支払い'],['etc','その他']];let askK='bug';
function paintAsk(){
  const L=$('askList'),A=[backBtn(),el('h2','','問い合わせ')];if(!Cloud.user){const b=el('button','big',Cloud.ready||!Cloud.was()?'ログインする':'つないでいます…');b.onclick=()=>goProf('ac');A.push(el('p','','返事をアプリに届けるため、ログインが必要です。'),b);if(Cloud.was()&&!Cloud.ready)Cloud.load().then(()=>{if(ST.v==='ask')paintAsk()});L.replaceChildren(...A);return}
  const f=el('form'),sg=el('div'),l=el('label','','内容'),i=el('textarea'),b=el('button','big','送る'),B=el('div','tsb'),seg=()=>sg.replaceChildren(Object.assign(segOf(ASKK,askK,v=>{askK=v;seg()},'種類'),{className:'seg s4'}));i.rows=5;i.maxLength=1000;l.append(i);sg.onclick=e=>e.preventDefault();seg();
  f.append(el('p','lab','種類'),sg,l,b,el('p','note','アプリの版とスマホの種類も、一緒に送ります。メールアドレスは送りません。返事は、この画面に届きます。'));
  const load=async()=>{const r=await Cloud.asks();if(typeof r==='string'){B.replaceChildren(el('p','err',r));return}S.ak=r.filter(q=>!q.re).length;S.ar=r.filter(q=>q.re).length;save(1);askDot();B.replaceChildren(...(r.length?[el('h2','','送った物')]:[]),...r.map(q=>{const d=el('div','card voi'),x=el('button','sub','消す');d.append(el('small','',`${when(q.at)}・${(ASKK.find(k=>k[0]===q.k)||ASKK[3])[1]}`),el('p','',q.text));if(q.re){const z=el('div','are');z.append(el('b','','返事'),el('p','',q.re));d.append(z)}else d.append(el('small','','返事を待っています'));x.onclick=async()=>{if(!confirm('この問い合わせを消しますか？'))return;const e=await Cloud.askDel(q.id);e?toast(e,4000):load()};d.append(x);return d}))};
  f.onsubmit=async e=>{e.preventDefault();const t=i.value.trim();if(!t){toast('内容を入れてください');return}b.disabled=true;b.textContent='送っています…';const r=await Cloud.ask(askK,t);b.disabled=false;b.textContent='送る';if(r){toast(r,4500);return}i.value='';toast('送りました。返事をお待ちください',3500);load()};
  A.push(f,B);L.replaceChildren(...A);load()}
/* 返事が届いたら、≡に印を付ける。待っている物がある時だけ調べる */
let askNew=false;const askDot=()=>{askNew=false;const b=document.querySelector('[data-g=ask]');if(b)b.classList.remove('dot');mnDot()},mnDot=()=>$('menuBtn').classList.toggle('dot',askNew||admN>0);
/* 管理者だけ：新しく届いた問い合わせの数 */
let admN=0;const admDot=()=>{const b=$('admBtn');b.hidden=!Cloud.boss;b.classList.toggle('dot',admN>0);b.textContent='管理（あなただけ）'+(admN?`　${admN}件`:'');mnDot()};
async function admLook(){if(!Cloud.boss){admN=0;admDot();return}const r=await Cloud.askAll(30);if(typeof r==='string'){admDot();return}admN=r.filter(q=>!q.re&&q.at>(S.adt||0)).length;admDot();if(admN)toast(`問い合わせが${admN}件届いています（≡ →「管理」）`,4500)}
const admSeen=()=>{S.adt=Date.now();save(1);admN=0;admDot()};
async function askLook(){if(!S.ak||!Cloud.user)return;const r=await Cloud.asks();if(typeof r==='string')return;const n=r.filter(q=>q.re).length;if(n>(S.ar||0)){askNew=true;mnDot();const b=document.querySelector('[data-g=ask]');if(b)b.classList.add('dot');toast('問い合わせの返事が届きました（≡ →「問い合わせ」）',4500)}}
/* 残ったピンの図（候補を選ぶ時に使う） */
function pinMap(m,B){const P=[[7,8,9,10],[4,5,6],[2,3],[1]];let s='<svg viewBox="0 0 132 116" aria-hidden="true">';P.forEach((R,y)=>R.forEach((k,x)=>{const on=m&bit(k),cx=66+(x-(R.length-1)/2)*32,cy=16+y*28;s+=`<circle cx="${cx}" cy="${cy}" r="${on?13:7}" ${on?'fill="#fff" stroke="#e23a5f" stroke-width="4"':`fill="none" style="stroke:var(--mute)" stroke-width="2" opacity="${B&bit(k)?.7:.3}"`}/>`}));return s+'</svg>'}
