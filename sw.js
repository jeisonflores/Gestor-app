/* Gestor · trabajador de la web (solo en el navegador; la app de Android/iPhone ya trae todo adentro).
   Sirve para abrir Gestor SIN INTERNET en el celular o la computadora: guarda una copia de las pantallas.
   - Con internet siempre se usa lo más nuevo del servidor (primero la red), y la copia se actualiza sola.
   - Sin internet se usa la última copia guardada. Las ventas se guardan en el equipo y se envían solas al volver.
   - Los archivos con huella en el nombre (assets/…-abc123.js) no cambian nunca: se sirven desde la copia.
   - Nunca guarda nada de Supabase (datos, sesión) ni el video.
   - Avisos con Gestor cerrado (Web Push, función «avisos-push»): los muestra y, al tocarlos, abre Gestor
     (el de stock bajo trae el botón «Armar pedido»). */
const VERSION = 'gestor-v6';
const BASICOS = ['./', './index.html', './negocio.html', './puente.js', './icon.svg', './tema/base.css', './tema/gx.js',
  './tema/negocio.css', './tema/caja.css', './tema/cobranza.css', './media/presentacion-v5.jpg',
  './manifest.webmanifest', './icono-192.png'];

self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(VERSION).then(c => Promise.all(BASICOS.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function guardar(req, res) {
  if (res && res.ok && res.type === 'basic') {
    const copia = res.clone();
    caches.open(VERSION).then(c => c.put(req, copia)).catch(() => {});
  }
  return res;
}

// primero la red (con un tope de espera para las pantallas); si no hay, la copia
// «no-cache»: pregunta siempre al servidor si hay versión nueva (si no, el navegador usaba su propia copia
// hasta 10 minutos y una versión recién publicada no se veía al abrir la app).
async function primeroRed(req, tope) {
  const red = fetch(req.mode === 'navigate' ? req.url : req, { cache: 'no-cache' }).then(r => guardar(req, r));
  try {
    if (!tope) return await red;
    return await Promise.race([red, new Promise((_, no) => setTimeout(() => no(new Error('lento')), tope))]);
  } catch (e) {
    const copia = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (copia) return copia;
    return red;
  }
}

async function primeroCopia(req) {
  const copia = await caches.match(req);
  return copia || fetch(req).then(r => guardar(req, r));
}

self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;                 // Supabase, SUNAT, WhatsApp: siempre directo
  if (/\.(mp4|webm|apk|aab)$/i.test(url.pathname) || req.headers.has('range')) return;
  if (/\/assets\/[^/]+-[\w-]{6,}\.\w+$/.test(url.pathname)) { ev.respondWith(primeroCopia(req)); return; }
  ev.respondWith(primeroRed(req, req.mode === 'navigate' ? 6000 : 0));
});

// aviso del servidor (cifrado para este navegador; aquí ya llega descifrado): { titulo, cuerpo, url, tag, acciones? }
// acciones: botones del aviso, p. ej. «Armar pedido» en el de stock bajo (el iPhone no muestra botones: al tocar el
// aviso se abre su pantalla normal).
self.addEventListener('push', ev => {
  let d = {};
  try { d = ev.data ? ev.data.json() : {}; } catch (e) { d = { cuerpo: ev.data ? ev.data.text() : '' }; }
  const url = new URL(d.url || './', self.registration.scope).href;
  const acc = (Array.isArray(d.acciones) ? d.acciones : []).filter(a => a && a.accion && a.titulo).slice(0, 2);
  const urls = {};
  for (const a of acc) urls[a.accion] = new URL(a.url || d.url || './', self.registration.scope).href;
  const opc = {
    body: d.cuerpo || 'Tienes avisos nuevos.', tag: d.tag || 'gestor', renotify: true,
    icon: './icono-192.png', badge: './icono-192.png', lang: 'es', data: { url, urls },
  };
  if (acc.length) opc.actions = acc.map(a => ({ action: String(a.accion), title: String(a.titulo) }));
  ev.waitUntil(self.registration.showNotification(d.titulo || 'Gestor', opc));
});

// al tocar el aviso (o uno de sus botones): usa la ventana de Gestor que ya esté abierta, o abre una
self.addEventListener('notificationclick', ev => {
  ev.notification.close();
  const datos = ev.notification.data || {};
  const url = (ev.action && datos.urls && datos.urls[ev.action]) || datos.url || self.registration.scope;
  ev.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(vs => {
    const v = vs.find(c => c.url.startsWith(self.registration.scope) && 'focus' in c);
    if (v) return v.navigate(url).then(c => (c || v).focus()).catch(() => v.focus());
    return self.clients.openWindow(url);
  }));
});
