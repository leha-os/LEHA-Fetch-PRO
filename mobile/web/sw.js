/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  if (
    event.request.method !== 'POST' ||
    event.request.url !== new URL('receive', self.registration.scope).href
  )
    return;
  event.respondWith(
    (async () => {
      const fields = await event.request.formData();
      const text = ['url', 'text', 'title'].map((k) => fields.get(k)).join(' ');
      const url = text.match(/https?:\/\/[^\s<>]+/i)?.[0] || '';
      return Response.redirect(self.registration.scope + '#' + encodeURIComponent(url), 303);
    })(),
  );
});
