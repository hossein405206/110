/* Halqeyar service worker — cache policy tuned for reliable app updates. */
const VERSION='7.0.1';
const STATIC_CACHE='halqeyar-static-'+VERSION+'-ui1';
const PAGE_CACHE='halqeyar-pages-'+VERSION+'-ui1';
const SHELL=['./','./index.html','./login.html','./manifest.webmanifest','./images/pwa-icon.svg'];

self.addEventListener('install',event=>{
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then(cache=>cache.addAll(SHELL).catch(()=>{}))
      .then(()=>self.skipWaiting())
  );
});

self.addEventListener('activate',event=>{
  event.waitUntil(
    caches.keys()
      .then(keys=>Promise.all(keys.filter(key=>key.startsWith('halqeyar-')&&key!==STATIC_CACHE&&key!==PAGE_CACHE).map(key=>caches.delete(key))))
      .then(()=>self.clients.claim())
  );
});

self.addEventListener('message',event=>{
  if(event.data&&event.data.type==='SKIP_WAITING')self.skipWaiting();
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin)return;

  const url=new URL(request.url);
  const isNavigation=request.mode==='navigate'||request.headers.get('accept')?.includes('text/html');
  const isCodeAsset=/\.(?:js|css)$/i.test(url.pathname);

  if(isNavigation){
    event.respondWith(
      fetch(request).then(response=>{
        if(response.ok){const copy=response.clone();caches.open(PAGE_CACHE).then(cache=>cache.put(request,copy));}
        return response;
      }).catch(()=>caches.match(request).then(cached=>cached||caches.match('./index.html')))
    );
    return;
  }

  // Never serve stale application code while online. Other assets may use cache-first.
  if(isCodeAsset){
    event.respondWith(
      fetch(request).then(response=>{
        if(response.ok&&response.type==='basic'){const copy=response.clone();caches.open(STATIC_CACHE).then(cache=>cache.put(request,copy));}
        return response;
      }).catch(()=>caches.match(request))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached=>{
      if(cached)return cached;
      return fetch(request).then(response=>{
        if(response.ok&&response.type==='basic'){const copy=response.clone();caches.open(STATIC_CACHE).then(cache=>cache.put(request,copy));}
        return response;
      });
    })
  );
});
