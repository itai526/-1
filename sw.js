// חשבון פתוח: עבודה בלי אינטרנט ותזכורות
const SHELL = 'nekamot-shell-v34';
const DATA = 'nekamot-data';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('nekamot-shell') && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // רשת קודם, ואם אין אינטרנט מהמטמון
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, {ignoreSearch: true}).then(r => r || caches.match('./index.html'))));
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)); return res; })));
  }
});

// בדיקה ברקע של נקמות שהגיע מועדן (כרום באנדרואיד, אחרי התקנה)
async function checkDue() {
  const c = await caches.open(DATA);
  const r = await c.match('due.json'); if (!r) return;
  const d = await r.json(); if (!d.notif) return;
  const n = new Date(); const day = `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`;
  const sentR = await c.match('sent.json'); const sent = sentR ? await sentR.json() : {};
  for (const it of d.items) {
    if (it.due <= day && sent[it.id] !== day) {
      sent[it.id] = day;
      await self.registration.showNotification(`הגיע הזמן: ${it.who}`, {body: it.plan || 'הנקמה מוכנה להגשה', icon: 'icon-192.png', badge: 'icon-192.png', tag: 'nk-' + it.id, data: {id: it.id}, dir: 'rtl', lang: 'he'});
    }
  }
  await c.put('sent.json', new Response(JSON.stringify(sent)));
  if (self.navigator.setAppBadge) { const cnt = d.items.filter(i => i.due <= day).length; cnt ? self.navigator.setAppBadge(cnt) : self.navigator.clearAppBadge(); }
}
self.addEventListener('periodicsync', e => { if (e.tag === 'due-check') e.waitUntil(checkDue()); });

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const id = e.notification.data && e.notification.data.id;
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(list => {
    for (const w of list) { if ('focus' in w) { w.postMessage({open: id}); return w.focus(); } }
    return self.clients.openWindow('./?open=' + encodeURIComponent(id || ''));
  }));
});
