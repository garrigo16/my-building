// sw.js - v621: service worker de la oficina como app (PWA) en el móvil. v637: que se instale como app de verdad (Brave/Chrome
// Android) y a pantalla completa. No guarda NADA en caché: la página, los ficheros y /api/ van siempre a la red (los datos son en
// vivo y la página se renueva sola; /api/ ni se toca). Solo, si el PC no contesta (Tailscale apagado, PC dormido), una página corta
// que lo dice en vez del error del navegador, oscura como el cielo del Refugio y borde a borde.
"use strict";
const SIN_RED = "<!doctype html><html lang=es><meta charset=utf-8>" +
  "<meta name=viewport content='width=device-width,initial-scale=1,viewport-fit=cover'><meta name=theme-color content='#0b1026'><title>Oficina</title>" +
  "<body style='margin:0;min-height:100vh;box-sizing:border-box;font:16px system-ui;background:#0b1026;color:#eadfcb;" +
  "padding:calc(24px + env(safe-area-inset-top)) calc(24px + env(safe-area-inset-right)) calc(24px + env(safe-area-inset-bottom)) calc(24px + env(safe-area-inset-left))'>" +
  "<h1 style='font-size:20px'>No llego al PC</h1>" +
  "<p>Comprueba que Tailscale está conectado en el móvil y que el PC está encendido con la oficina abierta.</p>" +
  "<p><button onclick='location.reload()' style='font:inherit;min-height:44px;padding:10px 16px;border-radius:10px;border:0;background:#e09a63;color:#1d1817'>Reintentar</button></p>";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET" || r.mode !== "navigate" || new URL(r.url).pathname.startsWith("/api/")) return;   // lo demás, sin tocar
  e.respondWith(fetch(r).catch(() => new Response(SIN_RED, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } })));
});
