// sw.js - v621: service worker mínimo para instalar la oficina como app (PWA) en el móvil. No guarda nada: /api/ y la página
// van siempre a la red (los datos son en vivo y la página se renueva sola). Solo, si el PC no contesta (Tailscale apagado, PC
// dormido), una página corta que lo dice en vez del error del navegador.
"use strict";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET" || r.mode !== "navigate" || new URL(r.url).pathname.startsWith("/api/")) return;   // lo demás, sin tocar
  e.respondWith(fetch(r).catch(() => new Response(
    "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>Oficina</title>" +
    "<body style='font:16px system-ui;padding:24px;background:#f3f0e9;color:#1d1b18'><h1 style='font-size:20px'>No llego al PC</h1>" +
    "<p>Comprueba que Tailscale está conectado en el móvil y que el PC está encendido con la oficina abierta.</p>" +
    "<p><button onclick='location.reload()' style='font:inherit;padding:10px 16px'>Reintentar</button></p>",
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } })));
});
