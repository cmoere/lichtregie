// Keeps the page itself on the iPad, so that it can explain a missing connection instead of showing a browser error.
// Answers of the API are never stored.
const name = "pgb-licht-1", page = "/licht";
self.addEventListener("install", event => event.waitUntil(caches.open(name).then(cache => cache.add(page)).then(() => self.skipWaiting())));
self.addEventListener("activate", event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== name).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener("fetch", event => {
  const {pathname, searchParams, origin} = new URL(event.request.url);
  // The check before a reload must reach the server itself.
  if (event.request.method !== "GET" || origin !== location.origin || pathname !== page || searchParams.has("_reconnect")) return;
  event.respondWith((async () => {
    const cache = await caches.open(name);
    try { const answer = await fetch(event.request, {signal: AbortSignal.timeout(3000)}); if (answer.ok) await cache.put(page, answer.clone()); return answer; }
    catch { return await cache.match(page) ?? Response.error(); }
  })());
});
