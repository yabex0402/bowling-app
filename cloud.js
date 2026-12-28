'use strict';
/* ---------- ログインと、記録のネット保存 ----------
   記録を小さなかたまり（投球は1時間ごと、ゲームは30日ごと、ボールは1個ずつ…）に分け、変わった所だけを送る。
   前に合わせた時の印（base）とくらべて、「こっちで変えた」「むこうで変えた」「消した」を見分ける */
const FBC={apiKey:'AIzaSyCSNnf-cjdtzYX4HrZNRyPtRtlHo6bYFlU',authDomain:'strikon-fbc8d.firebaseapp.com',projectId:'strikon-fbc8d',storageBucket:'strikon-fbc8d.firebasestorage.app',messagingSenderId:'575434412213',appId:'1:575434412213:web:2a8627a84d2ba40b0deefc'};                                                          // Firebaseとつなぐ設定
const FBV='https://www.gstatic.com/firebasejs/13.5.1/',SYK='bowl-sync-1',PKEYS=['name','ic','bn','tt','bz'],SKEYS=[...PKEYS,'mode','hand','ball','theme','home','snd','vib','say','aud','bgm','pip','ori','count','ask','tgt','tw','ms','prc','oil','pap','sim','vlogo','vq','mq','vh','vd','va','bl','lvs','fs','tst','vo2','sz','stt','pn','ps','rk','sy','ct','pf','fg','opl','fxl','cm','rc','rcn','rin','rdn','frd'];
const Cloud=(()=>{
  const C={on:!!FBC,ready:false,user:null,busy:false,last:0,err:'',prog:'',paint:null,tester:null,boss:false};let F=null,A=null,fs=null,au=null,db=null,again=false,timer=0,loading=null;
  const show=()=>{if(C.paint)C.paint();homeAcc();plTop()},lsGet=()=>{try{return JSON.parse(localStorage.getItem(SYK))}catch(e){return null}},lsSet=v=>{try{localStorage.setItem(SYK,JSON.stringify(v))}catch(e){}};
  /* 印と、別のアカウントの記録のしまい場所 */
  let idb=null;const kv=()=>idb=idb||new Promise((ok,no)=>{const r=indexedDB.open('strikon',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>{idb=null;no(r.error)}});
  const kvDo=async(m,f)=>{const d=await kv();return new Promise((ok,no)=>{const t=d.transaction('kv',m),q=f(t.objectStore('kv'));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error)})},kvGet=k=>kvDo('readonly',s=>s.get(k)),kvPut=(k,v)=>kvDo('readwrite',s=>s.put(v,k)),kvDel=k=>kvDo('readwrite',s=>s.delete(k));
  /* 中身の印。項目の順番や、空の項目のあるなしでは変わらない */
  const canon=v=>{if(Array.isArray(v))return'['+v.map(canon).join()+']';if(v&&typeof v==='object')return'{'+Object.keys(v).sort().filter(k=>v[k]!=null&&v[k]!==false&&v[k]!==''&&!(v[k]===0&&(k==='v'||k==='o'||k==='gt'))).map(k=>k+':'+canon(v[k])).join()+'}';return JSON.stringify(v)};
  const hash=v=>{const s=canon(v);let a=0xdeadbeef,b=0x41c6ce57;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}a=Math.imul(a^a>>>16,2246822507)^Math.imul(b^b>>>13,3266489909);b=Math.imul(b^b>>>16,2246822507)^Math.imul(a^a>>>13,3266489909);return(4294967296*(2097151&b)+(a>>>0)).toString(36)};
  /* いまの記録 → かたまり名 → 番号 → 中身 */
  function parts(){
    const P={},put=(p,id,v)=>{(P[p]=P[p]||{})[id]=v};for(const s of DB.shots)if(s.v!==3)put('s'+Math.floor(s.t/36e5),s.id,s);for(const g of DB.games)if(g.f.some(f=>f.length))put('g'+Math.floor(g.t/2592e6),g.id,g);
    for(const b of DB.balls)put('b'+encodeURIComponent(b.id),b.id,b);for(const o of DB.oils||[])put('o'+encodeURIComponent(o.id),o.id,o);for(const r of DB.f2||[])put('f'+Math.floor(r.t/2592e6),r.id,r);
    for(const[k,t]of[['bd','bd.'],['days','days.'],['ms','ms.'],['vl','vl.'],['xp','xp.']])for(const x in DB[k]||{})put('m',t+x,DB[k][x]);if((DB.sims||[]).length)put('m','sims',DB.sims);for(const k of SKEYS)if(S[k]!=null&&S[k]!=='')put('m','set.'+k,S[k]);return P}
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  function merge(B,L,R){
    const M={};for(const id of new Set([...Object.keys(L),...Object.keys(R)])){const l=own(L,id),r=own(R,id),b=own(B,id)?B[id]:null;
      if(l&&r){const hl=hash(L[id]),hr=hash(R[id]);if(hl===hr)M[id]=R[id];else if(id.startsWith('ms.')||id.startsWith('xp.'))M[id]=Math.max(L[id],R[id]);else if(id.startsWith('bd.'))M[id]=Math.min(L[id],R[id]);else M[id]=!b||b==='x'||hl===b?R[id]:L[id]}
      else if(l){if(!b||b==='x'||hash(L[id])!==b)M[id]=L[id]}
      else if(!b||b==='x'||hash(R[id])!==b)M[id]=R[id]}
    return M}
  const same=(a,b)=>{const x=Object.keys(a),y=Object.keys(b);return x.length===y.length&&x.every(k=>own(b,k)&&hash(a[k])===hash(b[k]))};
  /* ネットから来た物を、スマホの記録に入れる。Q＝かたまり名 → 合わせた中身 */
  function apply(Q,L){
    const gone=new Set(),add=[];for(const p in Q){for(const id in L[p]||{})if(!own(Q[p],id))gone.add(p[0]+id);for(const id in Q[p])add.push([p[0],id,Q[p][id]])}
    const list=(k,A)=>{const N=new Map(add.filter(a=>a[0]===k).map(a=>[a[1],a[2]])),O=(A||[]).filter(x=>!gone.has(k+x.id)).map(x=>{if(!N.has(x.id))return x;const v=N.get(x.id);N.delete(x.id);return v});return[...O,...N.values()]};
    const n={...DB,shots:list('s',DB.shots).sort((a,b)=>b.t-a.t),games:list('g',DB.games).sort((a,b)=>b.t-a.t),balls:list('b',DB.balls),oils:list('o',DB.oils),f2:list('f',DB.f2).sort((a,b)=>b.t-a.t),bd:{...DB.bd},days:{...DB.days},ms:{...DB.ms},vl:{...DB.vl},xp:{...DB.xp}},T={'bd':n.bd,'days':n.days,'ms':n.ms,'vl':n.vl,'xp':n.xp},S2={...S};
    const spl=id=>{const i=id.indexOf('.');return i<0?[id,'']:[id.slice(0,i),id.slice(i+1)]};
    for(const g of gone)if(g[0]==='m'){const[a,b]=spl(g.slice(1));if(a==='sims')n.sims=[];else if(a==='set'){if(SKEYS.includes(b))delete S2[b]}else if(T[a])delete T[a][b]}
    for(const[k,id,v]of add)if(k==='m'){const[a,b]=spl(id);if(a==='sims')n.sims=v;else if(a==='set'){if(SKEYS.includes(b))S2[b]=v}else if(T[a]&&b!=='__proto__')T[a][b]=v}
    const old=DB;DB=clean({...n,mg:2});prune();if(!saveDB(1)){DB=old;throw new Error('full')}if(!S2.mode)S2.mode='manual';if(!S2.hand)S2.hand='right';if(!S2.ball)S2.ball='';S=S2;save(1);refresh();theme();if(ST.v!=='cam'&&!OVL.length&&!document.querySelector('.view:not([hidden]) form')&&!(ST.v==='set'&&ST.k==='prof'))render($(BOX[ST.v]).scrollTop);paintMs()}
  const free=()=>!pxOn()&&!['rec','busy','open'].includes(state)&&$('work').hidden&&!simOn;
  const ref=(...a)=>fs.doc(db,'users',C.user.uid,'d',...a),col=()=>fs.collection(db,'users',C.user.uid,'d');
  /* このスマホの記録が、だれの物か。別の人の記録とは混ぜない */
  async function owner(uid){
    const m=lsGet();if(m&&m.uid===uid){const q=await kvGet('meta-'+uid).catch(()=>null);if(q&&q.mid===m.mid)return q}
    if(m&&m.uid!==uid){const old=await kvGet('meta-'+m.uid).catch(()=>null);const cp=()=>Object.fromEntries(SKEYS.filter(k=>S[k]!=null).map(k=>[k,S[k]]));await kvPut('stash-'+m.uid,{db:DB,set:cp(),mid:m.mid,has:!!old&&old.mid===m.mid});const st=await kvGet('stash-'+uid).catch(()=>null),q=await kvGet('meta-'+uid).catch(()=>null),o=DB;
      DB=clean(st&&st.db||{mg:2});if(!saveDB(1)){DB=o;saveDB(1);throw new Error('full')}for(const k of st&&st.set?SKEYS:PKEYS)delete S[k];if(st&&st.set)Object.assign(S,st.set);S.mode=S.mode||'manual';S.hand=S.hand||'right';S.ball=S.ball||'';save(1);theme();shotNow=null;refresh();await kvDel('stash-'+uid).catch(()=>{});if(st&&st.has&&q&&q.mid===st.mid){lsSet({uid,mid:st.mid});return q}}
    const mid=Math.random().toString(36).slice(2);lsSet({uid,mid});const q={mid,pull:0,base:{},rev:{}};await kvPut('meta-'+uid,q);return q}
  async function sync(){
    if(!C.on||!C.ready||!C.user)return;if(C.busy){again=true;return}if(!free()){touch();return}if(!navigator.onLine){C.err='圏外です。つながったら、自動で保存します。';show();return}
    C.busy=true;C.err='';C.prog='';show();const uid=C.user.uid,here=()=>C.user&&C.user.uid===uid;
    try{
      const m=await owner(uid),keep=()=>kvPut('meta-'+uid,m);
      // 1. ネットで変わった物を受け取る
      const snap=await fs.getDocs(m.pull?fs.query(col(),fs.where('u','>',fs.Timestamp.fromMillis(m.pull-15000))):col()),In=[];let top=m.pull;
      snap.forEach(d=>{const v=d.data(),u=v.u&&v.u.toMillis?v.u.toMillis():0;top=Math.max(top,u);if(m.rev[d.id]===u)return;let R=null;try{R=JSON.parse(v.j)}catch(e){}if(R&&typeof R==='object')In.push([d.id,u,R])});
      if(!here())return;if(!free()){again=true;return}
      let L=parts();{ // 消えた数が多すぎる時は、こわれたと考えて、消さずに合わせ直す
        let del=0;const ct=DB.ct||0;for(const p in m.base)for(const id in m.base[p])if(m.base[p][id]!=='x'&&!(L[p]&&own(L[p],id))){if(p!=='m'&&!(p[0]==='s'&&parseInt(id)<ct))del++}
        if(del>40||del>3&&!DB.shots.length&&!DB.balls.length&&!DB.games.some(g=>g.f.some(f=>f.length))){m.base={};m.rev={};m.pull=0;await keep();again=true;return}}
      if(In.length){const Q={};for(const[p,,R]of In)Q[p]=merge(m.base[p]||{},L[p]||{},R);if(In.some(([p])=>!same(Q[p],L[p]||{})))apply(Q,L);const N=parts();
        for(const[p,u,R]of In){const b={};for(const id in R)b[id]=N[p]&&own(N[p],id)?hash(R[id]):own(Q[p],id)&&!(p[0]==='s'&&parseInt(id)<(DB.ct||0))?'x':hash(R[id]);m.base[p]=b;m.rev[p]=u}}
      m.pull=top;await keep();
      // 2. スマホで変わった物を送る
      L=parts();const W=[...new Set([...Object.keys(L),...Object.keys(m.base)])].filter(p=>{const l=L[p]||{},b=m.base[p]||{};return Object.keys(l).some(id=>b[id]!==hash(l[id]))||Object.keys(b).some(id=>b[id]!=='x'&&!own(l,id))});let done=0,big=false;
      const one=async p=>{const l=L[p]||{},b=m.base[p]||{},M=await fs.runTransaction(db,async t=>{const d=await t.get(ref(p));let R={};if(d.exists())try{R=JSON.parse(d.data().j)||{}}catch(e){}const M=merge(b,l,R);if(!d.exists()||!same(M,R)){const j=JSON.stringify(M);if(j.length>=890000){big=true;return null}t.set(ref(p),{j,u:fs.serverTimestamp()})}return M});
        if(M){const n={...b};for(const id in M)if(own(l,id)){const h=hash(l[id]);if(hash(M[id])===h)n[id]=h}for(const id in n)if(n[id]!=='x'&&!own(l,id)&&!own(M,id))delete n[id];m.base[p]=n}done++;if(W.length>8){C.prog=`${done}/${W.length}`;show()}};
      for(let i=0;i<W.length;i+=5){if(!here())return;await Promise.all(W.slice(i,i+5).map(one));await keep()}
      C.last=Date.now();if(big)C.err='大きすぎて、保存できない記録があります。';
    }catch(e){C.err=msg(e)}finally{C.busy=false;C.prog='';show();if(again){again=false;setTimeout(sync,1500)}}
  }
  function msg(e){const c=String(e&&e.code||''),t=String(e&&e.message||e);
    if(t==='full')return'スマホの空きが足りないので、受け取れませんでした。';if(/popup-closed|cancelled-popup|user-cancelled/.test(c))return'';if(/popup-blocked/.test(c))return'ログインの画面が、ブラウザに止められました。もう一度押すか、ポップアップを許可してください。';
    if(/unauthorized-domain/.test(c))return'このアドレスは、まだログインを許可されていません（承認済みドメイン）。';if(/operation-not-allowed|configuration-not-found/.test(c))return'Googleログインが、まだ有効になっていません。';if(/operation-not-supported|web-storage/.test(c))return'この開き方ではログインできません。ChromeかSafariで開いてください。';
    if(/permission-denied/.test(c))return'保存先に断られました。Firestoreのルールを確かめてください。';if(/resource-exhausted/.test(c))return'きょうの保存できる回数を超えました。あとで、自動で保存します。';if(/not-found/.test(c))return'保存先（Firestore）が、まだ作られていません。';
    if(/network|unavailable|deadline/.test(c)||/fetch|import|network/i.test(t))return'つながりませんでした。電波のいい所で、もう一度試してください。';return`うまくいきませんでした（${c||t.slice(0,60)}）。`}
  function load(){
    if(!C.on)return Promise.resolve(false);return loading=loading||(async()=>{try{const[a,b,c]=await Promise.all(['app','auth','firestore-lite'].map(n=>import(`${FBV}firebase-${n}.js`)));F=a.initializeApp(FBC);au=b;fs=c;A=b.getAuth(F);A.languageCode='ja';db=c.getFirestore(F);
      await new Promise(ok=>b.onAuthStateChanged(A,u=>{C.user=u?{uid:u.uid,name:u.displayName||'',mail:u.email||''}:null;C.ready=true;who();ok();show();if(u)sync()}));return true}catch(e){loading=null;C.err=msg(e);show();return false}})()}
  /* テスターか（期限つき）、作った本人か。圏外でも使えるよう、前に確かめた結果を覚えておく。本当の見張りは、Firestoreのルールがする */
  const TSK='bowl-tst-1',T1=()=>fs.collection(db,'testers'),V1=()=>fs.collection(db,'voices');
  async function who(){
    const u=C.user;C.tester=null;C.boss=false;C.ban=null;if(!u){admLook();try{localStorage.removeItem(TSK)}catch(e){}return}
    try{const o=JSON.parse(localStorage.getItem(TSK));if(o&&o.uid===u.uid)C.tester=o.t}catch(e){}if(!u.mail)return;const same=()=>C.user&&C.user.uid===u.uid;
    try{const d=await fs.getDoc(fs.doc(T1(),u.mail.toLowerCase()));if(!same())return;C.tester=d.exists()?{until:+d.data().until||0}:null;localStorage.setItem(TSK,JSON.stringify({uid:u.uid,t:C.tester}))}catch(e){if(same()&&/permission-denied/.test(e&&e.code)){C.tester=null}}
    try{await fs.getDoc(fs.doc(T1(),'_owner'));if(same())C.boss=true}catch(e){}try{const d=await fs.getDoc(fs.doc(db,'bans',u.uid));if(same())C.ban=d.exists()?d.data():null}catch(e){}if(!same())return;if(C.ban&&C.ban.name&&C.ban.name===myName()){S.name='';save();toast('名前が不適切と判断されたので、消しました。新しい名前を決めてください',6000)}if(C.testing()&&!S.tst){S.tst=1;save()}show();askLook();admLook();refCheck();if(S.rc&&Date.now()-(S.rct||0)>864e5)refCount().catch(()=>{});rankPut()}
  const tryIt=async f=>{if(!C.user||!db)return'ログインしてください';try{return await f()}catch(e){return msg(e)||'うまくいきませんでした'}};
  C.testing=()=>!!C.tester&&(!C.tester.until||C.tester.until>Date.now());C.sig=()=>JSON.stringify([C.user&&C.user.uid,C.testing(),C.boss]);
  C.testers=()=>tryIt(async()=>{const A=[];(await fs.getDocs(T1())).forEach(d=>A.push({id:d.id,until:+d.data().until||0}));return A.sort((a,b)=>a.id<b.id?-1:1)});
  C.testerAdd=(m,until)=>tryIt(async()=>{await fs.setDoc(fs.doc(T1(),m),{until,at:fs.serverTimestamp()});return''});C.testerDel=m=>tryIt(async()=>{await fs.deleteDoc(fs.doc(T1(),m));return''});
  /* 問い合わせ。1人20件まで（番号は 自分の番号_0〜19） */
  const K1=()=>fs.collection(db,'asks'),askOf=d=>{const v=d.data();return{id:d.id,uid:String(v.uid||''),n:String(v.n||''),k:String(v.k||''),text:String(v.text||''),ver:String(v.ver||''),ua:String(v.ua||''),re:String(v.re||''),at:v.at&&v.at.toMillis?v.at.toMillis():Date.now()}},byAt=A=>A.sort((a,b)=>b.at-a.at);
  C.asks=()=>tryIt(async()=>{const A=[];(await fs.getDocs(fs.query(K1(),fs.where('uid','==',C.user.uid)))).forEach(d=>A.push(askOf(d)));return byAt(A)});
  C.ask=(k,text)=>tryIt(async()=>{const L=await C.asks();if(typeof L==='string')return L;const u=C.user.uid,I=new Set(L.map(q=>q.id));let id='';for(let i=0;i<20&&!id;i++)if(!I.has(`${u}_${i}`))id=`${u}_${i}`;if(!id)return'送った物がいっぱいです。古い物を消してから、送ってください。';const a=navigator.userAgent,ua=(/iPhone|iPad/.exec(a)||/Android [\d.]+(?:; [^;)]+)?/.exec(a)||['PC'])[0].slice(0,80);await fs.setDoc(fs.doc(K1(),id),{uid:u,n:myName()||'名前なし',k,text:text.slice(0,1000),ver:VERSION,ua,at:fs.serverTimestamp(),re:'',ra:null});return''});
  C.askAll=(n=100)=>tryIt(async()=>{const A=[];(await fs.getDocs(fs.query(K1(),fs.orderBy('at','desc'),fs.limit(n)))).forEach(d=>A.push(askOf(d)));return A});
  C.askRe=(id,re)=>tryIt(async()=>{await fs.updateDoc(fs.doc(K1(),id),{re:re.slice(0,1000),ra:fs.serverTimestamp()});return''});C.askDel=id=>tryIt(async()=>{await fs.deleteDoc(fs.doc(K1(),id));return''});
  function touch(){if(!C.on||!C.user)return;clearTimeout(timer);timer=setTimeout(sync,20000)}
  async function login(){if(!C.ready)return;C.err='';try{const p=new au.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});await au.signInWithPopup(A,p)}catch(e){C.err=msg(e);show()}}
  async function logout(){if(!C.user)return;if(C.busy){toast('保存が終わるまで、少し待ってください');return}await sync();if(C.err&&!confirm('まだネットに保存できていない記録があるかもしれません。このままログアウトしますか？（スマホの記録は残ります）'))return;await au.signOut(A);C.err='';C.last=0;show()}
  /* ネットの記録とアカウントを消す。スマホの記録は残す */
  async function wipe(){
    if(!C.user||C.busy)return;if(!confirm('ネットに保存した記録と、このアプリのアカウントを消します。元には戻せません。スマホの中の記録は残ります。続けますか？'))return;C.busy=true;C.prog='消しています';show();const uid=C.user.uid;
    try{const p=new au.GoogleAuthProvider();await au.reauthenticateWithPopup(A.currentUser,p);const s=await fs.getDocs(col()),D=[];s.forEach(d=>D.push(d.id));for(let i=0;i<D.length;i+=10)await Promise.all(D.slice(i,i+10).map(k=>fs.deleteDoc(ref(k))));await au.deleteUser(A.currentUser);await kvDel('meta-'+uid).catch(()=>{});localStorage.removeItem(SYK);C.last=0;toast('ネットの記録とアカウントを消しました')}catch(e){C.err=msg(e)}finally{C.busy=false;C.prog='';show()}}
  if(C.on&&typeof addEventListener==='function'){
    addEventListener('load',()=>{if(lsGet())setTimeout(load,1200)});addEventListener('online',()=>{if(!lsGet())return;C.ready?sync():load()});
    document.addEventListener('visibilitychange',()=>{if(!C.user)return;if(document.hidden){if(timer){clearTimeout(timer);timer=0;sync()}}else if(Date.now()-C.last>60000)sync()})}
  return Object.assign(C,{app:()=>F,was:()=>!!lsGet(),load,login,logout,wipe,sync,touch,_:{parts,merge,hash}})})();
