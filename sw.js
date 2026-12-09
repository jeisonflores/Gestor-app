/* Gestor · trabajador de la web (solo en el navegador; la app de Android/iPhone ya trae todo adentro).
   Sirve para abrir Gestor SIN INTERNET en el celular o la computadora: guarda una copia de las pantallas.
   - Con internet siempre se usa lo más nuevo del servidor (primero la red), y la copia se actualiza sola.
   - Sin internet se usa la última copia guardada. Las ventas se guardan en el equipo y se envían solas al volver.
   - Los archivos con huella en el nombre (assets/…-abc123.js) no cambian nunca: se sirven desde la copia.
   - Nunca guarda nada de Supabase (datos, sesión) ni el video. */
const VERSION = 'gestor-v5';
const BASICOS = ['./', './index.html', './negocio.html', './puente.js', './icon.svg', './tema/base.css', './tema/gx.js',
  './tema/negocio.css', './tema/caja.css', './tema/cobranza.css', './media/presentacion-v5.jpg'];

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
