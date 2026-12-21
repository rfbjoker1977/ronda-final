const CACHE='ronda-final-public-v2';
const SHELL=[
  './','./index.html','./styles.css','./app.js','./supabase-config.js','./supabase-sync.js',
  './manifest.webmanifest','./pwa-public.css','./pwa-public.js','./imagenes/liga/ronda_final_crest_512.png'
];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE&&k.startsWith('ronda-final-public-')).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==location.origin||url.pathname.includes('/admin-app/'))return;
  const isPage=event.request.mode==='navigate';
  event.respondWith(fetch(event.request).then(response=>{const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));return response}).catch(()=>caches.match(event.request).then(cached=>cached||(isPage?caches.match('./index.html'):undefined))));
});
