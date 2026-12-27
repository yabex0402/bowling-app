'use strict';
/* ---------- もしもリプレイ ----------
   測った投球を計算で再現し、立つ位置・ねらい・ボール・球速だけを変えた時の線を出す。
   計算と実際のずれは、そのまま足し戻すので、何も変えなければ実際の線と同じになる。x は右端からの枚数（＋が左） */
const moOk=s=>!!s&&known(s)&&!s.gt&&s.arrowOk!==false&&s.p.length>5;
const moX=(P,y)=>{if(y<=P[0][1])return P[0][2];for(let i=1;i<P.length;i++)if(P[i][1]>=y){const a=P[i-1],b=P[i];return a[2]+(b[2]-a[2])*(y-a[1])/(b[1]-a[1]||1)}return P.at(-1)[2]};
let moC=null;
function moBase(s){
  const live=!s.v&&day(s.t)===today(),key=[s.id,s.rpm,s.ball,s.speed,s.entryB,live?DB.shots.length:0,JSON.stringify(DB.balls.find(b=>b.id===s.ball)||'').length].join('|');if(moC&&moC.key===key)return moC;
  const P=s.p.filter(z=>z[1]<=20),a=P[0]||s.p[0],b=P.at(-1)||a,sl=(b[2]-a[2])/((b[1]-a[1])||1),b0=DB.balls.find(x=>x.id===s.ball),info=!!b0&&infoB(b0),o=oilOf(s.oil);let oil;
  if(live){const m=laneMap();oil=Float32Array.from(m.W,(v,i)=>Math.min(1,Math.max(0,parseInt(m.g[i],16)/15+v)))}else oil=oilHex(o?o.g:HOUSE);
  const q={speed:s.speed*1.045,rpm:s.rpm||300,lay:Math.min(39,Math.max(0,a[1]<3?a[2]:s.arrowB-sl*15)),spat:s.arrowB,hand:s.hand,ball:info?ballNums(b0):BALLS.mid,oil},F=fitShot(q,s.p);q.rot=F.rot;q.k=F.k;const r=roll(q);
  return moC={key,q,r,ok:!r.gut&&F.e<=2.6,info,b0,d:s.entryB-r.entry}}
/* c＝{l:立つ位置,a:ねらい,v:球速,b:ボール} */
function moBall(k,B){return!k?B.q.ball:BALLS[k]||ballNums(DB.balls.find(b=>b.id===k)||{})}
function moRun(s,B,c){
  const q=B.q,r=roll({...q,lay:Math.min(39,Math.max(0,q.lay+c.l)),spat:Math.min(38.5,Math.max(.5,q.spat+c.a)),speed:Math.min(42,Math.max(10,q.speed+c.v*1.045)),ball:moBall(c.b,B)}),y0=s.p[0][1];
  const p=r.p.map(z=>[z[0],z[1],r.gut&&z[1]>=(r.fell??99)?z[2]:+(z[2]+moX(s.p,z[1])-moX(B.r.p,z[1])).toFixed(2)]),i=p.findIndex(z=>z[1]>=y0),t0=i>0?p[i-1][0]+(p[i][0]-p[i-1][0])*(y0-p[i-1][1])/((p[i][1]-p[i-1][1])||1):0,ent=r.entry+B.d,gut=r.gut||(ent<-.4?1:ent>39.4?2:0);
  return{r:{...r,p,entry:Math.min(39,Math.max(0,ent)),gut:r.gut},ent,gut,t0,
    line:[[0,y0,i>0?moX(p,y0):p[0][2]],...p.slice(Math.max(1,i)).map(z=>[+(z[0]-t0).toFixed(3),z[1],z[2]])]}}
const moN=(s,o)=>o.gut?null:boardNo(o.ent,s.hand),moIn=(s,x)=>s.hand==='left'?39-x:x;
/* 1つだけ変えて、一番ポケットに近づく方法。大きく変えるほど、少し不利にする */
function moBest(s,B){
  const O=[];for(let i=1;i<=7;i++)for(const g of[1,-1]){O.push([{l:g*i},.1*i+Math.max(0,i-4)*.35]);if(i<=6)O.push([{l:g*i,a:g*i},.35+.12*i]);if(i<=4)O.push([{a:g*i},1+.25*i]);if(i<=3)O.push([{v:g*i},.5+.4*i])}
  if(B.info)for(const b of DB.balls)if(b.id!==s.ball&&infoB(b)&&!spareB(b))O.push([{b:b.id},1.1]);
  let m=null;for(const[x,w]of O){const c={l:0,a:0,v:0,b:'',...x},q=B.q;if(q.lay+c.l<0||q.lay+c.l>39||q.spat+c.a<1||q.spat+c.a>38)continue;const o=moRun(s,B,c);if(o.gut)continue;const d=Math.abs(moIn(s,o.ent)-17),e=Math.max(0,d-.5)+w;if(!m||e<m.e)m={e,c,d,o}}
  return m&&m.d<Math.abs(moIn(s,s.entryB)-17)-.5?m:null}
const moLR=v=>`${v>0?'左':'右'}へ${Math.abs(v)}枚`,moKm=v=>`${Math.abs(v)}km/h${v>0?'上げる':'下げる'}`;
function moWord(c){if(c.b)return`ボールを「${(DB.balls.find(b=>b.id===c.b)||{}).name||''}」に替える`;if(c.v)return`球速を${moKm(c.v)}`;if(c.l&&c.a)return`立つ位置とねらいを、両方とも${moLR(c.l)}動かす`;return c.a?`ねらいを${moLR(c.a)}ずらす`:`立つ位置を${moLR(c.l)}動かす（ねらいは同じ）`}
/* 入口のボタン */
function moBtn(s){const b=el('button','sub mob','もしも、こうしていたら？');b.append(el('i','','›'));b.onclick=()=>go('mo',{id:s.id});return b}
let moA=0,moHush=null,mo3=false,moOn=false;
const moStop=()=>{cancelAnimationFrame(moA);moOn=false;if(moHush){moHush();moHush=null}};
function paintMo(){
  moStop();mo3=false;const L=$('moList'),s=byId(ST.id),A=[backBtn()];if(!moOk(s)){L.replaceChildren(...A,el('p','note','この投球では使えません。'));return}
  L.replaceChildren(...A,el('p','note','計算しています…'));setTimeout(()=>{if(ST.v==='mo'&&ST.id===s.id)moShow(s)},30)}
function moShow(s){
  const L=$('moList'),B=moBase(s),A=[backBtn()];if(!B.ok){L.replaceChildren(...A,el('div','card',''),el('p','note',`${when(s.t)}の投球`));L.children[1].append(el('b','','この投球では、答えを出せません'),el('p','','計算では、実際の線をうまく再現できませんでした。まちがった答えを出さないように、止めています。'));return}
  plUseMo(s.id);const j=judge(s),bad=j&&j.k!=='pocket',best=bad?moBest(s,B):null,c={l:0,a:0,v:0,b:'',...(best?best.c:{})},duo=el('div','duo one mod'),lb=el('div','lbox'),lc=el('canvas'),vb=el('div','vbox'),vc=el('canvas'),lg=el('div','molg'),tb=el('table','rows'),play=el('button','big','3Dで見る'),ctl=el('div','mocs');
  lc.setAttribute('role','img');lc.setAttribute('aria-label','実際の線と、もしもの線');vc.setAttribute('role','img');vc.setAttribute('aria-label','もしもの投球の3D');lb.append(lc);vb.append(vc);duo.append(lb);
  const ia=el('i'),ib=el('i');ia.style.background=TL.l1;ib.style.background=TL.c1;lg.append(ia,'実際',ib,'もしも');
  A.push(el('p','when',`${when(s.t)}${s.v?'・過去の動画':''}${s.bn?`・${s.bn}`:''}`));
  if(bad){const d=el('div','card mob1');if(best){d.append(el('small','','一番ポケットに近づく変え方'),el('b','',moWord(best.c)),el('p','',`${boardNo(s.entryB,s.hand)}枚目 → 約${moN(s,best.o)}枚目に入る計算です。`))}else d.append(el('b','','1つ変えるだけでは、ポケットに届きません'),el('p','','下のバーを組み合わせて試してください。'));A.push(d)}else A.push(el('p','note','ポケットに入った球です。変えると、どうなるかを試せます。'));
  let o=null;const same=()=>!c.l&&!c.a&&!c.v&&!c.b;
  const drw=(t=99)=>drawLane(t,lc,s.p,false,s.hand,null,null,oilOf(s.oil),same()?null:o.line);
  const hd=(t,k)=>{const d=el('td'),i=el('i');i.style.background=k;d.append(i,t);return d};
  const upd=()=>{o=moRun(s,B,c);const J=o.gut?{t:`ガター（${o.gut===2?'左':'右'}）`}:judge({...s,entryB:o.r.entry}),R=(a,b,x)=>{const r=el('tr');r.append(el('th','',a),el('td','',b),el('td','',x));return r},h=el('tr');h.append(el('th','',''),hd('実際',TL.l1),hd('もしも',TL.c1));
    tb.replaceChildren(h,R('ピン手前',`${boardNo(s.entryB,s.hand)}枚目`,o.gut?'－枚目':`約${moN(s,o)}枚目`),R('判定',j?j.t:'－',J?J.t:'－'));if(!moOn){drw();if(mo3)frame(0)}};
  /* 3D */
  const th={...simTheme(),line:TL.c1+'cc'};let q=null;
  const frame=t=>{const r=o.r,k=t<=r.t?r.p.findIndex(z=>z[0]>=t):-1;let Bp=[0,99,-9],P=PIN.map(p=>[p[0],p[1],0,0,0]),path=r.p;
    if(k>=0){const a=r.p[Math.max(0,k-1)],b=r.p[k],u=(t-a[0])/((b[0]-a[0])||1),x=a[2]+(b[2]-a[2])*u,y=a[1]+(b[1]-a[1])*u;Bp=[x*BD,y*FT,r.gut&&(x<-.4||x>39.4)?-.05:0];path=[...r.p.slice(0,k),[t,y,x]]}
    else if(r.gut){const y=59.4*FT+(t-r.t)*r.vy;Bp=[(r.gut===1?-1.6:40.6)*BD,y,y>DECK+1?-.05-(y-DECK-1):-.05]}
    else if(q){const F=q.F,f=Math.max(0,(t-r.t)*60),i=Math.min(F.length-1,Math.floor(f)),n=F[Math.min(F.length-1,i+1)],u=Math.min(1,f-i),mix=(a,b)=>a.map((v,z)=>v+(b[z]-v)*u);if(F[i]){Bp=mix(F[i].b,n.b);P=F[i].p.map((p,z)=>mix(p,n.p[z]))}}
    const ro=B.q.rot*Math.PI/180,sd=s.hand==='left'?1:-1;scene3(vc,{view:'beh',oil:B.q.oil,lay:r.p[0][2]*BD,theme:th,path,ball:Bp,phase:B.q.rpm/60*6.283*t,axis:[-Math.cos(ro),sd*Math.sin(ro),0],pins:P,prog:Math.min(1,Bp[1]/DECK)})};
  play.dataset.snd=1;play.onclick=()=>{moStop();if(!mo3){mo3=true;duo.className='duo simd';duo.append(vb)}q=o.r.gut?null:pins(o.r);moOn=true;play.textContent='もう一度見る';const T=o.r.t,E=T+(o.r.gut?1:2.2),fx=o.r.gut?(o.r.p.find(z=>z[1]>=o.r.fell)||o.r.p.at(-1))[0]:null;
    acMake();if(S.snd!=='off'&&AC)try{moHush=simSound(AC,acOut,{view:'beh',T,fell:fx,gut:o.r.gut,slow:1,hold:0,down:q?q.n:0,end:E,files:simFiles()})}catch(e){}
    let z=0;const O=o,f=n=>{if(!vc.isConnected||ST.v!=='mo'||o!==O)return;z=z||n;const w=Math.min(E,(n-z)/1000);frame(w);drw(Math.max(0,w-o.t0));if(w<E)moA=requestAnimationFrame(f);else moOn=false};moA=requestAnimationFrame(f);L.scrollTop=0};
  const sl=()=>{const chg=k=>v=>{moStop();c[k]=v;upd()},z=v=>v?'':'そのまま',N=()=>{},cs=[slider('立つ位置',-c.l,-8,8,1,v=>z(v)||moLR(-v),v=>chg('l')(-v),N),slider('ねらう場所',-c.a,-6,6,1,v=>z(v)||moLR(-v),v=>chg('a')(-v),N),slider('球速',c.v,-5,5,.5,v=>z(v)||moKm(v),chg('v'),N)];
    const l=el('label','lab','ボール'),e=el('select'),op=(v,t)=>{const x=el('option','',t);x.value=v;e.append(x)};op('',`そのまま${B.b0?`（${B.b0.name}）`:''}`);for(const b of DB.balls)if(b.id!==s.ball&&infoB(b))op(b.id,b.name);op('weak','曲がりひかえめ（見本）');op('mid','ふつう（見本）');op('strong','よく曲がる（見本）');e.value=c.b;e.onchange=()=>chg('b')(e.value);l.append(e);cs.push(l);
    const w=el('div','row'),r0=el('button','sub','全部そのままに戻す');r0.onclick=()=>{moStop();Object.assign(c,{l:0,a:0,v:0,b:''});sl();upd()};w.append(r0);if(best){const r1=el('button','sub','おすすめに戻す');r1.onclick=()=>{moStop();Object.assign(c,{l:0,a:0,v:0,b:'',...best.c});sl();upd()};w.append(r1)}ctl.replaceChildren(...cs,w)};
  sl();const tc=el('div','card motb');tc.append(tb);A.push(duo,lg,play,tc,el('h2','','変えてみる'),ctl,el('p','note',`計算による目安です。オイルは${!s.v&&day(s.t)===today()?'きょうの推定':oilOf(s.oil)?'登録したオイル表':'よくあるハウスコンディション'}で計算しています。${B.info?'':'使ったボールの情報が入っていないので、ふつうのボールとして計算しています。'}${s.rpm?'':'RPMは、よくある数字（300）で計算しています。'}${mo3?'':'3Dのピンの倒れ方も、目安です。'}`));
  L.replaceChildren(...A);L.scrollTop=0;upd();requestAnimationFrame(()=>{if(lc.isConnected&&!moOn)drw()})}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&moHush){moHush();moHush=null}});
