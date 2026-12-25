// Cache public Next.js assets only. Never store API or third-party responses.
const version = "careeros-shell-next-v3"
const core = [
  "/",
  "/manifest.webmanifest",
  "/icon.svg",
  "/icon-180.png",
  "/icon-192.png",
  "/icon-512.png",
]
const pages = new Set(["/", "/applications", "/suggestions", "/calendar", "/mail", "/resumes", "/settings"])
const asset = (url) =>
  url.origin === self.location.origin &&
  (url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/logos/") ||
    core.includes(url.pathname))

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(version).then((cache) => cache.addAll(core)))
})
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("careeros-shell-") && key !== version) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})
self.addEventListener("message", (event) => {
  if (event.data?.type !== "warm") return
  const urls = event.data.resources.filter((value) => asset(new URL(value)))
  event.waitUntil(
    caches.open(version).then((cache) => Promise.allSettled(urls.map((url) => cache.add(url)))),
  )
})
self.addEventListener("fetch", (event) => {
  const req = event.request
  const url = new URL(req.url)
  const page = url.origin === self.location.origin && pages.has(url.pathname)
  if (req.method !== "GET" || (!page && !asset(url)) || req.headers.has("RSC") || req.headers.has("Authorization"))
    return
  if (page && req.mode !== "navigate") return
  event.respondWith(
    (async () => {
      const cache = await caches.open(version)
      const key = page ? url.pathname : req.url
      const cached = await cache.match(key)
      if (cached && url.pathname.startsWith("/_next/static/")) return cached
      try {
        const response = await fetch(req)
        if (response.ok && !response.redirected) await cache.put(key, response.clone())
        return response
      } catch {
        return cached || Response.error()
      }
    })(),
  )
})
