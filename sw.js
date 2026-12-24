const cache = 'lesson-board-v34-modules-2';
const assets = [
  '/',
  '/client/classroom/board-library.js',
  '/client/classroom/lesson-pages.js',
  '/client/classroom/lesson-tools.js',
  '/client/classroom/participants.js',
  '/client/collaboration/board-status.js',
  '/client/collaboration/connection-ui.js',
  '/client/collaboration/motion.js',
  '/client/collaboration/outbox.js',
  '/client/collaboration/snapshot.js',
  '/client/collaboration/sync.js',
  '/client/core/board.js',
  '/client/core/history.js',
  '/client/core/object-selection.js',
  '/client/core/operations.js',
  '/client/core/realm.js',
  '/client/core/scene.js',
  '/client/core/workspace.js',
  '/client/rendering/cursors.js',
  '/client/rendering/formula.js',
  '/client/rendering/ink.js',
  '/client/rendering/stroke-smoothing.js',
  '/client/rendering/svg-renderer.js',
  '/client/storage/backup.js',
  '/client/storage/download.js',
  '/client/storage/image.js',
  '/client/storage/local-store.js',
  '/client/styles/appearance.css',
  '/client/styles/board-library.css',
  '/client/styles/classroom.css',
  '/client/styles/edge.css',
  '/client/styles/interface-motion.css',
  '/client/styles/lesson-pages.css',
  '/client/styles/lesson-tools.css',
  '/client/styles/mobile.css',
  '/client/styles/participants.css',
  '/client/styles/precision.css',
  '/client/styles/session.css',
  '/client/styles/settings.css',
  '/client/styles/style.css',
  '/client/styles/tool-palette.css',
  '/client/styles/toolbar.css',
  '/client/tools/geometry-tools.js',
  '/client/tools/gif-picker.js',
  '/client/tools/math-tools.js',
  '/client/tools/sticky.js',
  '/client/tools/tool-catalog.js',
  '/client/tools/tool-palette.js',
  '/client/tools/tool-preferences.js',
  '/client/ui/appearance.js',
  '/client/ui/board-menu.js',
  '/client/ui/camera-controls.js',
  '/client/ui/composer.js',
  '/client/ui/controls.js',
  '/client/ui/tabs.js',
  '/client/ui/design-model.js',
  '/client/ui/dock-visibility.js',
  '/client/ui/icons.js',
  '/client/ui/interface-motion.js',
  '/client/ui/keyboard.js',
  '/client/ui/minimap.js',
  '/client/ui/pen-controls.js',
  '/client/ui/phone.js',
  '/client/ui/settings-sections.js',
  '/client/ui/touch-controls.js',
  '/index.html',
  '/manifest.webmanifest',
  '/public/icons/apple-touch-icon.png',
  '/public/icons/favicon.png',
  '/public/icons/icon-192.png',
  '/public/icons/icon-512.png',
  '/public/icons/icon.svg',
  '/shared/lesson-policy.js',
  '/shared/shapes.js',
  '/shared/versions.js'
];
self.addEventListener('install', (e) => e.waitUntil(caches.open(cache).then((c) => c.addAll(assets))));
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('lesson-board-') && k !== cache).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  )
);
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || u.pathname.startsWith('/api/'))
    return;
  if (!assets.includes(u.pathname) && e.request.mode !== 'navigate') return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) {
          const copy = r.clone();
          caches
            .open(cache)
            .then((c) => c.put(e.request.mode === 'navigate' ? '/' : e.request, copy))
            .catch(() => {});
        }
        return r;
      })
      .catch(
        async () =>
          (await caches.match(e.request)) ||
          (await caches.match(e.request.mode === 'navigate' ? '/' : u.pathname)) ||
          Response.error()
      )
  );
});
