/* Halqeyar 110 PWA service worker — 6.33.0 */
const VERSION='6.33.0';
const STATIC_CACHE='halqeyar-static-'+VERSION;
const PAGE_CACHE='halqeyar-pages-'+VERSION;
const SHELL=['./','./index.html','./login.html','./manifest.webmanifest','./images/halqeh-yar-mark.svg'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(STATIC_CACHE).then(cache=>cache.addAll(SHELL).catch(()=>{})))});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('halqeyar-')&&k!==STATIC_CACHE&&k!==PAGE_CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('message',event=>{if(event.data&&event.data.type==='SKIP_WAITING')self.skipWaiting()});
self.addEventListener('fetch',event=>{const req=event.request;if(req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;
const url=new URL(req.url);
if(req.mode==='navigate'||req.headers.get('accept')?.includes('text/html')){
 event.respondWith(fetch(req).then(response=>{if(response.ok){const copy=response.clone();caches.open(PAGE_CACHE).then(cache=>cache.put(req,copy))}return response}).catch(()=>caches.match(req).then(cached=>cached||caches.match('./index.html'))));return;
}
event.respondWith(caches.match(req).then(cached=>{const network=fetch(req).then(response=>{if(response.ok&&response.type==='basic'){const copy=response.clone();caches.open(STATIC_CACHE).then(cache=>cache.put(req,copy))}return response}).catch(()=>cached);return cached||network}));
});
