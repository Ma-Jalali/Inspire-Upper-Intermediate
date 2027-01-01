/* Inspire service worker: makes the hub installable, keeps a copy for when the
   connection drops, and shows push reminders. The app itself opens from the saved copy at
   once and a newer one is fetched behind it; a new release (a new CACHE number) is picked up
   by the page (see "Automatic updates" in index.html). Course content and progress come from the database. */
const CACHE = 'inspire-v236';
/* pictures and fonts keep their own cache, so a new release doesn't download them all again */
const KEEP = 'inspire-keep-1';
const SHELL = ['./', './index.html', './art/profile-art.js', './art/songs.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-64.png'];
const CDN = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.plyr.io'];

self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(SHELL.map(function(u){ return new Request(u, {cache:'reload'}); })); }).then(function(){ return self.skipWaiting(); }));
  /* if anything fails to arrive, the install fails and the version that works stays; the browser tries again later */
});
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k !== CACHE && k !== KEEP; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});

const PAGE = './index.html';
/* the page: the saved copy straight away, and a fresh one kept for next time */
function pageFirst(e){
  const net = fetch(new Request(e.request.url, {cache:'no-cache', credentials:'same-origin'})).then(function(res){
    if(!res || !res.ok) return res;
    const copy = res.clone();
    return caches.open(CACHE).then(function(c){ return c.put(PAGE, copy); }).catch(function(){}).then(function(){ return res; });
  });
  e.waitUntil(net.catch(function(){}));
  e.respondWith(caches.open(CACHE).then(function(c){ return c.match(PAGE); }).then(function(hit){ return hit || net; }));
}
function staleWhileRevalidate(req, name){
  return caches.open(name || CACHE).then(function(c){
    return c.match(req).then(function(hit){
      const net = fetch(req).then(function(res){ if(res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); return res; }).catch(function(){ return hit || Response.error(); });
      return hit || net;
    });
  });
}
self.addEventListener('fetch', function(e){
  const req = e.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  if(url.origin === self.location.origin){
    if(req.headers.has('range')) return;
    if(/\/(index\.html)?$/.test(url.pathname)){ pageFirst(e); return; }
    e.respondWith(staleWhileRevalidate(req, /\.webp$/.test(url.pathname) ? KEEP : CACHE)); return;
  }
  if(CDN.indexOf(url.hostname) !== -1){ e.respondWith(staleWhileRevalidate(req, KEEP)); return; }
  /* everything else (the database, dictionaries, videos) goes straight to the network */
});

/* push: reminders and class news sent by the Supabase "push" function */
self.addEventListener('push', function(e){
  let d = {};
  try{ d = e.data ? e.data.json() : {}; }catch(err){ d = {body: e.data ? e.data.text() : ''}; }
  const title = d.title || 'Inspire';
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    tag: d.tag || 'inspire',
    renotify: !!d.renotify,
    data: {url: d.url || './'}
  }));
});
self.addEventListener('notificationclick', function(e){
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type:'window', includeUncontrolled:true}).then(function(list){
    for(const c of list){ if(c.url.indexOf(self.registration.scope) === 0 && 'focus' in c){ if(target !== c.url && 'navigate' in c) c.navigate(target); return c.focus(); } }
    return self.clients.openWindow(target);
  }));
});
