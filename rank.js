'use strict';
/* ---------- ランク ----------
   強さ＝カメラで記録した最新30ゲームの平均 ＋ ランク戦の勝ち負け分（±30まで）。
   1〜3月・4〜6月・7〜9月・10〜12月で1シーズン。変わると、勝ち負け分だけが0に戻る */
const RK=[['ブロンズ',0,'#c98a5a',2],['シルバー',160,'#b9c4d6',3],['ゴールド',175,'#ffd257',4],['プラチナ',190,'#5fe0d0',5],['ダイヤ',205,'#6fb4ff',6],['レジェンド',220,'#ff7adf',8]],RKN=30;
const rkOf=v=>{let i=0;RK.forEach((r,n)=>{if(v>=r[1])i=n});return i};
const szKey=(t=Date.now())=>{const d=new Date(t);return`${d.getFullYear()}Q${Math.floor(d.getMonth()/3)+1}`},szName=k=>{const[y,q]=k.split('Q');return k<'2027Q1'?'プレシーズン':`${y}年 ${['1〜3','4〜6','7〜9','10〜12'][q-1]}月`},SZT=['冬','春','夏','秋'];
/* S.sz＝いまのシーズン {k, n:測定で終わった数, d:測定に必要な数, w,l,t, hi:一番高かったランク} */
function szNow(){
  const k=szKey(),z=S.sz;if(z&&z.k===k)return z;
  if(z&&z.hi>=0&&z.k>='2027Q1')S.stt=[...(S.stt||[]).filter(x=>x!==`s${z.k}-${z.hi}`),`s${z.k}-${z.hi}`].slice(-12);
  if(z)S.va=0;S.sz={k,n:0,d:z&&z.n>=z.d?3:10,w:0,l:0,t:0,hi:-1};save();return S.sz}
/* シーズンの限定称号：s2027Q1-4 → 2027冬 ダイヤ */
const szTitle=id=>{const m=/^s(20\d\d)Q([1-4])-([0-5])$/.exec(id||'');return m?[id,`${m[1]}${SZT[m[2]-1]} ${RK[m[3]][0]}`,'','']:null},myTitles=()=>(S.stt||[]).map(szTitle).filter(Boolean);
const titleOf=id=>TITLES.find(x=>x[0]===id)||szTitle(id)||TITLES[0];
const vsRt=()=>{const a=vsAv();if(a==null)return null;szNow();return+Math.min(330,Math.max(0,a+(num(S.va,-30,30)?S.va:0))).toFixed(1)};
function rkNow(){const s=vsRt();if(s==null)return null;const z=szNow();return z.n<z.d?{w:1,n:z.n,d:z.d,s}:{i:rkOf(s),s}}
const rkTxt=r=>!r?'':r.w?`ランク測定中 ${r.n}/${r.d}`:RK[r.i][0],rkEl=r=>{const e=el('span','rkb'+(r&&r.w?' wt':''),rkTxt(r));if(r&&!r.w)e.style.setProperty('--rk',RK[r.i][2]);return e};
/* 相手に送る形：'w3/10' か 'r4' */
const rkPack=()=>{const r=rkNow();return!r?'':r.w?`w${r.n}/${r.d}`:`r${r.i}`},rkUn=x=>{let m;return(m=/^w(\d{1,2})\/(\d{1,2})$/.exec(x||''))?{w:1,n:+m[1],d:+m[2]}:(m=/^r([0-5])$/.exec(x||''))?{i:+m[1]}:null};
/* 勝ち負けの点。強い人に勝つほど大きい。上のランクほど、負けた時に大きく下がる */
function rkDelta(r,a,b){const e=1/(1+Math.pow(10,(b-a)/60));return r==='w'?8*(1-e):r==='l'?-2*RK[rkOf(a)][3]*e:8*(.5-e)}
function vsRate(r,V,k,out){
  if(k!=='m'||r==='n')return;const z=szNow(),a=vsRt();if(a==null)return;const op=num(V.op.rt,0,340)?V.op.rt:a,tie=r==='d'&&out===3,d=tie?0:rkDelta(r,a,op);
  z[r==='w'?'w':r==='l'?'l':'t']++;S.va=+Math.max(-30,Math.min(30,(num(S.va,-30,30)?S.va:0)+d)).toFixed(1);if(z.n<z.d)z.n++;const b1=rkNow();S.vs.res.dr=`強さ ${d>=0?'＋':'−'}${Math.abs(d).toFixed(1)}`;
  if(b1&&!b1.w){z.hi=Math.max(z.hi,b1.i);if(z.c!==b1.i)S.vs.res.up=z.c==null?'new':b1.i>z.c?'up':'down',S.vs.res.rk=b1.i;z.c=b1.i}save()}
/* ランクが決まった・変わった時の演出 */
function rkFx(res){if(!res||!res.up)return;const u=res.up;delete res.up;save();const[n,,c]=RK[res.rk],o=el('div'),d=el('div');o.id='mfx';o.className='rkfx';o.style.setProperty('--rk',c);o.setAttribute('role','status');d.append(el('span','',u==='new'?'あなたのランクは':u==='up'?'ランクアップ！':'ランクが変わりました'),el('i','rkm'),el('b','',n),el('p','',u==='down'?'また上げていきましょう':szName(szKey())));o.append(d);const f=()=>o.remove();o.onclick=f;document.body.append(o);if(u!=='down')se('strike');setTimeout(f,5200)}

/* ---------- 回数・制限 ---------- */
const RKD=3,rkDay=()=>{if(!S.rk||S.rk.d!==today())S.rk={d:today(),n:0,u:[]};return S.rk},WK=7*864e5;
const pnL=()=>(S.pn||[]).filter(t=>t>Date.now()-WK);
function pnAdd(){const L=S.pn=[...pnL(),Date.now()],n=L.length;if(n>=5)S.ps=Date.now()+7*864e5;else if(n>=3)S.ps=Date.now()+864e5;save();return n===2?'切断や途中でやめる事が続いています。あと1回で、ランク戦が24時間できなくなります。':n>=3?`ランク戦は、${when(S.ps)}までできません。`:'途中でやめる・切断・時間切れは、負けになります。1週間に3回で、24時間できなくなります。'}
/* ランク戦ができない理由。できる時は '' */
function rkStop(){
  const b=Cloud.ban||{};if(b.stop===1)return'ランク戦は、管理者が止めています。';if(b.stop>Date.now())return`ランク戦は、管理者が止めています（${when(b.stop)}まで）。`;
  if(S.ps>Date.now())return`切断や途中でやめる事が続いたため、${when(S.ps)}までランク戦はできません。フレンド対戦はできます。`;if(rkDay().n>=RKD)return`ランク戦は、1日${RKD}ゲームまでです。また明日どうぞ。`;return''}

/* ---------- 不正の疑い ----------
   自動では止めない。点が高い時だけ、管理者に知らせる */
function susCalc(){
  const G=DB.games.filter(g=>g.vk==='m'&&over(g)).slice(0,12),C=camGames().slice(-24).map(d=>d.v),W=[];let pt=0;const add=(n,t)=>{pt+=n;W.push(t)};
  const v=G.slice(0,5).map(total);if(v.length>=4&&Math.max(...v)-Math.min(...v)<=2)add(3,`同じ点が続く（${v.join('・')}）`);
  const L=DB.shots.filter(s=>!s.v&&!s.gt&&s.p.length>8).slice(0,24);let m=0;for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){if(Math.abs(L[i].speed-L[j].speed)>.06)continue;let e=0;for(const f of[12,22,32,42,52,58])e=Math.max(e,Math.abs(moX(L[i].p,f)-moX(L[j].p,f)));if(e<.12)m++}if(m>=3)add(5,`ほとんど同じ線が${m}組`);
  if(C.length>=12){const a=C.slice(-3),b=C.slice(0,-3),x=a.reduce((p,q)=>p+q)/3,y=b.reduce((p,q)=>p+q)/b.length;if(x>=220&&x-y>=50)add(3,`急に上がった（平均${y.toFixed(0)}→${x.toFixed(0)}）`)}
  const I=[];for(let i=1;i<Math.min(L.length,16);i++){const d=(L[i-1].t-L[i].t)/1000;if(d<600)I.push(d)}if(I.length>=8){const a=I.reduce((p,q)=>p+q)/I.length,s=Math.sqrt(I.reduce((p,q)=>p+(q-a)**2,0)/I.length);if(s<1.5)add(3,`投げる間隔がいつも同じ（${a.toFixed(0)}秒）`);if(I.filter(d=>d<9).length>=3)add(3,'投げる間隔が早すぎる')}
  const X=(S.fxl||[]).slice(-5);if(X.length>=4&&X.every(x=>x>=2))add(2,'毎試合、2回とも修正');const H=G.slice(0,3).filter(g=>g.f.flat().filter(b=>b.h).length>=4).length;if(H>=2)add(3,'手で入れた球が多い');
  const O=(S.opl||[]).slice(-10),mx=Math.max(0,...O.map(u=>O.filter(x=>x===u).length));if(O.length>=8&&mx>=5)add(2,`同じ相手とばかり（10試合中${mx}）`);return{pt,why:W.join('／')}}
async function susSend(){try{const r=susCalc();if(r.pt<3||S.skd===today()+r.pt)return;const{fs,db}=await vsDb();await fs.setDoc(fs.doc(db,'checks',Cloud.user.uid),{n:myName()||'名前なし',pt:r.pt,why:r.why.slice(0,390),at:fs.serverTimestamp()});S.skd=today()+r.pt;save()}catch(e){}}

/* ---------- 名前の確かめ ---------- */
const BADN=new TextDecoder().decode(Uint8Array.from(atob('44G+44KT44GTLOOBoeOCk+OBkyzjgaHjgpPjgb0s44Gh44KT44Gh44KTLOOBiuOBo+OBseOBhCzjgZvjgaPjgY/jgZks44GG44KT44GTLOOBjeOCk+OBn+OBvizjgYjjgaPjgaEs44KM44GE44G3LOOBk+OCjeOBmSzjgZPjgo3jgZcs44GX44GtLOatu+OBrSzmrrrjgZks5q66LOOBjeOBoeOBjOOBhCzjgZfjgofjgYbjgYzjgYQs44GL44Gf44KPLOOBsuOBqOOCieODvCzjgarjgaHjgZksZnVjayxzaGl0LGNvY2sscHVzc3ksbmlnZ2VyLG5pZ2dhLHJhcGUscG9ybixzZXgsaGl0bGVyLG5hemksYml0Y2gsZGljaw=='),c=>c.charCodeAt(0))).split(',');
const nmKey=s=>s.normalize('NFKC').toLowerCase().replace(/[\u30a1-\u30f6]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60)).replace(/[\s_\-.・･*＊★☆♪~〜ー!！?？'"`|/\\()（）\[\]]/g,'').replace(/0/g,'o').replace(/1/g,'i').replace(/3/g,'e').replace(/@/g,'a').replace(/\$/g,'s'),BADK=BADN.map(nmKey);
/* だめな時は理由。よければ '' */
function nameBad(s){const k=nmKey(s);if(/運営|公式|管理者|開発者/.test(s)||/strikon|admin|official/.test(k))return'運営とまちがえる名前は使えません';if(BADK.some(b=>b.length>1&&(b==='しね'?k.startsWith(b):k.includes(b))))return'その名前は使えません';if(/https?:|www\.|\.com|\d{7,}/i.test(s.normalize('NFKC')))return'連絡先やアドレスは入れられません';return''}
const nameOut=s=>nameBad(s)?'名前なし':s;

/* ---------- 投げ方・ホーム（国と都道府県まで） ---------- */
const STY=[['st','ストローカー'],['cr','クランカー'],['lo','ローダウン'],['tw','ツーハンド'],['tl','サムレス'],['ot','その他']];
const PREF={JP:'北海道,青森県,岩手県,宮城県,秋田県,山形県,福島県,茨城県,栃木県,群馬県,埼玉県,千葉県,東京都,神奈川県,新潟県,富山県,石川県,福井県,山梨県,長野県,岐阜県,静岡県,愛知県,三重県,滋賀県,京都府,大阪府,兵庫県,奈良県,和歌山県,鳥取県,島根県,岡山県,広島県,山口県,徳島県,香川県,愛媛県,高知県,福岡県,佐賀県,長崎県,熊本県,大分県,宮崎県,鹿児島県,沖縄県'.split(','),
 US:'アラバマ,アラスカ,アリゾナ,アーカンソー,カリフォルニア,コロラド,コネチカット,デラウェア,フロリダ,ジョージア,ハワイ,アイダホ,イリノイ,インディアナ,アイオワ,カンザス,ケンタッキー,ルイジアナ,メイン,メリーランド,マサチューセッツ,ミシガン,ミネソタ,ミシシッピ,ミズーリ,モンタナ,ネブラスカ,ネバダ,ニューハンプシャー,ニュージャージー,ニューメキシコ,ニューヨーク,ノースカロライナ,ノースダコタ,オハイオ,オクラホマ,オレゴン,ペンシルベニア,ロードアイランド,サウスカロライナ,サウスダコタ,テネシー,テキサス,ユタ,バーモント,バージニア,ワシントン,ウェストバージニア,ウィスコンシン,ワイオミング,ワシントンD.C.'.split(','),
 KR:'ソウル,釜山,大邱,仁川,光州,大田,蔚山,世宗,京畿道,江原,忠清北道,忠清南道,全北,全羅南道,慶尚北道,慶尚南道,済州'.split(','),TW:'台北,新北,桃園,台中,台南,高雄,基隆,新竹,嘉義,その他'.split(','),CA:'アルバータ,ブリティッシュコロンビア,マニトバ,ニューブランズウィック,ニューファンドランド・ラブラドール,ノバスコシア,オンタリオ,プリンスエドワードアイランド,ケベック,サスカチュワン,準州'.split(','),AU:'ニューサウスウェールズ,ビクトリア,クイーンズランド,西オーストラリア,南オーストラリア,タスマニア,首都特別地域,北部準州'.split(',')};
const CCS='JP US KR TW HK MO CN TH VN PH MY SG ID IN AU NZ CA MX BR AR CL CO PE GB IE FR DE IT ES PT NL BE LU CH AT SE NO DK FI IS PL CZ SK HU RO BG GR TR UA EE LV LT HR SI RS IL SA AE QA KW BH OM EG MA ZA KE NG MN KH LA MM NP LK BD PK KZ UZ PR DO CR PA GT EC UY PY BO VE JM TT GU'.split(' ');
const ccName=(()=>{let d=null;try{d=new Intl.DisplayNames(['ja'],{type:'region'})}catch(e){}return c=>{try{return d?d.of(c):c}catch(e){return c}}})();
const flagOf=c=>/^[A-Z]{2}$/.test(c||'')?String.fromCodePoint(...[...c].map(x=>0x1f1e6+x.charCodeAt(0)-65)):'',ctOk=c=>CCS.includes(c)?c:'',pfOk=(c,p)=>PREF[c]&&num(p,1,PREF[c].length)&&p%1===0?p:0;
const homeTxt=(c,p,f=true)=>c?`${f?flagOf(c)+' ':''}${p?PREF[c][p-1]:ccName(c)}`:'';
/* プロフィールに出す入力欄 */
function homeForm(){
  const A=[],sel=(t,O,v,f)=>{const l=el('label','lab',t),s=el('select');for(const[k,x]of O){const o=el('option','',x);o.value=k;s.append(o)}s.value=v;s.onchange=()=>f(s.value);l.append(s);A.push(l)};
  sel('投げ方（なくてもOK）',[['','選ばない'],...STY],S.sy||'',v=>{S.sy=v;save()});sel('ホームの国（なくてもOK）',[['','選ばない'],...CCS.map(c=>[c,`${flagOf(c)} ${ccName(c)}`])],ctOk(S.ct),v=>{S.ct=v;S.pf=0;save();paintSet()});
  if(PREF[S.ct])sel(S.ct==='JP'?'都道府県':'州・地域',[['0','選ばない'],...PREF[S.ct].map((n,i)=>[String(i+1),n])],String(pfOk(S.ct,S.pf)),v=>{S.pf=+v;save()});
  if(S.ct)A.push(el('p','lab','対戦の時に、国旗とホームを'),segOf([['on','見せる'],['off','見せない']],S.fg==='off'?'off':'on',v=>{S.fg=v;save();paintSet()},'国旗'));return A}

/* ---------- 通報と、管理者の画面 ---------- */
const REPK=['名前が不適切','マナーが悪い','不正のうたがい'];
function repSheet(u,n,c){
  if($('sheet'))return;const o=el('div'),d=el('div');o.id='sheet';d.setAttribute('role','dialog');d.setAttribute('aria-label','通報');d.append(el('h2','',`${n}さんを通報する`),el('p','note','管理者が見て決めます。相手には知らせません。'));
  for(const k of REPK){const b=el('button','sub',k);b.onclick=async()=>{b.disabled=true;try{const{fs,db}=await vsDb();await fs.setDoc(fs.doc(db,'reps',`${u}_${Cloud.user.uid}`),{to:u,by:Cloud.user.uid,n,k,c:String(c||'').slice(0,24),at:fs.serverTimestamp()});S.bl=[...new Set([...(S.bl||[]),u])].slice(-100);save();toast('通報しました。この人とは、もう当たりません',3500)}catch(e){toast(/permission/.test(e&&e.code)?'もう通報しています':vsMsg(e),3500)}history.back()};d.append(b)}
  const x=el('button','sub','やめる');x.onclick=()=>history.back();d.append(x);o.append(d);o.onclick=e=>{if(e.target===o)history.back()};document.body.append(o);ovl(()=>o.remove())}
async function admBan(u,ch){const{fs,db}=await vsDb(),r=fs.doc(db,'bans',u),d=await fs.getDoc(r),o={stop:0,rank:false,name:'',...(d.exists()?d.data():{})};await fs.setDoc(r,{stop:ch.stop??o.stop,rank:ch.rank??o.rank,name:ch.name??o.name,at:fs.serverTimestamp()});if(ch.rank||ch.name||ch.stop===1){const k=szKey(),q=fs.doc(db,'ranks',k,'p',u),x=await fs.getDoc(q);if(x.exists()){const z=x.data();await fs.deleteDoc(q);if(z.ct&&z.pf)await fs.deleteDoc(fs.doc(db,'ranks',`${k}-${z.ct}-${z.pf}`,'p',u)).catch(()=>{})}}}
function admView(A){
  const B=el('div','tsb');A.push(el('h2','','通報・あやしい記録'),el('p','note','自動では止めません。見てから決めてください。'),B);
  const load=async()=>{B.replaceChildren(el('p','note','読み込んでいます…'));try{const{fs,db}=await vsDb(),P=new Map(),at=u=>{if(!P.has(u))P.set(u,{u,n:'',r:[],c:null});return P.get(u)};(await fs.getDocs(fs.query(fs.collection(db,'reps'),fs.limit(100)))).forEach(d=>{const v=d.data(),p=at(String(v.to));p.n=p.n||String(v.n||'');p.r.push([d.id,String(v.k||'')])});(await fs.getDocs(fs.query(fs.collection(db,'checks'),fs.limit(100)))).forEach(d=>{const v=d.data(),p=at(d.id);p.n=String(v.n||'')||p.n;p.c={pt:+v.pt||0,why:String(v.why||'')}});
      const L=[...P.values()].sort((a,b)=>b.r.length*2+(b.c?b.c.pt:0)-a.r.length*2-(a.c?a.c.pt:0));const BN=[];(await fs.getDocs(fs.query(fs.collection(db,'bans'),fs.limit(100)))).forEach(d=>{const v=d.data();if(v.stop===1||v.stop>Date.now()||v.rank||v.name)BN.push([d.id,v])});const bnE=BN.map(([u,v])=>{const d=el('div','item'),t=el('div','tsi'),b=el('button','del','もとに戻す');t.append(el('b','',v.name||u.slice(0,8)),el('span','',[v.name&&'名前を消した',v.rank&&'ランキング外',v.stop===1?'ずっと停止':v.stop>Date.now()&&`${when(v.stop)}まで停止`].filter(Boolean).join('・')));b.onclick=async()=>{if(!confirm('もとに戻しますか？'))return;try{await fs.deleteDoc(fs.doc(db,'bans',u));load()}catch(e){toast(vsMsg(e),4000)}};d.append(t,b);return d});
      B.replaceChildren(...(L.length?[]:[el('p','note','いまは何もありません。')]),...L.map(p=>{const d=el('div','card voi'),bt=(t,f)=>{const b=el('button','sub',t);b.onclick=async()=>{if(!confirm(`${p.n}さん：${t}。よろしいですか？`))return;try{await f();toast('決めました');load()}catch(e){toast(vsMsg(e),4000)}};return b},clr=async()=>{for(const[id]of p.r)await fs.deleteDoc(fs.doc(db,'reps',id));if(p.c)await fs.deleteDoc(fs.doc(db,'checks',p.u))};
        d.append(el('b','',p.n||'名前なし'));if(p.r.length)d.append(el('p','',`通報 ${p.r.length}件：${[...new Set(p.r.map(x=>x[1]))].join('・')}`));if(p.c)d.append(el('p','',`あやしい点数 ${p.c.pt}：${p.c.why}`));const g=el('div','two');g.append(bt('問題なし',clr),bt('名前を消す',async()=>{await admBan(p.u,{name:p.n});await clr()}),bt('ランキングから外す',async()=>{await admBan(p.u,{rank:true});await clr()}),bt('ランク戦を7日止める',async()=>{await admBan(p.u,{stop:Date.now()+7*864e5});await clr()}),bt('ランク戦をずっと止める',async()=>{await admBan(p.u,{stop:1});await clr()}));d.append(g);return d}),...(bnE.length?[el('p','lab','止めている人'),...bnE]:[]))}catch(e){B.replaceChildren(el('p','err',vsMsg(e)))}};load()}
