// Service worker: cachea todo lo necesario para que la app funcione sin internet.
// Si cambiás archivos de la app, subí el número de VERSION para que los celulares bajen la versión nueva.
const VERSION = 'anotador-v38';

const ARCHIVOS = [
  './',
  './index.html',
  './manifest.json',
  './css/estilos.css',
  './css/fuentes/PatrickHand-Regular.woff2',
  './js/app.js',
  './js/ui.js',
  './js/storage.js',
  './js/truco.js',
  './js/podrida.js',
  './js/historial.js',
  './js/personas.js',
  './js/selector-personas.js',
  './js/nube.js',
  './js/grupo.js',
  './js/manual.js',
  './js/avisos.js',
  './js/nombres.js',
  './js/recap.js',
  './js/recap-datos.js',
  './img/pats.jpg',
  './img/manual/p01.jpg',
  './img/manual/p02.jpg',
  './img/manual/p03.jpg',
  './img/manual/p04.jpg',
  './img/manual/p05.jpg',
  './img/manual/p06.jpg',
  './img/manual/p07.jpg',
  './img/manual/p08.jpg',
  './img/manual/p09.jpg',
  './img/manual/p10.jpg',
  './img/cartas/basto-1.webp',
  './img/cartas/basto-10.webp',
  './img/cartas/basto-11.webp',
  './img/cartas/basto-12.webp',
  './img/cartas/basto-2.webp',
  './img/cartas/basto-3.webp',
  './img/cartas/basto-5.webp',
  './img/cartas/basto-7.webp',
  './img/cartas/copa-1.webp',
  './img/cartas/copa-12.webp',
  './img/cartas/copa-2.webp',
  './img/cartas/copa-3.webp',
  './img/cartas/copa-4.webp',
  './img/cartas/copa-7.webp',
  './img/cartas/dorso.webp',
  './img/cartas/espada-1.webp',
  './img/cartas/espada-10.webp',
  './img/cartas/espada-11.webp',
  './img/cartas/espada-12.webp',
  './img/cartas/espada-2.webp',
  './img/cartas/espada-3.webp',
  './img/cartas/espada-5.webp',
  './img/cartas/espada-6.webp',
  './img/cartas/espada-7.webp',
  './img/cartas/oro-1.webp',
  './img/cartas/oro-10.webp',
  './img/cartas/oro-11.webp',
  './img/cartas/oro-12.webp',
  './img/cartas/oro-2.webp',
  './img/cartas/oro-3.webp',
  './img/cartas/oro-4.webp',
  './img/cartas/oro-5.webp',
  './img/cartas/oro-6.webp',
  './img/cartas/oro-7.webp',
  './iconos/icono-192.png',
  './iconos/icono-512.png',
  './iconos/icono-maskable-512.png',
  // SDK de Firebase (para el registro compartido del grupo). Va por CDN porque
  // es un paquete modular pensado justo para usarse así, sin bundler; una vez
  // cacheado acá, sigue disponible aunque no haya internet.
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => Promise.allSettled(
      // cache: 'reload' saltea la caché HTTP del navegador (GitHub Pages permite
      // guardar archivos 10 min): evita que la versión nueva se quede con copias viejas.
      ARCHIVOS.map((archivo) => cache.add(new Request(archivo, { cache: 'reload' })).catch((err) => console.warn('No se pudo cachear', archivo, err)))
    )).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((claves) => Promise.all(
      claves.filter((clave) => clave !== VERSION).map((clave) => caches.delete(clave))
    )).then(() => self.clients.claim())
  );
});

// Aviso push (llega aunque la app esté cerrada). Siempre hay que mostrar una
// notificación; iPhone y Chrome cancelan la suscripción si un push no muestra nada.
self.addEventListener('push', (event) => {
  let datos = {};
  try { datos = event.data ? event.data.json() : {}; } catch (e) { datos = {}; }
  event.waitUntil(self.registration.showNotification(datos.titulo || 'Anotador VDK', {
    body: datos.cuerpo || 'Se jugó una partida',
    icon: './iconos/icono-192.png',
    badge: './iconos/icono-192.png',
    tag: 'partida-vdk',
    renotify: true,
    data: { url: datos.url || './' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destino = new URL((event.notification.data && event.notification.data.url) || './', self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
    const abierta = ventanas.find((v) => v.url.startsWith(self.registration.scope));
    return abierta ? abierta.focus() : self.clients.openWindow(destino);
  }));
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // La música del recap va directo a la red: el iPhone la pide de a pedazos
  // (Range) y no la reproduce si se le contesta el archivo entero de la caché.
  if (event.request.url.includes('/audio/') || event.request.headers.has('range')) return;
  // Solo intervenimos en los recursos propios de la app y el SDK de Firebase.
  // Todo lo demás (sobre todo las llamadas en tiempo real de Firestore) pasa
  // de largo sin que el service worker las toque.
  const url = event.request.url;
  const esRecursoConocido = url.startsWith(self.location.origin) || url.startsWith('https://www.gstatic.com/firebasejs/');
  if (!esRecursoConocido) return;
  event.respondWith(
    caches.match(event.request).then((respuestaCache) => {
      const buscarEnRed = fetch(event.request).then((respuestaRed) => {
        if (respuestaRed && respuestaRed.status === 200) {
          const copia = respuestaRed.clone();
          caches.open(VERSION).then((cache) => cache.put(event.request, copia));
        }
        return respuestaRed;
      }).catch(() => respuestaCache);
      return respuestaCache || buscarEnRed;
    })
  );
});
