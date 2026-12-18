const CACHE_NAME = "student-web-shell-v3";
const APP_SHELL = [
  "/",
  "/login",
  "/register",
  "/practice",
  "/mistakes",
  "/profile",
  "/parent",
  "/chinese",
  "/math",
  "/math/review",
  "/math/library",
  "/english",
  "/manifest.webmanifest",
  "/favicon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png"
];

const PRIVATE_CACHE_CLEAR_MESSAGE = "xiaoan:clear-private-caches";

function isPrivateResponse(response) {
  const cacheControl = String(
    response.headers.get("cache-control") || ""
  ).toLowerCase();
  return cacheControl.includes("private") || cacheControl.includes("no-store");
}

async function clearPrivateCaches() {
  const keys = await caches.keys();
  await Promise.all(
    keys
      .filter(
        (key) =>
          key.startsWith("student-web-private-") ||
          key.startsWith("xiaoan-private-")
      )
      .map((key) => caches.delete(key))
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
  );
  self.clients.claim();
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== PRIVATE_CACHE_CLEAR_MESSAGE) return;
  event.waitUntil(clearPrivateCaches());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  const isApiRequest =
    url.pathname === "/api" || url.pathname.startsWith("/api/");
  const isVocabAudioRequest = url.pathname.startsWith("/vocab-audio/");
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    isApiRequest ||
    isVocabAudioRequest
  ) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (!isPrivateResponse(response)) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("/", copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match("/")))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          if (response.ok && !isPrivateResponse(response)) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
    )
  );
});
