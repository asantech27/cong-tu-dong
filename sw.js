// Service Worker - App Quan Ly Cua & Cong Tu Dong
const APP_VERSION = '2.1.0';
const CACHE_PREFIX = 'cuacong-v21-cache-';
const CACHE_NAME = CACHE_PREFIX + 'v3';

const CORE_ASSETS = [
  './',
  './index.html',
  './app.js',
  './manifest.json'
];

// Cai dat cache cac file cot loi
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
});

// Kich hoat va tu dong xoa sach cac phien ban cache cu cung prefix
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

// Nhan lenh cap nhat ngay tu nut "Cap nhat App moi" tren giao dien
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Chien luoc Network-First cho file noi bo, bo qua hoan toan request API ngoai
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Khong cache API Google Apps Script, OAuth, Google Drive
  if (
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com') ||
    url.hostname.includes('oauth2.googleapis.com') ||
    url.hostname.includes('accounts.google.com')
  ) {
    return;
  }

  // Chi xu ly cache cho tai nguyen cung domain GitHub Pages
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});