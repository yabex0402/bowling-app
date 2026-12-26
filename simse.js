'use strict';
/* シミュレーターの音。すべて計算で作る。view＝見ている場所で、聞こえ方を変える
   simSound(c,out,{view,T,slow,hold,down,gut,fell,end,t}) … T＝当たるまでの秒、fell＝溝に落ちる秒、slow＝スローの倍率、hold＝スローの長さ（実際の秒）。止める関数を返す */
const NZ=new WeakMap();
function noiseBuf(c){let b=NZ.get(c);if(!b){b=c.createBuffer(1,c.sampleRate*3,c.sampleRate);const x=b.getChannelData(0);for(let i=0;i<x.length;i++)x[i]=Math.random()*2-1;NZ.set(c,b)}return b}
function simSound(c,out,o){
  const t0=o.t??c.currentTime+.02,M=c.createGain();M.gain.value=.86;M.connect(out);
  const V={beh:{r0:.34,r1:.12,hit:.75,lp:2600,cr:0},aud:{r0:.13,r1:.12,hit:.5,lp:1500,cr:1},pin:{r0:.03,r1:.42,hit:1,lp:6000,cr:0},big:{r0:.3,r1:.8,hit:1.15,lp:7000,cr:.8}}[o.view]||{r0:.3,r1:.2,hit:.8,lp:3000,cr:0},L=c.createBiquadFilter();L.type='lowpass';L.frequency.value=V.lp;L.connect(M);
  const noise=(t,d,type,f,q,env,to=L,f2)=>{const s=c.createBufferSource(),k=c.createBiquadFilter(),g=c.createGain();s.buffer=noiseBuf(c);s.loop=true;k.type=type;k.frequency.setValueAtTime(f,t);if(f2)k.frequency.exponentialRampToValueAtTime(f2,t+d);k.Q.value=q;g.gain.setValueAtTime(.0001,t);for(const[a,v]of env)g.gain.linearRampToValueAtTime(Math.max(.0001,v),t+a);s.connect(k).connect(g).connect(to);s.start(t,Math.random()*2);s.stop(t+d+.05)};
  const osc=(t,d,f,f2,v,type='sine',to=L,a=.004)=>{const s=c.createOscillator(),g=c.createGain();s.type=type;s.frequency.setValueAtTime(f,t);s.frequency.exponentialRampToValueAtTime(Math.max(12,f2),t+d);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+a);g.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(g).connect(to);s.start(t);s.stop(t+d+.03)};
  // 差し替えの音がある時は、それを鳴らす。fit＝その長さで切る
  const F=o.files||{},file=(k,t,v,d,rate=1)=>{const b=F[k];if(!b)return false;const s=c.createBufferSource(),g=c.createGain();s.buffer=b;s.playbackRate.value=rate;g.gain.value=v;if(d){s.loop=true;g.gain.setValueAtTime(v,t+Math.max(0,d-.05));g.gain.linearRampToValueAtTime(.0001,t+d);s.stop(t+d+.02)}s.connect(g).connect(L);s.start(t);return true};
  // ピンのはじける音（木の、かたい音）。p＝高さの倍率
  const clk=(t,v,p=1)=>{const f=(620+Math.random()*1000)*p;osc(t,.075/p,f,f*.82,v*.5,'triangle');osc(t,.05/p,f*2.63,f*2.3,v*.2,'sine');noise(t,.05/p,'bandpass',f*2.2,1.4,[[.002,v*.8],[.05/p,.0001]])};
  // 置いた音と、転がる音
  osc(t0,.22,120,48,V.r0*1.3);noise(t0,.12,'lowpass',420,.7,[[.004,V.r0*1.1],[.12,.0001]]);
  const T=o.gut?o.fell:o.T,cut=o.view==='big'&&!o.gut?T-.13:T;   // 大迫力：当たる直前に、一瞬だけ音を消す
  const R=(a,b,v0,v1,f)=>{if(b-a<.05)return;const d=b-a;noise(t0+a,d+.04,'lowpass',f,.9,[[.05,v0],[d,v1],[d+.03,.0001]],L,f*1.45);noise(t0+a,d+.04,'bandpass',f*3.4,.8,[[.05,v0*.28],[d,v1*.34],[d+.03,.0001]]);for(let t=a+.1;t<b-.03;t+=.085+Math.random()*.03)osc(t0+t,.09,64+Math.random()*14,46,(v0+(v1-v0)*(t-a)/d)*.32)};
  if(!file('sim_roll',t0+.03,(V.r0+V.r1)*1.1,cut-.03))R(.03,cut,V.r0,V.r1,190);
  if(o.gut){const t=t0+o.fell,g=.9;if(!file('sim_gut',t,g)){osc(t,.3,150,46,.75*g);clk(t,.5,.45);noise(t,.2,'bandpass',380,.8,[[.004,.6*g],[.2,.0001]]);osc(t+.13,.2,120,50,.4*g)}R(o.fell+.12,o.end,.42,.16,130);if(V.cr)crowd(t+.35,'sigh',V.cr);return stop}
  const h=t0+o.T,s=o.hold||0,k=s?o.slow:1,v=V.hit*(.55+.045*o.down);
  if(o.down&&F.sim_hit){file('sim_hit',h,v*1.2,0,s?.42:1);if(s){osc(h,.9,92,26,v*1.1);osc(h+s,.5,70,34,v*.7)}}else{
  osc(h,s?.9:.42,s?92:128,s?26:40,v*1.15);noise(h,s?.7:.3,'lowpass',s?520:1500,.6,[[.004,v*.95],[s?.7:.3,.0001]],L,s?120:300);if(o.down)noise(h,.09,'bandpass',2300,.5,[[.002,v*.9],[.09,.0001]]);
  const n=o.down?6+Math.round(o.down*2.4):0;
  for(let i=0;i<n;i++){const u=Math.random()**1.7*.85;if(s){const a=u<s/k?u*k:s+(u-s/k);clk(h+.03+a,v*.42*(1-u*.6),a<s?.42:1)}else clk(h+.01+u,v*.46*(1-u*.65))}}
  if(s){noise(h+.05,s,'bandpass',900,.6,[[s*.3,.1],[s*.9,.16],[s,.0001]],L,240);osc(h+s,.5,70,34,v*.7)}
  if(o.down===10&&o.view==='big'){osc(h+s+.12,1.5,58,30,.95,'sine',L,.02);noise(h+s+.12,1.2,'lowpass',240,.7,[[.03,.6],[1.2,.0001]])}
  if(V.cr)crowd(h+s+.22,o.down===10?'cheer':o.down>=8?'ooh':'few',V.cr);
  /* 観客：たくさんの声（のこぎり波）を、母音の形のフィルターに通す。拍手は短い音をたくさん重ねる */
  function crowd(t,k,g){
    if(file('sim_'+k,t,g))return;
    const B=c.createGain();B.gain.value=g*.9;B.connect(M);
    const voice=(n,d,f0,f1,F,vol,up=.18)=>{const P=c.createGain();P.gain.setValueAtTime(.0001,t);P.gain.linearRampToValueAtTime(vol,t+up);P.gain.setValueAtTime(vol,t+d*.45);P.gain.exponentialRampToValueAtTime(.0004,t+d);for(const[f,q,a]of F){const b=c.createBiquadFilter(),z=c.createGain();b.type='bandpass';b.frequency.value=f;b.Q.value=q;z.gain.value=a;P.connect(b).connect(z).connect(B)}
      for(let i=0;i<n;i++){const s=c.createOscillator(),z=c.createGain(),m=Math.random()<.45?1.75:1,a=t+Math.random()*up,e=.9+Math.random()*.22;s.type='sawtooth';s.frequency.setValueAtTime(f0*m*e*.86,a);s.frequency.linearRampToValueAtTime(f0*m*e*1.08,a+.22);s.frequency.linearRampToValueAtTime(f1*m*e,t+d);const w=c.createOscillator(),y=c.createGain();w.frequency.value=4+Math.random()*3;y.gain.value=f0*m*.018;w.connect(y).connect(s.frequency);z.gain.value=.5/Math.sqrt(n);s.connect(z).connect(P);s.start(a);s.stop(t+d);w.start(a);w.stop(t+d)}};
    const claps=(n,a,d,v)=>{for(let i=0;i<n;i++){const u=t+a+Math.random()**1.25*d;noise(u,.03,'bandpass',900+Math.random()*1500,1.1,[[.001,v*(.35+Math.random()*.65)],[.03,.0001]],B)}};
    const A=[[780,5,1],[1220,7,.6],[2700,6,.22]];
    if(k==='cheer'){voice(16,2.6,230,205,A,1.5);noise(t,2.6,'bandpass',1500,.5,[[.2,.2],[1.3,.17],[2.6,.0001]],B);claps(110,.15,2.5,.55);osc(t+.35,.5,1500,2300,.05,'sine',B,.05);osc(t+.95,.55,1650,2400,.045,'sine',B,.05)}
    if(k==='ooh'){voice(11,1.3,190,150,[[430,6,1],[820,7,.55],[2500,6,.08]],1.2);claps(34,.35,1.5,.42)}
    if(k==='few')claps(11,.2,1.5,.34);
    if(k==='sigh')voice(12,1.7,215,120,[[760,5,1],[1150,7,.5],[2600,6,.1]],1.1,.14);
  }
  function stop(){try{M.gain.cancelScheduledValues(c.currentTime);M.gain.setTargetAtTime(0,c.currentTime,.04);setTimeout(()=>M.disconnect(),400)}catch(e){}}
  return stop;
}
if(typeof module!=='undefined')module.exports={simSound};
