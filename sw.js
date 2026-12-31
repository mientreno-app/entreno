const assets=['./','index.html','styles.css','manifest.webmanifest','icon-180.png',
  ...['main','store','sleep','import-hevy','import-shortcut','plan','progression','athletedata'].map(name=>'js/'+name+'.js')]
const prefix='entreno-'+self.registration.scope+'-'
const cacheName=prefix+'4'
const local=new Set(assets.map(path=>new URL(path,self.registration.scope).href))
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(assets))))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith(prefix)&&key!==cacheName) await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const r=event.request
  if(r.method!=='GET'||!local.has(r.url)) return
  event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(r))||fetch(r)))
})
