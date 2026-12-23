// Offline support. The whole app is stored on install and always served from the device.
// Bump VERSION with every release; the new copy takes over the next time the app is opened,
// never in the middle of a session.

const VERSION = '1.0.0';
const CACHE = `meditation-${VERSION}`;

const FILES = [
  './',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/audio.js',
  'js/device.js',
  'js/picker.js',
  'js/ring.js',
  'js/store.js',
  'js/streak.js',
  'audio/begin.wav',
  'audio/end.wav',
  'audio/silence.wav',
  'icons/grain.png',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) =>
    cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('meditation-') && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith(respond(request));
});

async function respond(request) {
  const cache = await caches.open(CACHE);
  const stored = request.mode === 'navigate'
    ? await cache.match('./')
    : await cache.match(request, { ignoreSearch: true });
  if (!stored) return fetch(request);
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') || '');
  return range ? slice(stored, range) : stored;
}

// Safari only plays media from servers that honour byte ranges, and a cache does not.
async function slice(response, [, from, to]) {
  const body = await response.arrayBuffer();
  const start = Number(from);
  const end = to ? Math.min(Number(to), body.byteLength - 1) : body.byteLength - 1;
  return new Response(body.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream',
      'Content-Length': String(end - start + 1),
      'Content-Range': `bytes ${start}-${end}/${body.byteLength}`,
      'Accept-Ranges': 'bytes',
    },
  });
}
