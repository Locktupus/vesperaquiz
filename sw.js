// Véspera sem ligação: guarda uma cópia de cada ficheiro que o site pede e
// usa-a quando a rede falha ou demora. Rede primeiro, sempre: com ligação, o
// site é exatamente o que está publicado (nunca fica uma versão antiga presa).
// Sem ligação, abre com o que já foi visto: a aplicação e as disciplinas já
// abertas (ou todas, depois de «Guardar tudo para usar sem ligação»).

const CACHE = 'vespera-offline-v1';
const WAIT = 4000; // ms à espera da rede antes de usar a cópia guardada

// A aplicação: a página, os estilos, os ícones e os módulos que index.html
// pré-carrega (lidos da própria página, para não haver duas listas).
async function shell() {
  const base = new URL('./', self.location).href;
  const urls = new Set(['./', 'assets/icons.svg', 'data/subjects.json', 'manifest.webmanifest']);
  try {
    const html = await (await fetch('index.html', { cache: 'no-cache' })).text();
    for (const m of html.matchAll(/(?:href|src)="([^"#?:]+\.(?:js|css|svg|png|webmanifest|json))"/g)) urls.add(m[1]);
  } catch { /* sem rede: guarda-se o resto quando houver */ }
  return [...urls].map((u) => new URL(u, base).href);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Um a um: um ficheiro que falhe não impede os outros. Da cache HTTP, se
    // lá estiver: a página acabou de os descarregar, não vale a pena outra vez.
    await Promise.all((await shell()).map((u) => fetch(u)
      .then((r) => (r.ok ? cache.put(u, r) : null)).catch(() => null)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('vespera-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || req.headers.has('range')) return;
  event.respondWith(respond(event, req, url));
});

async function respond(event, req, url) {
  const cache = await caches.open(CACHE);
  // As páginas (index.html, quiz.html…) guardam-se sem o endereço depois de «?».
  const key = req.mode === 'navigate' ? url.origin + url.pathname : req;
  const network = fetch(req).then((res) => {
    if (res.ok && res.type === 'basic') event.waitUntil(cache.put(key, res.clone()));
    return res;
  });
  network.catch(() => {}); // se já respondeu a cópia, a falha da rede não interessa
  const fallback = async () => (await cache.match(key, { ignoreSearch: req.mode === 'navigate' }))
    || (req.mode === 'navigate' ? cache.match(new URL('./', self.location).href) : undefined);

  // Rede primeiro; se falhar, a cópia; se demorar, a cópia (e a rede continua
  // a atualizar a cache em segundo plano).
  let timer;
  const slow = new Promise((resolve) => { timer = setTimeout(async () => resolve(await fallback()), WAIT); });
  try {
    const res = await Promise.race([network, slow.then((c) => c || network)]);
    clearTimeout(timer);
    return res;
  } catch (err) {
    clearTimeout(timer);
    const copy = await fallback();
    if (copy) return copy;
    throw err;
  }
}
