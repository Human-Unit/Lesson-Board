# Contributing to Lesson Board

Read [PRODUCT.md](PRODUCT.md) for product scope and [DESIGN.md](DESIGN.md) for interface conventions. [README.md](README.md) covers local setup and project history.

## Run locally

```sh
npm ci
npm test
npm start
```

Open http://localhost:3000. For collaboration checks, open a second browser profile or private window and use the same local URL. The local server uses in-memory shared state by default. Set `LESSON_STATE_FILE` to a disposable file path when testing persistence across restarts.

## Find the relevant code

| Area | Files |
| --- | --- |
| App startup and public board identity | `index.html`, `realm.js`, `connection-ui.js` |
| Canvas and editing | `board.js`, `scene.js`, `object-selection.js`, `workspace.js`, `stroke-smoothing.js`, `ink.js` |
| Tools and input | `tool-catalog.js`, `tool-palette.js`, `pen-controls.js`, `keyboard.js`, `controls.js`, `touch-controls.js`, `phone.js` |
| Panels and styling | `composer.js`, `board-menu.js`, `lesson-pages.js`, `precision.css`, `settings.css`, `mobile.css` |
| Collaboration, persistence, and recovery | `sync.js`, `api/ws.js`, `local-store.js`, `shared-store.js`, `history.js`, `backup.js` |
| Offline app shell | `sw.js`, `manifest.webmanifest` |

## Implementation guidance

- Follow the existing browser ES module and SVG architecture. Reuse the tool catalog, composer, and shared CSS tokens when extending those areas.
- Commit edits through the board’s existing operation functions so undo, sync, and persistence see the same changes. Keep transient previews and camera motion out of saved object records.
- Review client, server, and backup compatibility together when changing shared records. Exercise older saved content and simultaneous edits when the change could affect them.
- Keep expensive optional work off the drawing path. Reuse render nodes and update only affected previews. When changing a cached runtime asset, check the service worker’s asset list and cache version.
- Keep participant data, credentials, and real lesson exports out of the repository. Use synthetic fixtures and a local or isolated board for tests that change drawings.

## Verify changes

- Run `npm test` for logic coverage. For interaction changes, verify the affected flow in a desktop browser and, when relevant, a narrow touch viewport.
- For collaboration or persistence changes, verify sync between two sessions, reconnect, reload, and undo or redo. For file or format changes, also verify backup export and restore.
- For UI changes, check light and dark themes, keyboard focus and Escape, and that phone controls leave room for drawing.
- For performance claims, record the workload and browser settings. Distinguish measured input or rendering time from WebSocket round-trip time and label emulator results.
