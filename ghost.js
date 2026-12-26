'use strict';
/* ---------- 分身 ----------
   カメラで測った投球から、球速・曲がり・ねらいのばらつき・スペアの成功率を写し取り、シミュレーターで投げさせる。
   強さは本物の投球だけで決まる。どれも計算による目安 */
const GHN=30,GHOLD=30*864e5;
const ghRnd=s=>()=>{s=s+0x6d2b79f5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const ghZ=R=>Math.sqrt(-2*Math.log(1-R()*.9999))*Math.cos(6.28318*R()),cl01=v=>Math.min(1,Math.max(.06,v));
/* 使える投球（1投目だけ）。v＝過去の動画も入れる、to＝この時より前だけ */
function ghShots(v,to){const h=S.hand,no=new Set();for(const g of DB.games)for(const F of g.f)F.forEach((b,n)=>{if(b.id&&!fresh(F,n))no.add(b.id)});return DB.shots.filter(s=>(v||!s.v)&&!s.o&&!no.has(s.id)&&s.hand===h&&(!to||s.t<to)&&known(s)&&!s.gt&&s.arrowOk!==false&&s.p.length>5).sort((a,b)=>b.t-a.t).slice(0,120)}
const ghLay=s=>{const P=s.p.filter(z=>z[1]<=20),a=P[0],b=P.at(-1);if(!a)return s.arrowB;return Math.min(39,Math.max(0,a[1]<3?a[2]:s.arrowB-((b[2]-a[2])/((b[1]-a[1])||1))*15))};
/* 続けて投げた2球の差から、ばらつきを出す（ねらいを変えた分に、だまされにくい） */
function ghSd(L,f,d){const D=[];for(let i=1;i<L.length;i++)if(day(L[i].t)===day(L[i-1].t))D.push(Math.abs(f(L[i])-f(L[i-1])));const m=D.length?mid(D)/.954:d;return(m*D.length+d*6)/(D.length+6)}
function ghSpare(to){const T=tally(DB.games.filter(g=>!to||g.t<to)),C=T.ch.filter(c=>!c.q),r=(F,p)=>{const X=C.filter(F);return(X.filter(c=>c.ok).length+p*12)/(X.length+12)};return{one:r(c=>pop(c.B)===1,.62),two:r(c=>pop(c.B)>1&&!c.s,.35),spl:r(c=>c.s,.04),n:C.length}}
const ghRoll=(q,oil)=>roll({...q,speed:q.speed*1.045,oil}),ghIn=(x,h)=>h==='left'?39-x:x,ghEnt=(r,h)=>r.gut?null:ghIn(r.entry,h);
/* 1投分。R＝乱数、s＝平行に動かす枚数 */
function ghThrow(G,s,oil,R){const q=G.q;return ghRoll({...q,speed:Math.min(38,Math.max(12,q.speed+G.sd.speed*ghZ(R))),lay:Math.min(39,Math.max(0,q.lay+s+G.sd.lay*ghZ(R))),spat:Math.min(38.5,Math.max(.5,q.spat+s+G.sd.spat*ghZ(R))),k:Math.min(2,Math.max(.3,q.k*(1+G.sd.k*ghZ(R))))},oil)}
/* このレーンで、ポケットへ行く立ち位置をさがす */
function ghAim(G,oil){let b=null;const t=s=>{const q=G.q;if(q.lay+s<1||q.lay+s>38||q.spat+s<1||q.spat+s>38)return;const x=ghEnt(ghRoll({...q,lay:q.lay+s,spat:q.spat+s},oil),q.hand),e=(x==null?40:Math.abs(x-17))+Math.abs(s)*.04;if(!b||e<b.e)b={e,s}};for(let s=-14;s<=14;s+=2)t(s);if(!b)return 0;for(const d of[1,.5]){const c=b.s;t(c-d);t(c+d)}return b.s}
const GHT=[['short','短めのオイル'],['house','ふつうのオイル'],['long','長めのオイル']];
function ghGood(G){const R=ghRnd(7),P=GHT.map(([k,n])=>{const o=oilType(k),s=ghAim(G,o);let c=0;for(let i=0;i<14;i++){const x=ghEnt(ghThrow(G,s,o,R),G.q.hand);if(x!=null&&Math.abs(x-17)<1.6)c++}return[n,c]}).sort((a,b)=>b[1]-a[1]);return P[0][1]-P[2][1]<2?'どのオイルでも同じくらい':P[0][0]}
/* 投球から分身を作る */
function ghLearn(L,o={}){
  if(!L.length)return null;const f=pickRef(L);if(!f)return null;const s=f.s,o0=oilOf(s.oil),B=f.ball?ballNums(f.ball):BALLS.mid,q={speed:mid(L.slice(0,30).map(x=>x.speed)),rpm:f.rpm,lay:ghLay(s),spat:s.arrowB,hand:s.hand,ball:B},oil=oilHex(o0?o0.g:HOUSE),F=fitShot({...q,speed:s.speed*1.045,oil},s.p);q.rot=F.rot;q.k=F.k;
  const sd={speed:Math.min(3,ghSd(L,x=>x.speed,.7)),spat:Math.min(4,ghSd(L,x=>x.arrowB,1.1)),lay:Math.min(3,ghSd(L,ghLay,.7)*.7),k:0},se=Math.min(8,ghSd(L,x=>x.entryB,2.2)),G={q,sd,sp:ghSpare(o.to),n:L.length,rpm:!!s.rpm||L.some(x=>x.rpm)};
  let b=9;for(const k of[0,.05,.1,.16,.23,.3]){const R=ghRnd(3),E=[];sd.k=k;for(let i=0;i<18;i++){const x=ghEnt(ghThrow(G,0,oil,R),q.hand);if(x!=null)E.push(x)}if(E.length<6)continue;const m=E.reduce((a,c)=>a+c)/E.length,v=Math.sqrt(E.reduce((a,c)=>a+(c-m)**2,0)/E.length),d=Math.abs(v-se);if(d<b){b=d;G.kk=k}}sd.k=G.kk??.1;
  const J=L.map(judge).filter(Boolean),pk=J.filter(j=>j.k==='pocket').length/(J.length||1),M={light:'薄めに入る',high:'厚めに入る',ura:'裏へ行く',out:'1番ピンを外す'},C={};for(const j of J)if(j.k!=='pocket')C[j.k]=(C[j.k]||0)+1;const w=Object.entries(C).sort((a,b)=>b[1]-a[1])[0];
  G.miss=w&&w[1]>=2?M[w[0]]:'まだ分かりません';G.good=ghGood(G);G.v=[cl01((q.speed-14)/20),cl01((q.rpm-80)/400),cl01(1-(sd.spat-.3)/3),cl01(pk/.7),cl01((G.sp.one*.6+G.sp.two*.4)/.9)];return G}
/* 練習相手 */
const GHP=[['p1','ルーキー','i30',{speed:20,rpm:170,rot:28},{speed:1.6,spat:2.4,lay:1.4,k:.16},[.42,.18,.02]],['p2','レギュラー','i06',{speed:24,rpm:280,rot:40},{speed:.9,spat:1.35,lay:.8,k:.1},[.66,.38,.05]],['p3','エース','i14',{speed:27,rpm:370,rot:48},{speed:.55,spat:.8,lay:.5,k:.06},[.86,.6,.12]],['p4','チャンピオン','i19',{speed:29,rpm:410,rot:46},{speed:.2,spat:.16,lay:.12,k:.012},[.97,.85,.3]]];
function ghPro(k){const[id,nm,ic,q,sd,sp]=GHP.find(p=>p[0]===k),G={id,nm,ic,q:{...q,lay:20,spat:12.5,hand:'right',ball:BALLS.mid,k:1},sd,sp:{one:sp[0],two:sp[1],spl:sp[2],n:99}};G.v=[cl01((q.speed-14)/20),cl01((q.rpm-80)/400),cl01(1-(sd.spat-.3)/3),{p1:.2,p2:.45,p3:.72,p4:.95}[k],cl01((sp[0]*.6+sp[1]*.4)/.9)];return G}
/* 自分の分身。30投たまるまでは、過去の動画も使う「お試し」 */
let ghC=null;
function ghMe(){const A=ghShots(false),born=A.length>=GHN,L=born?A:ghShots(true),key=[born,S.hand,L.length,L[0]&&L[0].id,L[0]&&L[0].rpm,DB.games.length,DB.balls.length].join('|');if(ghC&&ghC.key===key)return ghC;const G=ghLearn(L);return ghC={key,born,n:A.length,G:G&&{...G,id:'me',nm:myName()||'あなた'}}}
function ghPast(){const to=Date.now()-GHOLD,L=ghShots(false,to);if(L.length<GHN)return null;const G=ghLearn(L,{to});return G&&{...G,id:'old',nm:'前の自分'}}
/* ---------- 試合 ---------- */
function ghOil(R=Math.random){const t=Math.floor(R()*3),len=[34,40,45][t]+Math.round(R()*2-1),edge=.12+R()*.4;return{g:oilShape(len,edge,[5,8,6][t]),nm:`${['短め','ふつう','長め'][t]}（${len}フィート）${edge>.36?'・横に平ら':''}`}}
function ghWear(g,P){let k=-1;for(const[,y,x]of P){const j=Math.round(59.5-y);if(j===k||j<0||j>59)continue;k=j;const c=38.5-x;for(let i=Math.max(0,Math.ceil(c-4));i<=Math.min(38,c+4);i++)g[j*39+i]*=1-.034*Math.exp(-((i-c)**2)/5)}}
function ghMatch(A,B,N){const o=ghOil(),M={A,B,N,oil:o,g:o.g.slice(),P:[A,B].map(G=>({G,F:Array.from({length:N},()=>[]),s:0})),i:0,p:0,over:false};for(const p of M.P)p.s=ghAim(p.G,M.g)+ghZ(Math.random)*Math.min(2,p.G.sd.spat);return M}
const ghNeed=(F,i,N)=>i<N-1?!F.length||(F.length===1&&F[0].l>0):F.length<2||(F.length===2&&(!F[0].l||!F[1].l));
const ghTurn=M=>{for(;;){if(M.i>=M.N){M.over=true;return null}const P=M.P[M.p];if(ghNeed(P.F[M.i],M.i,M.N))return P;if(M.p===0)M.p=1;else{M.p=0;M.i++}}};
/* スペアねらい：入るかどうかは成功率で決め、それに合う転がり方をさがす */
function ghSpareShot(G,m){
  const L=[1,2,3,4,5,6,7,8,9,10].filter(n=>m&bit(n)),sp=split(m),ok=Math.random()<(L.length===1?G.sp.one:sp?G.sp.spl:G.sp.two),fx=PIN[L[0]-1][0]/BD,v=G.q.speed/3.6;let last=null;
  const mk=x=>{x=Math.min(38.6,Math.max(.4,x));const lay=19.5+(19.5-x)*.45,T=59.4*FT/v,p=[];for(let i=0;i<=30;i++)p.push([+(T*i/30).toFixed(3),+(59.4*i/30).toFixed(2),+(lay+(x-lay)*i/30).toFixed(2)]);const vx=(x-lay)*BD/T,r={p,t:T,gut:0,fell:null,entry:x,vx,vy:v,ws:vx,wf:v};return{r,q:pins(r,m)}};
  const all=L.length,off=ok?[0,1.5,-1.5,3,-3,4.2,-4.2]:(Math.random()<.5?[5,-5,7,-7,9,-9]:[-5,5,-7,7,-9,9]);for(const d of off){const s=mk(fx+d);last=s;if(ok?s.q.n===all:s.q.n<all)return s}return last}
function ghNext(M){
  const P=ghTurn(M);if(!P)return null;const F=P.F[M.i],n=F.length,fr=!n||!F[n-1].l,m=fr?ALL:F[n-1].l,G=P.G;let S1;
  if(fr){const t=ghAim(G,M.g);P.s+=(t-P.s)*.5+ghZ(Math.random)*.25*Math.min(2,G.sd.spat);const r=ghThrow(G,P.s,M.g,Math.random);S1={r,q:r.gut?{F:[],down:[],n:0}:pins(r)}}else S1=ghSpareShot(G,m);
  let l=m;for(const d of S1.q.down)l&=~bit(d);F.push({l,d:pop(m)-pop(l),x:!l&&fr,sp:!l&&!fr});const o={...S1,m,l,p:M.p,i:M.i,fr,oil:M.g.slice(),G,g:S1.r.gut};ghWear(M.g,S1.r.p);ghTurn(M);return o}
function ghSums(F){const N=F.length,R=[],at=F.map(f=>{const a=R.length;f.forEach(b=>R.push(b.d));return a});let t=0;return F.map((f,i)=>{if(t==null||ghNeed(f,i,N))return t=null;const k=i===N-1?f.length:f[0].x||f[1]&&f[1].sp?3:2;if(at[i]+k>R.length)return t=null;for(let j=0;j<k;j++)t+=R[at[i]+j];return t})}
const ghTot=F=>{const s=ghSums(F).filter(x=>x!=null);return s.length?s.at(-1):0};
/* ---------- 画面 ---------- */
let GM=null,ghA=0,ghHush=null,ghRun=0;const ghSet=()=>({n:3,op:'p1',...(S.gset||{})});
const ghStop=()=>{ghRun++;cancelAnimationFrame(ghA);if(ghHush){ghHush();ghHush=null}};
function ghRadar(A,B){const N=['球速','曲がり','正確さ','ポケット','スペア'],pt=(i,r)=>{const a=-Math.PI/2+i*Math.PI*2/5;return`${(110+Math.cos(a)*r*68).toFixed(1)},${(92+Math.sin(a)*r*68).toFixed(1)}`},pg=(v,c)=>`<polygon points="${v.map((x,i)=>pt(i,x)).join(' ')}" class="${c}"/>`;
  const d=el('div','ghr');d.innerHTML=`<svg viewBox="0 0 220 184" role="img" aria-label="強さの5角形。${N.map((n,i)=>`${n}${Math.round(A[i]*100)}`).join('、')}">${[1,.66,.33].map(r=>pg([r,r,r,r,r],'rg')).join('')}${N.map((n,i)=>{const[x,y]=pt(i,1.24).split(',');return`<text x="${x}" y="${+y+5}">${n}</text>`}).join('')}${B?pg(B,'rb2'):''}${pg(A,'ra')}</svg>`;return d}
const ghFace=G=>G.id==='me'||G.id==='old'?iconEl(myPick('ic')):iconEl(ICONS.find(i=>i[0]===G.ic));
const ghBar=n=>{const d=el('div','ghp'),i=el('i');i.style.width=`${Math.min(100,n/GHN*100)}%`;d.append(i);return d};
function ghHome(){const n=ghShots(false).length,b=el('button','ghb');b.innerHTML=ico('gh');const t=el('span');t.append(el('b','','分身'),el('small','',n>=GHN?'もう1人の自分と試合':`誕生まで あと${GHN-n}投`));b.append(t);if(n<GHN)b.append(ghBar(n));b.append(el('u','','›'));b.onclick=()=>go('gh');return b}
function paintGhost(){
  ghStop();const L=$('ghList');if(ST.m){if(GM)return ghPlay();delete ST.m}GM=null;const A=[backBtn()];L.replaceChildren(...A,el('p','note','分身を呼んでいます…'));const run=ghRun;
  setTimeout(()=>{if(run!==ghRun||ST.v!=='gh')return;const me=ghMe(),G=me.G,st=ghSet(),old=ghPast(),op=st.op==='old'&&!old?'p1':st.op,O=op==='old'?old:ghPro(GHP.some(p=>p[0]===op)?op:'p1');
    const c=el('div','card ghc'),h=el('div','ghh');
    if(!G){h.append(el('i','gheg','🥚'));const t=el('div');t.append(el('small','','分身'),el('b','','まだ眠っています'));h.append(t);c.append(h,el('p','',`カメラで${GHN}投測ると、あなたの投げ方を覚えた分身が生まれます。`),ghBar(me.n),el('p','note',`いま ${me.n}/${GHN}投。過去の動画を分析すると、お試しの分身がすぐ使えます。`));A.push(c);const p=el('button','sub','過去の動画を分析する');p.onclick=()=>$('file').click();A.push(p);L.replaceChildren(...A);return}
    const t=el('div');t.append(el('small','',me.born?'あなたの分身':'お試しの分身'),el('b','',myName()||'名前なし'),el('span','',`${G.n}投から作成`));h.append(iconEl(myPick('ic')),t);c.append(h);
    if(!me.born)c.append(el('p','note',`カメラであと${GHN-me.n}投測ると、本物の分身が生まれます。いまは、過去の動画も使っています。`),ghBar(me.n));
    c.append(ghRadar(G.v,O.v));const k=el('p','ghk');k.append(el('i','a'),`あなた`,el('i','b'),O.nm);c.append(k);const d=el('dl','ghd');for(const[a,b]of[['得意なオイル',G.good],['よくあるミス',G.miss],['スペア',`1本残り ${Math.round(G.sp.one*100)}%・複数 ${Math.round(G.sp.two*100)}%${G.sp.n<10?'（推定）':''}`]]){d.append(el('dt','',a),el('dd','',b))}c.append(d);if(!G.rpm)c.append(el('p','note','RPMがまだ測れていないので、曲がりは推定です。'));A.push(c);
    A.push(el('h2','','相手をえらぶ'));const g=el('div','gho'),W=S.gr||{},row=(X,id,nm,sub,off)=>{const b=el('button',off?'lk':''),t=el('div');t.append(el('b','',nm),el('small','',sub));b.append(ghFace(X),t);b.setAttribute('aria-pressed',id===O.id);b.onclick=()=>{if(off){toast(sub,3500);return}S.gset={...st,op:id};save();const y=L.scrollTop;paintGhost.y=y;paintGhost()};g.append(b)},rec=id=>W[id]?`${W[id][0]}勝${W[id][1]}敗${W[id][2]?`${W[id][2]}分`:''}`:'まだ試合をしていません';
    for(const p of GHP)row(ghPro(p[0]),p[0],p[1],rec(p[0]));row({id:'old'},'old','前の自分',old?rec('old'):`1か月以上前の投球が${GHN}投あると選べます`,!old);A.push(g);
    const sg=segOf([[3,'3フレーム'],[10,'10フレーム']],st.n,v=>{S.gset={...ghSet(),n:+v};save();paintGhost.y=L.scrollTop;paintGhost()},'試合の長さ');A.push(sg);const go1=el('button','big','試合をはじめる');go1.dataset.snd=1;go1.onclick=()=>{acMake();GM={M:ghMatch(G,O,+ghSet().n),fast:false,trial:!me.born};se('start');go('gh',{m:1})};A.push(go1,el('p','note','強さは、本物の投球だけで決まります。計算による遊びなので、成績やバッジには入りません。'));
    L.replaceChildren(...A);if(paintGhost.y){L.scrollTop=paintGhost.y;paintGhost.y=0}},30)}
/* 点数の表 */
function ghBoard(M,now){const T=el('div','ghs');T.style.setProperty('--n',M.N);M.P.forEach((P,p)=>{const r=el('div','ghrow'+(p?' op':'')+(now&&now.p===p?' on':'')),n=el('div','ghn');n.append(ghFace(P.G),el('b','',P.G.nm));const f=el('div','ghf'),s=ghSums(P.F);P.F.forEach((F,i)=>{const c=el('div',now&&now.p===p&&now.i===i?'cu':'');c.append(el('span','',F.map((b,n)=>b.x?'X':b.sp?'/':b.g?'G':b.d||'-').join(' ')),el('b','',s[i]??''));f.append(c)});r.append(n,f,el('strong','',String(ghTot(P.F))));T.append(r)});return T}
function ghPlay(){
  const L=$('ghList'),X=GM,M=X.M,run=ghRun,live=()=>run===ghRun&&GM===X&&ST.v==='gh',bd=el('div'),box=el('div','ghv'),cv=el('canvas'),cap=el('b','ghcap'),r=el('div','row'),fb=el('button','sub',''),sk=el('button','sub','結果だけ見る'),th=simTheme();
  cv.setAttribute('role','img');cv.setAttribute('aria-label','分身の試合');cap.setAttribute('role','status');box.append(cv,cap);const ft=()=>{fb.textContent=X.fast?'ふつうの速さ':'早送り';fb.setAttribute('aria-pressed',X.fast)};ft();fb.onclick=()=>{X.fast=!X.fast;if(X.fast&&ghHush){ghHush();ghHush=null}ft()};r.append(fb,sk);
  L.scrollTop=0;L.replaceChildren(el('p','ghoil',`レーン：${M.oil.nm}`),bd,box,r);const show=o=>bd.replaceChildren(ghBoard(M,o));
  const end=()=>{ghStop();ghEnd(X)};
  sk.onclick=()=>{ghStop();const run2=ghRun;sk.disabled=fb.disabled=true;cap.textContent='計算しています…';const st=()=>{if(run2!==ghRun||GM!==X)return;for(let i=0;i<2&&!M.over;i++)ghNext(M);show(null);if(M.over)ghEnd(X);else setTimeout(st,0)};setTimeout(st,20)};
  const frame=(o,t)=>{const R=o.r,k=t<=R.t?R.p.findIndex(z=>z[0]>=t):-1;let B=[0,99,-9],P=PIN.map(p=>[p[0],p[1],0,0,0]),path=R.p;
    if(k>=0){const a=R.p[Math.max(0,k-1)],b=R.p[k],u=(t-a[0])/((b[0]-a[0])||1),x=a[2]+(b[2]-a[2])*u,y=a[1]+(b[1]-a[1])*u;B=[x*BD,y*FT,R.gut&&(x<-.4||x>39.4)?-.05:0];path=[...R.p.slice(0,k),[t,y,x]]}
    else if(R.gut){const y=59.4*FT+(t-R.t)*R.vy;B=[(R.gut===1?-1.6:40.6)*BD,y,y>DECK+1?-.05-(y-DECK-1):-.05]}
    else{const F=o.q.F,f=Math.max(0,(t-R.t)*60),i=Math.min(F.length-1,Math.floor(f)),n=F[Math.min(F.length-1,i+1)],u=Math.min(1,f-i),mix=(a,b)=>a.map((v,j)=>v+(b[j]-v)*u);if(F[i]){B=mix(F[i].b,n.b);P=F[i].p.map((p,j)=>mix(p,n.p[j]))}}
    const q=o.G.q,rot=o.fr?q.rot*Math.PI/180:0,sd=q.hand==='left'?1:-1;scene3(cv,{view:'beh',oil:o.oil,lay:R.p[0][2]*BD,theme:{...th,ball:o.p?['#ff9a4a','#6e2600']:th.ball},path,ball:B,phase:q.rpm/60*6.283*t,axis:[-Math.cos(rot),sd*Math.sin(rot),0],pins:P.filter((p,j)=>o.m&bit(j+1)),prog:Math.min(1,B[1]/DECK)})};
  const word=o=>{const n=pop(o.m)-pop(o.l);return o.g?'ガター':!o.l?(o.fr?'ストライク！':'スペア！'):`${n}本`};
  const step=()=>{if(!live())return;if(M.over)return end();const i=M.i,p=M.p,bf=ghBoard(M,{p,i}),o=ghNext(M);bd.replaceChildren(bf);cap.textContent=`${o.G.nm}　${o.fr?'':'スペアねらい'}`;cap.className='ghcap'+(p?' op':'');let w=-.35,last=0,hit=false;const T=o.r.t,E=T+(o.g?.9:1.7);
    if(ghHush){ghHush();ghHush=null}if(!X.fast&&S.snd!=='off'&&AC)try{if(AC.state!=='running')AC.resume();const fx=o.g?(o.r.p.find(z=>z[1]>=o.r.fell)||o.r.p.at(-1))[0]:null;ghHush=simSound(AC,acOut,{view:'beh',T,fell:fx,gut:o.g,slow:1,hold:0,down:pop(o.m)-pop(o.l),end:E,t:AC.currentTime+.37,files:simFiles()})}catch(e){}
    const f=n=>{if(!live())return;const dt=last?Math.min(.1,(n-last)/1000):0;last=n;w+=dt*(X.fast?4:1);frame(o,Math.max(0,Math.min(E,w)));if(!hit&&w>=T+(o.g?0:.5)){hit=true;cap.textContent=`${o.G.nm}　${word(o)}`;if(!o.l)cap.classList.add('st');show({p,i})}if(w<E)ghA=requestAnimationFrame(f);else step()};ghA=requestAnimationFrame(f)};
  show(null);if(M.over)return end();ghA=requestAnimationFrame(step)}
function ghEnd(X){
  const L=$('ghList'),M=X.M,[a,b]=M.P.map(P=>ghTot(P.F)),w=a>b?0:a<b?1:2,cn=(F,k)=>F.flat().filter(x=>x[k]).length;
  if(!X.done){X.done=true;if(!X.trial){const R={...(S.gr||{})},r=(R[M.B.id]||[0,0,0]).slice();r[w]++;R[M.B.id]=r;S.gr=R;save()}se(w?'result':'strike')}
  const c=el('div','card ghw w'+w),d=el('dl','ghd');c.append(el('b','',['勝ち！','負け','引き分け'][w]),el('span','',`${a} 対 ${b}`));for(const[k,t]of[['x','ストライク'],['sp','スペア']])d.append(el('dt','',t),el('dd','',`${cn(M.P[0].F,k)}回　対　${cn(M.P[1].F,k)}回`));c.append(d);
  const ag=el('button','big','もう一度'),bk=el('button','sub','相手をえらび直す');ag.dataset.snd=1;ag.onclick=()=>{GM={M:ghMatch(M.A,M.B,M.N),fast:X.fast,trial:X.trial};ghStop();ghPlay();L.scrollTop=0};bk.onclick=()=>history.back();
  L.scrollTop=0;L.replaceChildren(c,el('p','ghoil',`レーン：${M.oil.nm}`),ghBoard(M,null),ag,bk,el('p','note',X.trial?'お試しの分身なので、勝ち負けの記録には残りません。':'レーンのオイルは、試合ごとに変わります。'))}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&ghHush){ghHush();ghHush=null}});
