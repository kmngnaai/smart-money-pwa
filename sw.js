"use strict";
const CACHE="smart-money-pwa-static-1.5.0-p6fast";
const ASSETS=["./","./index.html","./core.js","./extra.js","./templates.js","./categories.js","./categories-ui.js","./category-backup.js","./report-ui.js","./app.js","./bank-reconcile.js","./bank-review-ui.js","./cloud-p1.js","./cloud-sync.js","./templates-sync.js","./templates-cloud-ui.js","./category-sync.js","./category-cloud-ui.js","./cloud-ui.js","./style.css","./manifest.webmanifest","./icon-192.png","./icon-512.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(u=>new Request(u,{cache:"reload"}))))));
self.addEventListener("activate",e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith("smart-money-pwa-static-")&&k!==CACHE)await caches.delete(k);await self.clients.claim();})()));
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==self.location.origin||!u.pathname.startsWith(new URL("./",self.location.href).pathname))return;
// The optional OCR child is network-loaded; do not serve the app shell in its place.
if(e.request.mode==="navigate"&&u.pathname===new URL("./bank-ocr.html",self.location.href).pathname)return;
if(e.request.mode==="navigate"){e.respondWith(caches.open(CACHE).then(c=>c.match("./index.html")).then(r=>r||fetch(e.request)));return;}
if(ASSETS.some(a=>new URL(a,self.location.href).href===u.href))e.respondWith(caches.open(CACHE).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)));});
