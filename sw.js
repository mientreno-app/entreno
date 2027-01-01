const assets=['./','index.html','styles.css','img/ejercicios.svg','manifest.webmanifest','icon-180.png',
  ...['main','body','days','compliance','guide','workout','store','sleep','import-hevy','import-shortcut','plan','progression','runplan','adjust','warmup','videos','tools','stats','reminder'].map(name=>'js/'+name+'.js')]
const prefix='entreno-'+self.registration.scope+'-'
const cacheName=prefix+'15'
const local=new Set(assets.map(path=>new URL(path,self.registration.scope).href))
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(assets.map(path=>new Request(path,{cache:"reload"})))).then(()=>self.skipWaiting())))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith(prefix)&&key!==cacheName) await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const r=event.request
  if(r.method!=='GET'||!local.has(r.url)) return
  event.respondWith((async()=>{
    try{
      const response=await fetch(r,{cache:'no-cache'})
      if(response.ok) return response
      return await caches.match(r,{cacheName}) || response
    }catch(error){
      const cached=await caches.match(r,{cacheName})
      if(cached) return cached
      throw error
    }
  })())
})
