'use strict';
/* ---------- 上達レポート：今月と先月をくらべる ----------
   カメラで投げた1投目だけを使う（過去の動画と、残りピンをねらう球は入れない）。
   ばらつきは、同じ日・同じボールで続けて投げた2投の差から出す。立つ位置やボールを変えても、ばらつきに数えないため */
const RPN=20,RPK=[
  {k:'pk',t:'ポケット率',u:'%',dg:0,dir:1,sc:10,d:'1投目が、ポケットに入った割合'},
  {k:'sa',t:'スパットのばらつき',p:'±',u:'枚',dg:1,dir:-1,sc:.5,d:'小さいほど、同じ所を通せています'},
  {k:'sv',t:'球速のばらつき',p:'±',u:'km/h',dg:1,dir:-1,sc:.4,d:'小さいほど、同じ速さで投げています'},
  {k:'av',t:'平均スコア',u:'点',dg:1,dir:1,sc:10,d:'最後まで終わったゲームの平均'},
  {k:'cv',t:'カバー率',u:'%',dg:0,dir:1,sc:10,d:'スペアをねらって、取れた割合'},
  {k:'rp',t:'回転数',u:'rpm',dg:0,dir:0,d:'平均。多いほど良い、とは限りません'},
  {k:'an',t:'入射角',u:'度',dg:1,dir:0,d:'平均。大きいほど良い、とは限りません'}];
const rpAvg=(L,n)=>L.length>=n?L.reduce((a,b)=>a+b,0)/L.length:null,rpM0=t=>{const d=new Date(t);return new Date(d.getFullYear(),d.getMonth(),1).getTime()},rpMv=(t,n)=>{const d=new Date(t);return new Date(d.getFullYear(),d.getMonth()+n,1).getTime()},rpKey=t=>{const d=new Date(t);return`${d.getFullYear()}-${d.getMonth()+1}`};
const rpOne=()=>{const no=new Set();for(const g of DB.games)for(const F of g.f)F.forEach((b,n)=>{if(b.id&&!fresh(F,n))no.add(b.id)});const L=DB.shots.filter(s=>!s.v&&!no.has(s.id));return L.length?L.filter(s=>s.hand===L[0].hand):[]};
const rpSpat=s=>s.gt||s.arrowOk===false?null:s.arrowB,rpSpd=s=>s.impact&&!s.gt&&!s.part?s.speed:null;
function rpSd(L,f,mx){let q=0,n=0;for(let i=1;i<L.length;i++){const a=L[i-1],b=L[i],x=f(a),y=f(b);if(x==null||y==null||a.ball!==b.ball||day(a.t)!==day(b.t))continue;const d=Math.abs(x-y);if(d>mx)continue;q+=d*d;n++}return n>=8?Math.sqrt(q/n/2):null}
function rpCalc(m){
  const e=rpMv(m,1),inM=t=>t>=m&&t<e,L=rpOne().filter(s=>inM(s.t)).sort((a,b)=>a.t-b.t),J=L.map(judge).filter(Boolean),T=tally(DB.games.filter(g=>inM(g.t))),v={};
  const O=oldM(inM),jn=J.length+addM(O,'n');v.pk=jn>=10?(J.filter(j=>j.k==='pocket').length+addM(O,'k'))/jn*100:null;v.sa=rpSd(L,rpSpat,12);v.sv=rpSd(L,rpSpd,8);v.av=rpAvg(T.done.map(d=>d.v),1);v.cv=T.ch.length>=5?T.ch.filter(c=>c.ok).length/T.ch.length*100:null;
  const mix=(A,s,c)=>{const n=A.length+addM(O,c);return n>=5?(A.reduce((a,b)=>a+b,0)+addM(O,s))/n:null};v.rp=mix(L.map(s=>s.rpm).filter(x=>x>0),'r','q');v.an=mix(L.filter(s=>!s.gt).map(angle).filter(x=>x!=null),'a','e');
  return{m,n:L.length+addM(O,'n'),g:T.done.length,v}}
const rpF=(q,v)=>v==null?'－':`${q.p||''}${v.toFixed(q.dg)}`;
/* 先月との差。良くなったら up、悪くなったら down、良し悪しがない物は '' */
function rpDiff(q,a,b){
  if(!b||a.v[q.k]==null||b.v[q.k]==null||q.k==='av'&&(a.g<3||b.g<3))return null;const d=+(+a.v[q.k].toFixed(q.dg)-+b.v[q.k].toFixed(q.dg)).toFixed(q.dg);
  return{d,z:q.dir*d/(q.sc||1),c:!q.dir||!d?'':d*q.dir>0?'up':'down',t:d?`${d>0?'↑':'↓'}${Math.abs(d).toFixed(q.dg)}${q.u}`:'同じ'}}
const RPW={pk:['ポケットに集める','入る回数を増やしましょう。'],sa:['スパットをそろえる','毎回、同じ所を通しましょう。'],sv:['球速をそろえる','毎回、同じ速さで投げましょう。'],cv:['スペアを取る','残りを、1回で取りましょう。']};
/* ひとこと：一番伸びた所と、次の課題。スコアが出ていれば「文句なし！」で、課題は出さない */
function rpSay(a,b){
  const D=Object.fromEntries(RPK.map(q=>[q.k,rpDiff(q,a,b)])),v=a.v,up=RPK.filter(q=>D[q.k]&&D[q.k].z>=.5).sort((x,y)=>D[y.k].z-D[x.k].z)[0]||null;
  const good=a.g>=3&&(v.av>=200||!!D.av&&D.av.d>=10),N=[['pk',v.pk==null?null:(55-v.pk)/15],['sa',v.sa==null?null:(v.sa-1.5)/.7],['sv',v.sv==null?null:(v.sv-1)/.6],['cv',v.cv==null?null:(65-v.cv)/15]].filter(x=>x[1]!=null).map(([k,x])=>[k,x+.5*Math.max(0,D[k]?-D[k].z:0)]).sort((x,y)=>y[1]-x[1])[0];
  return{D,up,good,next:!good&&N&&N[1]>0?RPK.find(q=>q.k===N[0]):null}}
/* 練習メニュー：いまの実力より、少しだけ上の合格ラインにする */
function rpMenu(k,a){
  const L=rpOne().slice(0,50),cl=(x,l,h)=>Math.min(h,Math.max(l,x));
  if(k==='pk')return{k,n:10,need:cl(Math.round(a.v.pk/10)+1,3,8)};
  if(k==='cv')return{k,n:5,need:cl(Math.ceil(a.v.cv/20+.01),2,4)};
  const f=k==='sa'?s=>rpSpat(s)==null?null:boardNo(s.arrowB,s.hand):rpSpd,A=L.filter(s=>f(s)!=null),G=A.filter(PK),m=mid((G.length>=5?G:A).map(f)),c=k==='sa'?Math.round(m):Math.round(m*2)/2,r=A.filter(s=>Math.abs(f(s)-c)<=1).length/A.length;
  return{k,c,n:10,need:cl(Math.round(r*10)+1,4,8)}}
const rpMt=p=>p.k==='pk'?`${p.n}投して、${p.need}投ポケットに入れる`:p.k==='sa'?`スパット${p.c}枚目に${p.n}投。${p.need}投通す`:p.k==='sv'?`${p.c.toFixed(1)}km/hで${p.n}投。${p.need}投そろえる`:`スペアを${p.n}回ねらって、${p.need}回取る`;
const rpMd=p=>p.k==='pk'?'1投目だけを数えます。':p.k==='sa'?'左右1枚までのずれは合格です。':p.k==='sv'?'上下1km/hまでの違いは合格です。':'ゲームをしながら挑戦します。';
/* ミッションの仕組みを、そのまま使う */
const prDef=p=>({k:'pr',t:'練習：'+RPW[p.k][0],d:rpMt(p),n:p.n,st:[p.need,99,99],ok:s=>p.k==='pk'?known(s)||s.gt?PK(s):null:p.k==='sa'?s.gt?false:rpSpat(s)==null?null:Math.abs(boardNo(s.arrowB,s.hand)-p.c)<=1:rpSpd(s)==null?null:Math.abs(s.speed-p.c)<=1.0001});
/* スペアの練習：投球の番号だけ覚えて、結果はスコア表から毎回読む（あとで本数を直しても合う） */
const prBall=id=>{const h=findBall(id);return h&&h.n>0&&!fresh(h.g.f[h.i],h.n)?h.g.f[h.i][h.n]:null};
function prSync(R){if(R&&R.pr&&R.pr.k==='cv')R.L=R.ids.map(prBall).filter(b=>b&&!b.u).slice(0,R.pr.n).map(b=>!b.l)}
function prShot(id,R){if(R.done||R.ids.includes(id)||!prBall(id))return paintMs();R.ids.push(id);prSync(R);if(R.L.length>=R.pr.n)prEnd(R);save();paintMs()}
function prEnd(R){const ok=R.L.filter(Boolean).length>=R.pr.need;R.done=1;R.st=ok?1:0;if(ok)S.prc=Object.fromEntries([...Object.entries(S.prc||{}).slice(-23),[`${R.pr.m}/${R.pr.k}`,Date.now()]]);setTimeout(()=>msFx({t:'練習メニュー'},R.st,null,false,`${R.L.length}${R.pr.k==='cv'?'回':'投'}中 ${R.L.filter(Boolean).length}${R.pr.k==='cv'?'回':'投'}`),900)}
function prGo(p,m){
  if(plDone()){planAsk('play');return}
  if(p.k==='cv'&&S.count==='off'){toast('設定で「カメラで測った投球」を「スコアに入れる」にすると、挑戦できます');return}
  if(S.ms&&!S.ms.done&&S.ms.L&&S.ms.L.length&&!confirm('いま挑戦中のミッションをやめて、この練習を始めますか？'))return;
  S.ms={k:'pr',w:tw(),ids:[],L:[],g:null,pr:{...p,m:rpKey(m)}};save();paintMs();goCam()}
function prCard(p,m){
  const R=S.ms&&S.ms.pr&&S.ms.pr.k===p.k&&!S.ms.done?S.ms:null,q=R?R.pr:p,c=el('div',`card msc${R?' on':''}`),b=el('button',R?'sub':'big',R?'やめる':'この練習でPLAY'),ok=(S.prc||{})[`${rpKey(m)}/${p.k}`];prSync(R);
  c.append(el('b','',rpMt(q)),el('em','rpok',ok?'クリア済み':''),el('p','',rpMd(q)+'合格したかは、自動で判定します。'));if(R){const g=el('button','big','続きをPLAY');g.onclick=()=>goCam();c.append(el('p','now',`挑戦中　${R.L.length}/${q.n}　成功 ${R.L.filter(Boolean).length}`),g)}
  b.onclick=()=>{if(R){S.ms=null;save();paintMs();render(0)}else prGo(p,m)};c.append(b);return c}
const rpBtn=()=>{const b=el('button','sub mob','上達レポート');b.append(el('i','','›'));b.onclick=()=>go('rep');return b};
const rpT=m=>{const d=new Date(m);return`${d.getFullYear()}年${d.getMonth()+1}月`};
/* 上のひとことの中身。画面と画像の両方で使う */
function rpHead(a,b,w){
  const H=[];if(w.good)H.push(['スコア','文句なし！',`平均 ${a.v.av.toFixed(1)}点${w.D.av&&w.D.av.d>0?`（先月より ↑${w.D.av.d.toFixed(1)}点）`:''}`]);
  if(w.up&&!(w.good&&w.up.k==='av'))H.push(['一番伸びた所',w.up.t,`${rpF(w.up,b.v[w.up.k])}${w.up.u} → ${rpF(w.up,a.v[w.up.k])}${w.up.u}`]);else if(!w.good&&b)H.push(['先月とくらべて','大きく伸びた所はありません','']);
  if(!w.good)H.push(w.next?['次の課題',w.next.t,RPW[w.next.k][1]]:['次の課題','特にありません','今の投げ方を続けましょう。']);return H}
function paintRep(){
  const L=$('repList'),now=rpM0(Date.now()),one=rpOne(),old=Math.min(now,...one.map(s=>rpM0(s.t)),...DB.games.filter(g=>!empty(g)).map(g=>rpM0(g.t))),m=Plan.paid()?Math.min(now,Math.max(old,ST.m||now)):now,A=[backBtn()],nv=el('div','rpn'),mv=(t,n,x,off)=>{const b=el('button','sub',t);b.setAttribute('aria-label',x);b.disabled=off;b.onclick=()=>{ST={...ST,m:rpMv(m,n)};history.replaceState({...ST,d:DEP},'');paintRep()};return b};
  nv.append(mv('‹',-1,'前の月',m<=old||!Plan.paid()),el('b','',rpT(m)),mv('›',1,'次の月',m>=now));A.push(el('h2','','上達レポート'),nv);const a=rpCalc(m);
  if(a.n<RPN){const c=el('div','card rph');c.append(el('small','',m===now?'今月のレポート':'この月のレポート'),el('b','',m===now?`あと${RPN-a.n}投で出せます`:'投球が足りません'),el('p','',m===now?`いま${a.n}投です。カメラで投げた、1投目の数です。`:`${a.n}投でした。${RPN}投から出せます。`));A.push(c);if(m===now){const g=el('button','big','PLAY');g.onclick=()=>goCam();A.push(g)}L.replaceChildren(...A);return}
  const b0=rpCalc(rpMv(m,-1)),b=b0.n>=RPN?b0:null,w=rpSay(a,b);
  for(const[s,t,x]of rpHead(a,b,w)){const c=el('div',`card rph${t==='文句なし！'?' gd':''}`);c.append(el('small','',s),el('b','',t));if(x)c.append(el('p','',x));A.push(c)}
  if(!Plan.paid()){A.push(lockBox('rep'),adBox());L.replaceChildren(...A);return}
  if(w.next&&m===now)A.push(el('h2','','練習メニュー'),prCard(rpMenu(w.next.k,a),m));
  A.push(el('h2','',b?'先月とくらべる':'今月の数字'.replace('今月',m===now?'今月':'この月')));const g=el('div','card rpg');
  for(const q of RPK){const r=el('div'),v=el('b','',rpF(q,a.v[q.k])),d=w.D[q.k];v.append(el('small','',q.u));r.append(el('span','',q.t),v,el('em',d?d.c:'',d?d.t:''),el('small','',d?`先月 ${rpF(q,b.v[q.k])}${q.u}`:''),el('p','',q.d));g.append(r)}
  A.push(g,el('p','note',`カメラで投げた${a.n}投と、${a.g}ゲームから出しました。${b?'':'先月の投球が20投より少ないので、くらべられません。'}${a.n<50||b&&b.n<50?'投球が少ない間は、数字が大きく動きます。':''}過去の動画は入れていません。`));
  const rw=el('div','row'),sv=el('button','sub','画像で保存'),sd=el('button','sub','送る'),fn=`strikon_report_${rpKey(m)}.png`;sv.onclick=async()=>{const z=await rpPic(a,b,w);if(z)saveFile(z,fn)};sd.hidden=!canSend;sd.onclick=async()=>{const z=await rpPic(a,b,w);if(z)try{await navigator.share({files:[new File([z],fn,{type:'image/png'})]})}catch(e){if(e.name!=='AbortError')alert('送る画面を開けませんでした。「画像で保存」を使ってください。')}};rw.append(sv,sd);A.push(rw);L.replaceChildren(...A)}
async function rpPic(a,b,w){
  const W=1080,H=1350,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d'),F=(s,k=700)=>x.font=`${k} ${s}px system-ui,sans-serif`,box=(X,Y,w,h)=>{x.beginPath();x.roundRect?x.roundRect(X,Y,w,h,20):x.rect(X,Y,w,h);x.fillStyle=TC.panel;x.fill();x.strokeStyle=TL.edge;x.lineWidth=3;x.stroke()};
  x.fillStyle=TC.bg;x.fillRect(0,0,W,H);try{await logo.decode()}catch(e){}if(logo.naturalWidth)x.drawImage(logoNow(),40,34,440,440*logo.naturalHeight/logo.naturalWidth);
  x.textAlign='right';x.fillStyle=TC.ink;F(44,800);x.fillText('上達レポート',W-44,84);x.fillStyle=TC.mute;F(34,600);x.fillText(rpT(a.m),W-44,134);
  const Q=rpHead(a,b,w).slice(0,2),bw=(W-80-24*(Q.length-1))/Q.length;x.textAlign='left';Q.forEach(([s,t,d],i)=>{const X=40+i*(bw+24);box(X,190,bw,216);x.fillStyle=TC.mute;F(28,600);x.fillText(s,X+28,240);x.fillStyle=TC.ink;F(t.length>9?38:50,800);x.fillText(t,X+28,312,bw-56);x.fillStyle=TC.mute;F(28,600);x.fillText(d,X+28,366,bw-56)});
  box(40,430,W-80,850);RPK.forEach((q,i)=>{const y=430+i*121,D=w.D[q.k];if(i){x.strokeStyle=TL.edge;x.globalAlpha=.35;x.lineWidth=2;x.beginPath();x.moveTo(68,y);x.lineTo(W-68,y);x.stroke();x.globalAlpha=1}
    x.textAlign='left';x.fillStyle=TC.ink;F(36);x.fillText(q.t,72,y+74);x.textAlign='right';F(54,800);const u=q.u;F(28,600);const uw=x.measureText(u).width;x.fillText(u,760,y+76);F(54,800);x.fillText(rpF(q,a.v[q.k]),752-uw,y+78);
    if(D){x.fillStyle=D.c==='up'?(TC.light?'#0b7a43':'#5df0a6'):D.c==='down'?(TC.light?'#b0431a':'#ffb08a'):TC.mute;F(36,800);x.fillText(D.t,W-68,y+76,230)}});
  x.textAlign='right';x.fillStyle=TC.mute;F(26,600);x.fillText(b?'矢印は、先月との差':`${a.n}投・${a.g}ゲーム`,W-44,1322);return new Promise(r=>c.toBlob(r,'image/png'))}
