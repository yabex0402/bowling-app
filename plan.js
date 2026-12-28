'use strict';
/* ---------- 無料版と有料版 ----------
   ストアに出すまでは OPEN＝true で、全員が有料版と同じ状態。設定の「無料版で見る」で、無料版の動きを確かめられる */
const OPEN=true,PR={m:680,y:6800,trial:7},FREE={fr:10,days:14,ball:2,vid:3};
const Plan={paid:()=>S.plv!=='free'&&(OPEN||Cloud.testing()),cut:()=>{if(Plan.paid())return 0;const d=new Date();return new Date(d.getFullYear(),d.getMonth(),d.getDate()-FREE.days+1).getTime()}};
const plMon=()=>{const d=new Date();return`${d.getFullYear()}-${d.getMonth()+1}`};
/* きょう、カメラで投げ終わったフレームの数。スコアに入れない設定の時は、倒れた本数から数える（分からない球は、ストライクではなかった物とする） */
function plSeq(L){let n=0,i=0,F=[],a=0;for(const s of L){const st=!F.length||!F.at(-1).l,p=s.gt?0:s.pd;let l;if(st){l=p===10?0:1;a=p||0}else l=p!=null&&a+p>=10?0:1;F.push({l});if(!need(F,i)){n++;F=[];i=(i+1)%10}}return n}
function plFrames(){
  const t=today(),T=DB.shots.filter(s=>!s.v&&day(s.t)===t),I=new Set(T.map(s=>s.id)),G=new Set();let n=0;
  for(const g of DB.games)g.f.forEach((F,i)=>{const c=F.some(b=>b.id&&I.has(b.id));if(!c)return;for(const b of F)if(b.id)G.add(b.id);if(!need(F,i))n++});
  return n+plSeq(T.filter(s=>!G.has(s.id)).sort((a,b)=>a.t-b.t))}
const plDone=()=>!Plan.paid()&&!vsLock()&&(S.vd===today()||plFrames()>=FREE.fr),plVid=()=>S.vq&&S.vq.m===plMon()?S.vq.n:0;
/* 有料版の案内。k＝どこから来たか */
const PLF={sim:['シミュレーター','投げ方やボール、オイルを変えて、3Dで試せます。'],lane:['オイル分析とボールの提案','オイル表と実際の線をくらべて、オイルの変わり方と、合うボールが分かります。'],mo:['もしもリプレイ','無料版は1日1投です。有料版なら、何投でも試せます。'],
  play:['きょうの1ゲームが終わりました','無料版は1日1ゲームです。また明日投げられます。有料版なら、何ゲームでも投げられます。'],ball:['マイボールは2個までです','有料版なら、何個でも登録できます。'],vid:['過去の動画は、月3投までです','来月になると、また使えます。有料版なら、何投でも分析できます。'],
  vsm:['ランク戦','有料版なら、強さの近い人と対戦して、ランクを上げられます。無料版でも、友だちの部屋には入れます。'],lv:['レベル','投げるほど経験値がたまって、アイコンや称号が増えます。有料版にすると、今までの分もさかのぼって入ります。'],
  vs:['対戦の部屋を作る','有料版なら、フレンド対戦の部屋を作れます。無料版でも、友だちの部屋には入れます。'],adv:['アドバイスの続き','有料版なら、2つ目からのアドバイスも見られます。'],old:['2週間より前の記録','記録は消えていません。有料版にすると、全部見られます。'],rep:['レポートの続き','7つの数字を先月とくらべて、課題に合う練習メニューも出します。']};
function planAsk(k){
  if($('sheet')||OVL.length)return;const[t,x]=PLF[k],o=el('div'),d=el('div'),a=el('button','big','有料版を見る'),b=el('button','sub','閉じる');o.id='sheet';d.setAttribute('role','dialog');d.setAttribute('aria-label',t);
  a.onclick=()=>go('plan',{f:k});b.onclick=()=>history.back();d.append(el('h2','',t),el('p','',x),a,b);o.append(d);o.onclick=e=>{if(e.target===o)history.back()};document.body.append(o);ovl(()=>o.remove())}
/* 見せない所に置く、鍵つきの箱 */
function lockBox(k){const c=el('button','lockb'),d=el('div');d.append(el('b','',PLF[k][0]),el('span','',PLF[k][1]));c.append(el('i','','🔒'),d,el('u','','›'));c.onclick=e=>{e.stopPropagation();go('plan',{f:k})};return c}
/* 右上の「有料プラン」と、有料の機能につける🔒（無料版の時だけ） */
const plNow=()=>S.plv!=='free'&&Cloud.testing()?'テスター':Plan.paid()?'有料版':'無料版',plTop=()=>{const b=$('plBtn'),t=plNow();b.hidden=ST.v==='cam';b.textContent=t;b.className=t==='無料版'?'fr0':'';b.setAttribute('aria-label',`いまのプラン：${t}`)};
function plLock(b,k){if(Plan.paid()||(k!=='sim'&&k!=='lane'))return;const i=el('i','lkm','🔒');i.setAttribute('aria-hidden','true');b.append(i);b.setAttribute('aria-label',`${HN[k]}（有料版）`)}
const adBox=()=>{const d=el('div','adbox','広告の場所');d.setAttribute('aria-hidden','true');return d};
/* 画面を開く前に見る。無料版で開けない画面は、案内にする */
function planGate(q){
  if(Plan.paid())return null;if(q.v==='sim'||q.v==='lane')return{v:'plan',f:q.v};
  if(q.v==='mo'&&S.mq&&S.mq.d===today()&&S.mq.id!==q.id)return{v:'plan',f:'mo'};return null}
const plUseMo=id=>{if(!Plan.paid()&&!(S.mq&&S.mq.d===today())){S.mq={d:today(),id};save()}};
const PLT=[['PLAY','1日1ゲーム','無制限'],['アドバイス','1つ','全部'],['成績と記録','直近2週間','全期間'],['マイボール','2個','無制限'],['過去の動画','月3投','無制限'],['もしもリプレイ','1日1投','無制限'],['上達レポート','ひとこと','全部'],['ボールの提案','－','あり'],['オイル分析','－','あり'],['シミュレーター','－','あり'],['フレンド対戦','招待されたら入れる','部屋を作れる'],['ランク戦・ランキング','－','あり'],['レベル','－','あり'],['線つき動画','ロゴ入り','ロゴなしも可'],['広告','あり','なし']];
const plTest=()=>{const t=Cloud.tester;return t&&Cloud.testing()?t.until?`テスター：${day(t.until)}まで、有料版が無料です`:'テスター：有料版がずっと無料です':''};
const yen=n=>n.toLocaleString('ja-JP')+'円';
function paintPlan(){
  const L=$('planList'),A=[backBtn()],f=PLF[ST.f],t=plTest();if(f){const c=el('div','card plh');c.append(el('b','',f[0]),el('p','',f[1]));A.push(c)}A.push(el('h2','','STRIKON 有料版'));if(t)A.push(el('p','plt',t));
  const p=el('div','plp');for(const[a,b,c]of[['月払い',`月${yen(PR.m)}`,'いつでも解約できます'],['年払い',`年${yen(PR.y)}`,'2か月分お得です']]){const d=el('div','card');d.append(el('span','',a),el('b','',b),el('small','',c));p.append(d)}
  const b=el('button','big','申し込み（準備中）');b.disabled=true;A.push(p,el('p','plf',`最初の${PR.trial}日間は無料`),el('p','note',`お試しが終わると、自動で有料になります。${PR.trial}日以内に解約すれば、お金はかかりません。値段は税込みです。`),b);
  if(OPEN)A.push(el('p','note','いまは準備中なので、全員が有料版と同じ状態で使えます。お金はかかりません。'));
  const T=el('table','rows plc'),h=el('tr');h.append(el('th','',''),el('td','','無料'),el('td','cp','有料'));T.append(h);for(const[a,x,y]of PLT){const r=el('tr');r.append(el('th','',a),el('td','',x),el('td','cp',y));T.append(r)}const c=el('div','card');c.append(T);A.push(el('h2','','無料版とのちがい'),c,el('p','note','無料版でも、記録は消えません。有料版にすると、前の記録も全部見られます。'));
  if(OPEN||Cloud.boss)A.push(el('h2','','確かめるための切り替え'),segOf([['paid','有料版で見る'],['free','無料版で見る']],S.plv==='free'?'free':'paid',v=>{S.plv=v;save();plTop();paintPlan()},'確かめるための切り替え'),el('p','note',S.plv==='free'?`無料版の動きになっています。きょうは${Math.min(FREE.fr,plFrames())}/${FREE.fr}フレーム、過去の動画は今月${plVid()}/${FREE.vid}投です。記録は消えません。`:'「無料版で見る」にすると、無料版の動きを試せます。記録は消えません。'));
  if(Cloud.testing()){const z=el('button','sub','感想・困った所を送る');z.onclick=()=>{askK='wish';go('ask')};A.push(el('h2','','テスターの方へ'),z)}
  const y=L.scrollTop;L.replaceChildren(...A);L.scrollTop=y}

/* ---------- 管理（あなただけ） ---------- */
const mailHide=m=>{const[a,b]=m.split('@');return`${a.slice(0,2)}•••${a.length>4?a.slice(-1):''}@${b}`};
const TSP=[['1','1か月'],['3','3か月'],['0','ずっと']];let tsP='1';
function paintTst(A){
  if(!Cloud.boss){A.push(el('p','note','この画面は使えません。'));return}
  const f=el('form'),l=el('label','','テスターのメールアドレス'),i=el('input'),sg=el('div'),ok=el('button','big','登録する'),B=el('div','tsb'),V=el('div','tsb');i.type='email';i.autocomplete='off';i.placeholder='例：taro@gmail.com';l.append(i);const seg=()=>sg.replaceChildren(segOf(TSP,tsP,v=>{tsP=v;seg()},'無料の期間'));sg.onclick=e=>e.preventDefault();seg();
  f.append(l,el('p','lab','無料の期間'),sg,ok,el('p','note','STRIKONのログインに使うGmailを、テスターの人に聞いて入れてください。同じアドレスをもう一度登録すると、期間が新しくなります。'));
  const err=x=>el('p','err',x);
  const load=async()=>{B.replaceChildren(el('p','note','読み込んでいます…'));const r=await Cloud.testers();if(typeof r==='string'){B.replaceChildren(err(r));return}B.replaceChildren(...(r.length?[]:[el('p','note','まだいません。')]),...r.map(t=>{const d=el('div','item'),x=el('div','tsi'),b=el('button','del','外す'),end=t.until&&t.until<Date.now();x.append(el('b','',mailHide(t.id)),el('span','',t.until?`${day(t.until)}まで${end?'（終わりました）':''}`:'ずっと無料'));b.setAttribute('aria-label',`${mailHide(t.id)}を外す`);b.onclick=async()=>{if(!confirm(`${mailHide(t.id)} をテスターから外しますか？`))return;const z=await Cloud.testerDel(t.id);z?toast(z,4000):load()};d.append(x,b);return d}))};
  const loadV=async()=>{V.replaceChildren(el('p','note','読み込んでいます…'));const r=await Cloud.askAll();if(typeof r==='string'){V.replaceChildren(err(r));return}V.replaceChildren(...(r.length?[]:[el('p','note','まだ届いていません。')]),...r.map(t=>{const d=el('div','card voi'),z=el('textarea'),s=el('button','sub',t.re?'返事を直す':'返事を送る'),b=el('button','sub','消す'),w=el('div','row');z.rows=2;z.maxLength=1000;z.value=t.re;z.setAttribute('aria-label','返事');w.append(s,b);d.append(el('small','',`${when(t.at)}・${(ASKK.find(k=>k[0]===t.k)||ASKK[3])[1]}・${t.n}`),el('p','',t.text),el('small','',`v${t.ver}・${t.ua}`),z,w);s.onclick=async()=>{const x=z.value.trim();if(!x){toast('返事を入れてください');return}const e=await Cloud.askRe(t.id,x);toast(e||'返事を送りました',3000);if(!e)loadV()};b.onclick=async()=>{if(!confirm('この問い合わせを消しますか？'))return;const e=await Cloud.askDel(t.id);e?toast(e,4000):loadV()};return d}))};
  f.onsubmit=async e=>{e.preventDefault();const m=i.value.trim().toLowerCase();if(!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(m)){toast('メールアドレスを確かめてください');return}ok.disabled=true;let u=0;if(+tsP){const d=new Date(),k=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+ +tsP);d.setDate(Math.min(k,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));d.setHours(23,59,59,0);u=d.getTime()}const z=await Cloud.testerAdd(m,u);ok.disabled=false;if(z){toast(z,4000);return}i.value='';toast('登録しました');load()};
  admSeen();{const b=el('button','setb'),q=el('div');q.append(el('b','','精度テスト'),el('span','','動画と正しい答えをためて、Claudeに渡す'));b.append(q,el('i','','›'));b.onclick=()=>go('set',{k:'px'});A.push(b)}A.push(el('h2','','届いた問い合わせ'),V);admView(A);A.push(el('h2','','テスターを登録する'),f,el('h2','','テスター'),B);load();loadV()}
