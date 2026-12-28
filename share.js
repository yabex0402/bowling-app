'use strict';
/* ---------- シェア ----------
   スマホの共有画面を開く。使えない機種では、画像の保存だけ */
const appUrl=()=>`${location.origin}${location.pathname}${S.rc?`?r=${S.rc}`:''}`,shTxt=t=>`${t}\n#STRIKON\n${appUrl()}`;
async function shGo(b,name,t){try{await navigator.share({files:[new File([b],name,{type:b.type})],text:shTxt(t)});return true}catch(e){if(e.name!=='AbortError')toast('共有の画面を開けませんでした。保存してから送ってください',4000);return false}}
/* 画像の土台。q＝正方形 */
async function shBase(q){
  const W=1080,H=q?1080:1920,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle=TC.bg;x.fillRect(0,0,W,H);const g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,TC.b1+'66');g.addColorStop(.5,TC.b1+'00');g.addColorStop(1,TC.b2+'66');x.fillStyle=g;x.fillRect(0,0,W,H);try{await logo.decode()}catch(e){}
  const lw=q?380:560,lh=logo.naturalWidth?lw*logo.naturalHeight/logo.naturalWidth:0,top=q?36:150;if(lh)x.drawImage(logoNow(),(W-lw)/2,top,lw,lh);
  const F=(s,k=800)=>x.font=`${k} ${s}px system-ui,"Noto Sans JP","Hiragino Sans",sans-serif`,T=(t,X,Y,s,col=TC.ink,k=800,al='center',mx=W-120)=>{x.textAlign=al;x.fillStyle=col;F(s,k);x.fillText(t,X,Y,mx)},box=(X,Y,w,h,r=26)=>{x.beginPath();x.roundRect?x.roundRect(X,Y,w,h,r):x.rect(X,Y,w,h);x.fillStyle=TC.panel;x.fill();x.strokeStyle=TL.edge;x.lineWidth=3;x.stroke()};
  T('#STRIKON',W/2,H-(q?30:110),34,TC.mute,700);return{c,x,W,H,T,F,box,y0:top+lh+(q?10:90),q,out:()=>new Promise(r=>c.toBlob(r,'image/png'))}}
/* スコア表を1段で描く */
function shFrames(B,g,X,Y,w,h){const{x,T}=B,U=sums(g),u=w/10.6;B.box(X,Y,w,h,14);g.f.forEach((F,i)=>{const x0=X+u*i,cw=i===9?u*1.6:u;if(i){x.strokeStyle=TL.edge;x.lineWidth=2;x.beginPath();x.moveTo(x0,Y);x.lineTo(x0,Y+h);x.stroke()}T(String(i+1),x0+cw/2,Y+h*.23,h*.17,TC.mute,600,'center',cw);T(F.map((_,n)=>mark(F,n)).join(''),x0+cw/2,Y+h*.57,h*.27,F[0]&&!F[0].l?TC.cyan:TC.ink,800,'center',cw-8);T(U[i]==null?'':String(U[i]),x0+cw/2,Y+h*.88,h*.25,TC.ink,800,'center',cw-6)})}
async function shGame(g,q){
  const B=await shBase(q),{T,box,W}=B,v=total(g),S1=g.f.flat().map(b=>byId(b.id)).filter(Boolean),M=S1.filter(s=>s.impact&&!s.gt),P=firsts(S1),m=g.m,t=tally([g]),av=(L,f,d)=>L.length?(L.reduce((a,s)=>a+f(s),0)/L.length).toFixed(d):'－';let y=B.y0+(q?40:60);
  T(`${day(g.t).replace(/（.*/,'')}${g.vk==='m'?'　ランク戦':''}`,W/2,y,40,TC.mute,700);y+=q?200:330;T(String(v),W/2,y,q?230:340,TC.cyan,900);y+=q?56:90;T(over(g)?t.clean?'ノーミス！':v>=200?'200点こえ！':'スコア':'途中',W/2,y,q?44:58);y+=q?34:80;shFrames(B,g,50,y,W-100,q?170:200);y+=q?200:260;
  const D=[['球速',M.length?av(M,s=>s.speed,1):m&&m.c?(m.s/m.c).toFixed(1):'－','km/h'],['RPM',M.some(s=>s.rpm)?av(M.filter(s=>s.rpm),s=>s.rpm,0):m&&m.q?String(Math.round(m.r/m.q)):'－','rpm'],['ポケット率',P.length?String(pct(P.filter(isP).length,P.length)):m&&m.n?String(pct(m.k,m.n)):'－','%'],['ストライク',String(t.xs),'回']],bw=q?(W-100-60)/4:(W-120)/2,bh=q?190:260;
  D.forEach(([a,b,c],i)=>{const X=50+(q?i*(bw+20):(i%2)*(bw+20)),Y=y+(q?0:(i>>1)*(bh+20));box(X,Y,bw,bh);T(a,X+bw/2,Y+bh*.27,q?30:38,TC.mute,700,'center',bw-20);T(b,X+bw/2,Y+bh*.68,q?64:92,TC.ink,900,'center',bw-20);T(c,X+bw/2,Y+bh*.9,q?26:32,TC.mute,700,'center',bw-20)});return B.out()}
async function shVs(r,q,hide){
  const B=await shBase(q),{x,T,W}=B,me=myName()||'あなた',op=hide?'相手':r.n;let y=B.y0+(q?40:70);T(r.t||'対戦の結果',W/2,y,42,TC.mute,700);y+=q?150:260;T(r.r==='w'?'勝ち！':r.r==='l'?'負け':'引き分け',W/2,y,q?130:190,r.r==='w'?TC.cyan:TC.ink,900);y+=q?50:120;
  const row=(n,v,f,col)=>{const h=q?290:400;B.box(50,y,W-100,h);x.fillStyle=col;x.fillRect(50,y+26,10,h-52);T(n,90,y+(q?80:110),q?48:60,TC.ink,800,'left',560);T(String(v),W-90,y+(q?95:130),q?92:120,TC.ink,900,'right',340);if(f)shFrames(B,{f},80,y+(q?125:180),W-160,q?135:180);y+=h+(q?18:40)};row(me,r.m,r.f,'#35a2ff');row(op,r.o,r.of,'#c04dff');return B.out()}
async function shBig(o,q){ // o：{s 小さい字, t 大きい字, c 色, m バッジの字, p 下の字}
  const B=await shBase(q),{x,T,W,H}=B,cy=q?H*.47:H*.44,R=q?190:270,g=x.createRadialGradient(W/2,cy,10,W/2,cy,R*1.9);g.addColorStop(0,o.c+'aa');g.addColorStop(1,o.c+'00');x.fillStyle=g;x.fillRect(0,cy-R*2,W,R*4);
  x.beginPath();if(o.k==='rk')for(const[i,[a,b]]of[[0,-1],[.87,-.64],[.87,.24],[0,1],[-.87,.24],[-.87,-.64]].entries())i?x.lineTo(W/2+a*R,cy+b*R):x.moveTo(W/2+a*R,cy+b*R);else x.arc(W/2,cy,R,0,7);x.closePath();const z=x.createLinearGradient(W/2-R,cy-R,W/2+R,cy+R);z.addColorStop(0,'#fff');z.addColorStop(.35,o.c);z.addColorStop(1,'#1a1030');x.fillStyle=z;x.fill();x.strokeStyle='#fff';x.lineWidth=8;x.stroke();if(o.m)T(o.m,W/2,cy+R*.2,R*.55,'#fff',900,'center',R*1.6);
  T(o.s,W/2,B.y0+(q?44:110),q?50:62,TC.mute,700);T(o.t,W/2,cy+R+(q?120:200),q?84:120,TC.ink,900);T(o.p||'',W/2,cy+R+(q?180:290),q?40:50,TC.mute,700);return B.out()}
/* 形を選んで、見てからシェアする */
function shSheet(name,txt,make,opt){
  if($('sheet'))return;const o=el('div'),d=el('div'),im=el('img','shp'),go=el('button','big',canSend?'シェアする':'画像で保存'),sv=el('button','sub','画像で保存'),x=el('button','sub','閉じる');let q=false,hd=true,b=null,u='',tk=0;o.id='sheet';d.setAttribute('role','dialog');d.setAttribute('aria-label','シェア');im.alt='シェアする画像';
  const sg=el('div'),h2=el('div'),draw=async()=>{const k=++tk;go.disabled=sv.disabled=true;const z=await make(q,hd);if(k!==tk||!o.isConnected)return;b=z;if(u)URL.revokeObjectURL(u);u=URL.createObjectURL(z);im.src=u;go.disabled=sv.disabled=false},p=()=>{sg.replaceChildren(segOf([['t','縦長（ストーリー）'],['s','正方形']],q?'s':'t',v=>{q=v==='s';p();draw()},'形'));if(opt)h2.replaceChildren(segOf([['h','相手の名前をかくす'],['n','出す']],hd?'h':'n',v=>{hd=v==='h';p();draw()},'相手の名前'))};p();
  go.onclick=()=>canSend?shGo(b,`strikon_${name}.png`,txt):saveFile(b,`strikon_${name}.png`);sv.onclick=()=>saveFile(b,`strikon_${name}.png`);sv.hidden=!canSend;x.onclick=()=>history.back();d.append(el('h2','','シェア'),sg,h2,im,go,sv,x);o.append(d);o.onclick=e=>{if(e.target===o)history.back()};document.body.append(o);ovl(()=>{if(u)URL.revokeObjectURL(u);o.remove()});draw()}
const shBtn=(t,f)=>{const b=el('button','sub shb');b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M5 12v8h14v-8"/></svg>';b.append(t);b.onclick=f;return b};
const shGameBtn=g=>shBtn('この結果をシェア',()=>shSheet(`score_${total(g)}`,`ボウリングで${total(g)}点でした！`,q=>shGame(g,q)));
const shBadge=b=>shSheet('badge_'+b[0],`バッジ「${b[3]}」を取りました！`,q=>shBig({s:'バッジを取りました',t:b[3],c:['#35a2ff','#a45bff','#ffb93d','#2fdc8a','#ff6a6a','#ff6ad5','#ff6fb0'][[...new Set(BADGES.map(x=>x[1]))].indexOf(b[1])%7],m:b[2],p:myName()},q));
const shRank=r=>shSheet('rank',`ランク戦で「${RK[r.i][0]}」になりました！`,q=>shBig({k:'rk',s:szName(szKey()),t:RK[r.i][0],c:RK[r.i][2],p:myName()},q));

/* ---------- 紹介コード ----------
   紹介された人が、カメラで1ゲーム記録したら1人と数える */
const RCH='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',rcOk=c=>/^[A-Z0-9]{6}$/.test(c||'');
async function refMake(){if(rcOk(S.rc))return S.rc;const{fs,db}=await vsDb();for(let i=0;i<4;i++){const c=Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>RCH[x%RCH.length]).join('');try{await fs.setDoc(fs.doc(db,'refs',c),{uid:Cloud.user.uid,at:fs.serverTimestamp()});S.rc=c;save();return c}catch(e){if(i===3||!/permission/.test(e&&e.code))throw e}}}
async function refCount(){const{fs,db}=await vsDb();const q=await fs.getDocs(fs.query(fs.collection(db,'refd'),fs.where('by','==',Cloud.user.uid),fs.limit(300)));S.rcn=q.size;S.rct=Date.now();save();checkBadges(true,400);return S.rcn}
/* 紹介された側：コードを入れてから、カメラで1ゲーム終わったら届ける */
let refB=false;async function refCheck(){if(refB||S.rdn||!rcOk(S.rin)||!Cloud.user||!camGames().length)return;refB=true;try{const{fs,db}=await vsDb(),d=await fs.getDoc(fs.doc(db,'refs',S.rin)),by=d.exists()&&d.data().uid;if(!by||by===Cloud.user.uid){delete S.rin;save();toast(by?'自分の紹介コードは使えません':'その紹介コードは見つかりませんでした',4000)}else{await fs.setDoc(fs.doc(db,'refd',Cloud.user.uid),{by,code:S.rin,at:fs.serverTimestamp()});S.rdn=1;save();checkBadges(true,1500)}}catch(e){if(/permission/.test(e&&e.code)){S.rdn=2;save()}}refB=false}
function paintRef(){
  const L=$('refList'),A=[backBtn(),el('h2','','友だちを紹介する')];if(!Cloud.user){const b=el('button','big','ログインする');b.onclick=()=>goProf('ac');A.push(el('p','','紹介には、ログインが必要です。'),b);if(Cloud.was()&&!Cloud.ready)Cloud.load().then(()=>{if(ST.v==='ref')paintRef()})}
  else{const c=el('div','card vcd'),n=el('p','',`紹介した人数：${S.rcn||0}人`),k=el('b','',S.rc||'……');c.append(el('small','','あなたの紹介コード'),k,n);A.push(c);const s=shBtn('紹介する',async()=>{const t=`STRIKONは、スマホで投球を分析できるボウリングアプリです。紹介コード：${S.rc}`;if(navigator.share)navigator.share({text:shTxt(t)}).catch(()=>{});else{try{await navigator.clipboard.writeText(shTxt(t));toast('コピーしました')}catch(e){toast(`紹介コード：${S.rc}`,5000)}}});s.className='big shb';s.disabled=!S.rc;A.push(s,el('p','note','友だちがこのコードで始めて、カメラで1ゲーム記録すると、1人と数えます。1人・3人・10人・30人で、バッジがもらえます。友だちにも、限定バッジが1つ付きます。'));
    refMake().then(c=>{k.textContent=c;s.disabled=false;return refCount()}).then(v=>{n.textContent=`紹介した人数：${v}人`}).catch(e=>{if(!S.rc)k.textContent='－';toast(vsMsg(e),4000)})}
  A.push(el('h2','','紹介された方'));if(S.rdn)A.push(el('p','',S.rdn===1?'✓ 紹介を受け取りました。':'紹介は、もう使っています。'));else if(rcOk(S.rin))A.push(el('p','',`紹介コード ${S.rin} を入れました。カメラで1ゲーム記録すると、バッジがもらえます（ログインが必要です）。`));
  else if(camGames().length>3)A.push(el('p','note','紹介コードは、始めたばかりの人だけが使えます。'));else{const f=el('form','vsj'),l=el('label','','紹介コード'),i=el('input'),b=el('button','sub','決定');i.maxLength=8;i.autocomplete='off';i.autocapitalize='characters';l.append(i);f.append(l,b);f.onsubmit=e=>{e.preventDefault();const c=i.value.normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g,'');if(!rcOk(c)){toast('6文字のコードを入れてください');return}S.rin=c;save();paintRef();refCheck()};A.push(f)}
  L.replaceChildren(...A)}
/* リンク（?r=コード）から来た人 */
function refBoot(){const m=/[?&]r=([A-Z0-9]{6})\b/.exec(location.search);if(!m)return;history.replaceState(history.state,'',location.pathname);if(!S.rin&&!S.rdn&&camGames().length<=3&&m[1]!==S.rc){S.rin=m[1];save()}}

/* ---------- ランキング ----------
   全国と都道府県の表に、自分の分だけを書く。上位100人と、自分の前後2人を出す */
const rkBoards=()=>{const k=szKey(),b=[k];if(S.fg!=='off'&&ctOk(S.ct)&&pfOk(S.ct,S.pf))b.push(`${k}-${S.ct}-${S.pf}`);return b};
async function rankPut(){
  if(!Cloud.user||!Plan.paid())return;const r=rkNow(),z=szNow();if(!r||r.w)return;const B=rkBoards(),on=S.fg!=='off'&&ctOk(S.ct),v={n:myName()||'名前なし',ic:myPick('ic')[0],tt:myPick('tt')[0],bn:myPick('bn')[0],ct:on?S.ct:'',pf:on?pfOk(S.ct,S.pf):0,s:r.s,w:z.w,l:z.l},j=JSON.stringify([B,v]);if(S.rkp&&S.rkp.j===j)return;
  try{const{fs,db}=await vsDb(),u=Cloud.user.uid;for(const o of S.rkp&&S.rkp.b||[])if(!B.includes(o)&&o.startsWith(szKey()))await fs.deleteDoc(fs.doc(db,'ranks',o,'p',u)).catch(()=>{});for(const b of B)await fs.setDoc(fs.doc(db,'ranks',b,'p',u),{...v,at:fs.serverTimestamp()});S.rkp={j,b:B};save(1);for(const k in rkC)delete rkC[k]}catch(e){}}
const rkC={},rkRow=(id,v)=>({id,n:nameOut([...String(v.n||'')].slice(0,12).join('')||'名前なし'),ic:ICONS.find(x=>x[0]===v.ic)||ICONS[0],bn:BANS.find(x=>x[0]===v.bn)||BANS[0],tt:titleOf(v.tt),ct:ctOk(v.ct),pf:pfOk(ctOk(v.ct),v.pf),s:num(v.s,0,340)?v.s:0,w:v.w|0,l:v.l|0});
async function rankGet(b){
  const h=rkC[b];if(h&&Date.now()-h.t<6e5)return h;const{fs,db}=await vsDb(),u=Cloud.user.uid,C=fs.collection(db,'ranks',b,'p'),ls=q=>{const A=[];q.forEach(d=>A.push(rkRow(d.id,d.data())));return A},dn=(a,c)=>c.s-a.s;
  const T=ls(await fs.getDocs(fs.query(C,fs.orderBy('s','desc'),fs.limit(100)))).sort(dn).slice(0,100),r={t:Date.now(),T,me:null},i=T.findIndex(x=>x.id===u);
  if(i>=0)r.me={i,A:T.slice(Math.max(0,i-2),i),x:T[i],B:T.slice(i+1,i+3)};else{const d=await fs.getDoc(fs.doc(db,'ranks',b,'p',u));if(d.exists()){const x=rkRow(u,d.data()),n=(await fs.getCountFromServer(fs.query(C,fs.where('s','>',x.s)))).data().count,A=ls(await fs.getDocs(fs.query(C,fs.where('s','>',x.s),fs.orderBy('s','asc'),fs.limit(2)))).sort(dn).slice(-2),D=ls(await fs.getDocs(fs.query(C,fs.where('s','<=',x.s),fs.orderBy('s','desc'),fs.limit(3)))).sort(dn).filter(q=>q.id!==u).slice(0,2);r.me={i:n,A,x,B:D}}}
  return rkC[b]=r}
async function rankFr(){const h=rkC.fr;if(h&&Date.now()-h.t<6e5)return h;const{fs,db}=await vsDb(),A=[],k=szKey();for(const u of[Cloud.user.uid,...(S.frd||[]).slice(0,40)]){try{const d=await fs.getDoc(fs.doc(db,'ranks',k,'p',u));if(d.exists())A.push(rkRow(u,d.data()))}catch(e){}}A.sort((a,b)=>b.s-a.s);const i=A.findIndex(x=>x.id===Cloud.user.uid);return rkC.fr={t:Date.now(),T:A,me:i<0?null:{i,A:A.slice(Math.max(0,i-2),i),x:A[i],B:A.slice(i+1,i+3)}}}
let rkT='all';
function paintRank(){
  const L=$('rankList'),A=[backBtn(),el('h2','',`ランキング（${szName(szKey())}）`)],pf=ctOk(S.ct)&&pfOk(S.ct,S.pf);if(!Cloud.user){const b=el('button','big','ログインする');b.onclick=()=>goProf('ac');L.replaceChildren(...A,el('p','','ランキングには、ログインが必要です。'),b);return}
  A.push(segOf([['all','全国'],['pf',pf?PREF[S.ct][S.pf-1]:'都道府県'],['fr','フレンド']],rkT,v=>{rkT=v;paintRank()},'範囲'));const B=el('div','rkl2');A.push(B);L.replaceChildren(...A);
  if(rkT==='pf'&&(!pf||S.fg==='off')){const b=el('button','sub','ホームを決める');b.onclick=()=>{goProf('ic');ST.hm=1;paintSet()};B.append(el('p','note',pf?'ホームを「見せる」にすると、都道府県のランキングに出ます。':'プロフィールでホームを決めると、都道府県のランキングに出ます。'),b);return}
  const row=(x,i,me)=>{const d=el('div','rkr'+(me?' me':'')+(i<3?' t'+(i+1):'')),n=el('div');banOn(d,x.bn);n.append(el('b','',x.n),el('span','',[x.ct?homeTxt(x.ct,x.pf):'',x.tt[1]].filter(Boolean).join('　')));d.append(el('i','',i+1),iconEl(x.ic),n,rkEl({i:rkOf(x.s)}),el('strong','',x.s.toFixed(1)));return d};
  B.append(el('p','note','読み込んでいます…'));const k=rkT;(async()=>{await rankPut();return k==='fr'?rankFr():rankGet(k==='all'?szKey():`${szKey()}-${S.ct}-${S.pf}`)})().then(r=>{if(ST.v!=='rank'||rkT!==k)return;const O=[];
    if(r.me){const m=r.me,c=el('div','card rkm2'),up=m.A.at(-1);c.append(el('b','',`あなたは ${m.i+1}位`),el('p','',up?`あと ${Math.max(.1,up.s-m.x.s+.1).toFixed(1)} で、上の人をぬけます`:'いま1位です！'));O.push(c);if(m.i>=5)O.push(...m.A.map((x,j)=>row(x,m.i-m.A.length+j)),row(m.x,m.i,1),...m.B.map((x,j)=>row(x,m.i+1+j)))}
    else{const q=rkNow();O.push(el('p','note',!Plan.paid()?'有料版でランク戦をすると、ランキングに出ます。':q&&!q.w?'まだ、のっていません。少し待ってから開いてください。':'ランク戦でランクが決まると、ランキングに出ます。'))}
    O.push(el('h2','',k==='fr'?'フレンド':'上位100人'));if(!r.T.length)O.push(el('p','note',k==='fr'?'フレンド対戦をした人が、ここに出ます。':'まだだれもいません。'));O.push(...r.T.map((x,i)=>row(x,i,x.id===Cloud.user.uid)));B.replaceChildren(...O,el('p','note','10分ごとに新しくなります。'))}).catch(e=>{if(ST.v==='rank')B.replaceChildren(el('p','err',/permission/.test(e&&e.code)?'ランキングは、まだ準備中です。':vsMsg(e)))})}
