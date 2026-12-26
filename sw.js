'use strict';
/* 圏外でも開けるようにする。
   ページは、いつもネットの新しい物を先に見る。つながらない時や遅い時だけ、スマホに残した物を出す。
   残すのは、1つの版の部品が全部そろった時だけ（古い版と混ざらないように） */
const P='strikon-';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('message',e=>{const m=e.data;if(m&&m.type==='keep'&&typeof m.v==='string'&&Array.isArray(m.urls))e.waitUntil(keep(m.v,m.urls))});
async function keep(v,urls){
  const name=P+v;if(await caches.has(name)){const c=await caches.open(name);if(await c.match('ok'))return}
  try{
    const page=await fetch('./',{cache:'no-cache'});if(!page.ok||!(await page.clone().text()).includes(`VERSION='${v}'`))return;
    const c=await caches.open(name);await c.addAll(urls);await c.put('./',page);await c.put('ok',new Response('1'));
    for(const k of await caches.keys())if(k.startsWith(P)&&k!==name)await caches.delete(k);
  }catch(e){}
}
async function kept(req){for(const k of(await caches.keys()).filter(k=>k.startsWith(P)).reverse()){const c=await caches.open(k);if(!await c.match('ok'))continue;const r=await c.match(req);if(r)return r}return null}
const slow=(p,ms)=>new Promise((ok,no)=>{const t=setTimeout(()=>no(new Error('slow')),ms);p.then(r=>{clearTimeout(t);ok(r)},e=>{clearTimeout(t);no(e)})});
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(self.registration.scope))return;
  if(r.mode==='navigate'){e.respondWith((async()=>{const net=fetch(r),old=await kept('./');if(!old)return net;try{const a=await slow(net,3500);return a.ok?a:old}catch(x){return old}})());return}
  if(u.searchParams.has('v')){e.respondWith(kept(r).then(a=>a||fetch(r)));return}
  e.respondWith((async()=>{try{return await slow(fetch(r),3500)}catch(x){const a=await kept(r);if(a)return a;return fetch(r)}})());
});
