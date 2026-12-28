'use strict';
/* ---------- プロフィール（アイコン・バナー・称号・バッジ） ----------
   [番号, 名前, 仮の絵, 手に入る条件]。条件＝バッジの番号か、m24（ミッションの★の数）、b40（バッジの数）。空なら最初から使える */
const ICONS=[
  ['i01','青いボール','b:#2f7bff'],['i02','赤いボール','b:#e8334a'],['i03','白いピン','p:#e8334a'],['i04','ボウリングシューズ','e:👟'],['i05','ボールとピン','b:#7a4dff:🎳'],['i06','柴犬','e:🐕'],['i07','黒猫','e:🐈‍⬛'],['i08','ペンギン','e:🐧'],['i09','ふくろう','e:🦉'],['i10','くま','e:🐻'],
  ['i21','緑のボール','b:#1fae5c'],['i22','紫のボール','b:#9a3df0'],['i23','ピンクのボール','b:#ff6fb0'],['i24','オレンジのボール','b:#ff8a1f'],['i25','ボールバッグ','e:👜'],['i26','ボウリンググローブ','e:🧤'],['i27','うさぎ','e:🐰'],['i28','パンダ','e:🐼'],['i29','カエル','e:🐸'],['i30','ハムスター','e:🐹'],['i31','三毛猫','e:🐱'],['i32','コアラ','e:🐨'],['i33','たぬき','e:🦝'],['i34','ロボット','e:🤖'],['i35','宇宙飛行士','e:🧑‍🚀'],
  ['i45','チーター','e:🐆','v25'],['i11','炎のボール','b:#d8380e:🔥','x3'],['i39','忍者のピン','p:#33363f:🥷','spl'],['i43','トラ','e:🐯','g150'],['i46','カメ','e:🐢','d10'],['i38','九尾のキツネ','e:🦊','p5'],['i12','雷のボール','b:#e0b400:⚡','v30'],['i13','氷のボール','b:#52c7f0:❄️','vs'],['i14','狙うタカ','e:🦅','p50'],['i15','盾を持つピン','p:#2f7bff:🛡️','s50'],['i19','ドラゴン','e:🐉','x5'],['i17','ライオン','e:🦁','g200'],['i16','オオカミ','e:🐺','d30'],['i36','銀のピン','p:#9aa6b8','m8'],['i18','金のピン','p:#e0a800','m24'],['i37','虹のボール','r:','m48'],['i40','騎士のピン','p:#7d8aa5:⚔️','s100'],['i47','鬼','e:👹','x6'],['i44','サイ','e:🦏','v35'],['i48','不死鳥','e:🐦‍🔥','g250'],['i49','銀河のボール','b:#2a1a6e:🌌','x500'],['i50','ダイヤのピン','p:#3fd0ff:💎','g300'],['i20','王冠のボール','b:#b8860b:👑','b40'],['i41','海賊のピン','p:#5a1f1f:🏴‍☠️','w1'],['i42','サメ','e:🦈','w10']];
const BANS=[
  ['b01','ネオンのレーン','#1a1250,#6a1fd0','🎳'],['b02','木目のレーン','#8a5a2b,#d9a45c','🎳'],['b03','夜の街','#0b1030,#34407e','🌃'],['b04','青空と雲','#2f8fe8,#9fd4ff','☁️'],['b05','和風の波','#123c7a,#3f86c9','🌊'],['b06','レトロなボウリング場','#7a2230,#e08a3c','📻'],['b13','桜','#d8648f,#ffc4d8','🌸'],['b14','海と夕日','#e0572f,#5a2f7a','🌅'],['b15','雪山','#5a7ea8,#dfeaf5','🏔️'],['b16','花火','#120a30,#6e1f6a','🎆'],['b17','赤いレーシング','#7a0a14,#e8283a','🏁'],['b18','青い幾何学','#0a2f7a,#1fa8e0','🔷'],['b19','黒いカーボン','#111318,#3a3f4a',''],['b20','ドット絵風のレーン','#2a3f1f,#6fae3a','👾'],['b21','森と木もれ日','#164a2a,#7fb84a','🌲'],
  ['b22','燃える炎','#6e1205,#ff7a1a','🔥','x5'],['b09','夜明けのレーン','#34407e,#f0a868','🌄','d10'],['b23','氷の結晶','#1f6f9e,#bfeaff','❄️','vs'],['b07','はじけるピン','#a01f4a,#ff9a3c','💥','x100'],['b10','銀河のレーン','#0d0830,#5a2fa8','🌌','m48'],['b08','稲妻','#1b1b3f,#c9a400','⚡','v35'],['b24','的と光の輪','#5a0f1f,#f0c040','🎯','p200'],['b25','城と盾','#2f3f5a,#8fa3c4','🏰','s100'],['b28','オーロラ','#0a2f3f,#2fd0a0','✨','d100'],['b29','古代の神殿','#6e5a34,#e0cf9a','🏛️','g225'],['b11','満員の観客席','#3a1f6e,#d04fa0','🎉','g250'],['b26','竜の影','#1f0a0a,#8a1f1f','🐉','x9'],['b30','光に包まれたピン','#c99a2f,#fff0c0','🌟','g300'],['b12','黄金のレーン','#7a5200,#ffd75a','👑','m72'],['b27','闘技場','#5a2f14,#c97a3a','🏟️','w10'],['b31','STRIKON開発室','#08243f,#19c3d6','🛠️','tst']];
const TITLES=[['t01','駆け出しボウラー'],['t02','週末の刺客'],['t03','マイペースの達人'],['t04','レーンの旅人'],['t05','夢見るストライカー'],['t06','右腕の魔術師'],['t07','左腕の魔術師'],['t08','ボールの相棒'],['t09','ひと休みの名人'],['t10','笑顔の一投'],
  ['t11','目覚めし者','x1'],['t12','双撃','x2'],['t13','七面鳥を呼ぶ者','x3'],['t14','止まらぬ炎','x5'],['t15','六連星','x6'],['t16','九連の覇者','x9'],['t17','完全なる者','g300'],['t18','百撃','x100'],['t19','五百の雷鳴','x500'],['t20','後始末の名人','s10'],['t21','守りの要','s50'],['t22','鉄壁','s100'],['t23','10番ピンの天敵','sp10'],['t24','7番ピンの天敵','s7'],['t25','奇跡をつなぐ者','spl'],['t26','裂け目を越える者','spl5'],['t27','百点の門番','g100'],['t28','壁を越えし者','g150'],['t29','二百の風格','g200'],['t30','高みの住人','g225'],['t31','雲の上の人','g250'],['t32','無傷の旅路','gn'],['t33','ポケットの番人','p50'],['t34','ポケットの支配者','p200'],['t35','寸分たがわぬ者','pc'],['t36','連なる矢','p5'],['t37','疾風','v25'],['t38','静かなる豪速球','v30'],['t39','雷を放つ者','v35'],['t40','精密機械','vs'],['t41','三日坊主を超えし者','d5'],['t42','継続は力','d10'],['t43','レーンに住む者','d30'],['t44','百日の修行者','d100'],['t45','一年の求道者','d365'],['t46','任務完了','ms1'],['t47','星を集める者','m24'],['t48','星空の主','ms72'],['t49','投げ込みの鬼','w1'],['t50','百戦錬磨','w100'],['t51','開発メンバー','tst']].map(t=>[t[0],t[1],'',t[2]]);
for(const b of BANS){if(b.length===5)b.splice(2,3,b[2]+'|'+b[3],b[4]);else b.splice(2,2,b[2]+'|'+b[3])}
/* 本物の絵が届いた番号。art/番号.webp を置いて、ここに足すと、仮の絵と入れかわる */
const ART=new Set([]);
const artUrl=id=>`art/${id}.webp`;
const PKIND={ic:['アイコン',ICONS],bn:['バナー',BANS],tt:['称号',TITLES]};
/* 条件：[説明, いまの数, 目標] */
function condOf(c,a){let m;if(c==='tst')return['テスターとして参加した人だけの物です',0,1];if(m=/^m(\d+)$/.exec(c))return[`ミッションの★を${m[1]}個集める`,msAll(),+m[1]];if(m=/^b(\d+)$/.exec(c))return[`バッジを${m[1]}個集める`,Object.keys(DB.bd||{}).length,+m[1]];const b=BADGES.find(b=>b[0]===c);if(!b)return['',0,1];const[v,g]=b[4](a||badgeData());return[b[3],v,g]}
function hasC(c){if(!c)return true;if(c==='tst')return!!S.tst;let m;if(m=/^m(\d+)$/.exec(c))return msAll()>=+m[1];if(m=/^b(\d+)$/.exec(c))return Object.keys(DB.bd||{}).length>=+m[1];return!!(DB.bd||{})[c]}
const howTo=(c,a)=>{const[t,v,g]=condOf(c,a);return`${t}${g>1?`（いま ${v}/${g}）`:''}${pfTab!=='bz'&&LVU[c]?`、またはレベル${LVU[c]}`:''}`};
const myPick=k=>{if(k==='tt'){const z=myTitles().find(x=>x[0]===S.tt);if(z)return z}const L=PKIND[k][1],x=L.find(i=>i[0]===S[k]);return x&&(typeof hasI==='function'?hasI:hasC)(x[3])?x:L[0]};
const myBadges=()=>[...new Set(Array.isArray(S.bz)?S.bz:[])].map(id=>BADGES.find(b=>b[0]===id)).filter(b=>b&&(DB.bd||{})[b[0]]).slice(0,3);
const myName=()=>typeof S.name==='string'?[...S.name.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069]/g,'').trim()].slice(0,12).join(''):'';
const accOn=()=>!!Cloud.user||!Cloud.ready&&Cloud.was();
/* 絵。--z＝大きさ */
const PINART='<path d="M12 1.200c-2 0-3.100 1.500-3.100 3.400 0 2.100 1 3.300 1 5.100 0 2.100-3 4.300-3 8 0 2.200.8 4.100 1.600 5.100h7c.8-1 1.600-2.900 1.600-5.100 0-3.700-3-5.900-3-8 0-1.800 1-3 1-5.100 0-1.900-1.100-3.400-3.100-3.400z" fill="#fff" stroke="#0003" stroke-width=".4"/>';
function iconEl(x){
  const i=el('i','pic');i.setAttribute('aria-hidden','true');if(ART.has(x[0])){const m=el('img');m.src=artUrl(x[0]);m.alt='';i.append(m);return i}
  const[k,c,e]=x[2].split(':');if(k==='e'){i.classList.add('pe');i.append(el('span','',c));return i}
  if(k==='p'){i.classList.add('pp');i.style.setProperty('--k',c);i.innerHTML=`<svg viewBox="0 0 24 24">${PINART}<path d="M9.700 7.400h4.600M9.900 9h4.200" stroke="${c}" stroke-width="1.100"/></svg>`}
  else{i.classList.add('pb');if(k==='r')i.classList.add('rb');else i.style.setProperty('--k',c)}
  if(e)i.append(el('em','',e));return i}
function banOn(b,x){b.classList.add('ban');if(ART.has(x[0])){b.style.backgroundImage=`url(${artUrl(x[0])})`;return}const[c,e]=x[2].split('|');b.style.backgroundImage=`linear-gradient(125deg,${c})`;if(e){const s=el('span','bne',e);s.setAttribute('aria-hidden','true');b.prepend(s)}}
const bz3=()=>{const B=myBadges(),d=el('div','bz3');for(let i=0;i<3;i++)d.append(B[i]?medal(B[i],true):el('i','medal mt','＋'));return d};
/* ホームのカード */
let pfTab='ic';
const goProf=t=>{pfTab=t;go('set',{k:'prof'})};
function accBtn(){if(!Cloud.on)return null;const on=accOn(),b=el('button','pst'+(on?' on':''));b.innerHTML=ico(on?'acct':'login');b.append(el('b','',on?'ログイン中':'ログイン'));b.setAttribute('aria-label',on?'ログイン中':'ログイン');b.onclick=()=>goProf('ac');return b}
function homeBan(){
  const n=myName(),t=myPick('tt'),l=el('button','pcL'),r=el('div','pcR'),bb=el('button','pcB'),q=el('div'),ac=accBtn(),w=el('div','pcw');banOn(w,myPick('bn'));q.append(el('b','',n||'名前を決める'),el('span','',t[1]));l.append(iconEl(myPick('ic')),q);{const v=lvTxt();if(v)q.append(el('em','lvt',v))}l.setAttribute('aria-label',`プロフィール（${n||'名前はまだ'}・${t[1]}）`);l.onclick=()=>goProf('ic');
  bb.append(bz3());const B=myBadges();bb.setAttribute('aria-label',B.length?`飾っているバッジ（${B.map(b=>b[3]).join('・')}）`:'バッジを飾る');bb.onclick=()=>goProf('bz');r.append(bb);if(ac)r.append(ac);w.append(l,r);return w}
function homeAcc(){if(ST.v!=='home')return;const o=document.querySelector('.pcR .pst'),n=accBtn();if(o&&n)o.replaceWith(n)}
/* プロフィールの画面 */
function profView(){
  checkBadges(false);const A=[],pf=el('div','pfc'),L=$('setList');
  const head=()=>{pf.replaceChildren();pf.className='pfc';pf.style.backgroundImage='';banOn(pf,myPick('bn'));const n=myName(),t=el('div','pft');t.append(el('b','',n||'名前なし'),el('span','',myPick('tt')[1]));{const r=rkNow(),w=el('div','vis');if(r&&Plan.paid())w.append(rkEl(r));if(ctOk(S.ct))w.append(el('span','',homeTxt(S.ct,pfOk(S.ct,S.pf))));if(w.children.length)t.append(w)};pf.append(iconEl(myPick('ic')),t,bz3())};
  head();A.push(pf);Cloud.head=()=>{if(pf.isConnected)head()};
  const ed=el('div','pfe'),r=el('div','row'),nb=el('button','sub',myName()?'名前を変える':'名前を決める');r.append(nb);
  if(Cloud.on){const b=el('button','sub',accOn()?'アカウント ✓':'ログイン');b.setAttribute('aria-pressed',pfTab==='ac');if(pfTab==='ac')b.classList.add('cur');b.onclick=()=>{pfTab=pfTab==='ac'?'ic':'ac';paintSet();L.scrollTop=0};r.append(b)}
  const close=()=>ed.replaceChildren(r);
  nb.onclick=()=>{const f=el('form'),l=el('label','','ニックネーム（12文字まで）'),i=el('input'),w=el('div','row'),ok=el('button','big','決定'),no=el('button','sub','やめる');i.maxLength=24;i.value=myName();i.autocomplete='off';i.enterKeyHint='done';l.append(i);no.type='button';no.onclick=close;w.append(ok,no);f.append(l,w,el('p','note','トップ画面に出る名前です。本名や電話番号は入れないでください。'));f.onsubmit=e=>{e.preventDefault();{const b=nameBad(i.value);if(b){toast(b,3500);return}}S.name=i.value;S.name=myName();save();head();nb.textContent=S.name?'名前を変える':'名前を決める';close()};ed.replaceChildren(f);i.focus()};
  close();A.push(ed);if(pfTab==='ac')return A;A.push(lvBox());{const d=el('details','card'),s=el('summary','','投げ方・ホーム');d.append(s,...homeForm());d.open=!!ST.hm;d.ontoggle=()=>{ST.hm=d.open?1:0};A.push(d)}
  const sg=segOf([['ic','アイコン'],['bn','バナー'],['tt','称号'],['bz','バッジ']],pfTab,v=>{pfTab=v;paintSet()},'選ぶ物');sg.classList.add('s4');A.push(sg);
  const a=badgeData(),bz=pfTab==='bz',LS=bz?BADGES.map(b=>[b[0],b[3],b,b[0]]):pfTab==='tt'?[...myTitles(),...PKIND.tt[1]]:PKIND[pfTab][1],hv=x=>bz?hasC(x[3]):hasI(x[3]),own=LS.filter(hv),no=LS.filter(x=>!hv(x)),cur=bz?myBadges().map(b=>b[0]):[myPick(pfTab)[0]];
  const pick=x=>{if(bz){let B=cur.slice();if(B.includes(x[0]))B=B.filter(y=>y!==x[0]);else if(B.length>=3){toast('飾れるのは3つまでです。先に、外したいバッジを押してください',3500);return}else B.push(x[0]);S.bz=B}else S[pfTab]=x[0];save();paintSet()};
  const grid=(X,on)=>{const g=el('div','pg pg-'+pfTab);for(const x of X){const b=el('button',on?'':'lk'),c=cur.includes(x[0]);if(pfTab==='ic')b.append(iconEl(x));else if(pfTab==='bn'){const s=el('span','bnv');banOn(s,x);b.append(s)}else if(bz)b.append(medal(x[2],on));b.append(el('b','',x[1]));if(!on){b.append(el('u','','🔒'));b.setAttribute('aria-label',`${x[1]}（まだ持っていません）`)}else b.setAttribute('aria-pressed',c);b.onclick=()=>on?pick(x):toast(`取り方：${howTo(x[3],a)}`,4200);g.append(b)}return g};
  if(bz)A.push(el('p','note',`飾るバッジを、3つまで選べます（いま${cur.length}つ）。`));if(own.length)A.push(grid(own,true));else A.push(el('p','note','まだバッジがありません。カメラで投球を測ると取れます。'));
  if(no.length)A.push(el('h2','',`まだ持っていない物（${no.length}）`),el('p','note','押すと、取り方が分かります。'),grid(no,false));return A}
