# Lesson Board

Real-time mathematical whiteboard with a preserved original classroom and isolated new boards. [Live application](https://lesson-board-diamond-dogs2.vercel.app).

## Teacher classroom

Run `npm ci` and `npm run classroom`, then open http://localhost:3100. Use a second browser profile for the student. [Classroom setup, Railway and backups](docs/CLASSROOM.md) covers sign-in, isolated storage, permissions and recovery. The classroom uses a separate server entry point. Existing public rooms remain on the original deployment.

## Local development

```sh
npm install
npm start
```

Open http://localhost:3000. Run `npm test` for existing logic tests. Frontend source was recovered from the v17 production deployment. The WebSocket server is a reconstructed compatible implementation based on earlier source; v23 includes local two-session and WebSocket regression checks. Shared rooms store records in a private Vercel Blob store and local records in the browser. MathJax requires connectivity. Icons are bundled locally. See PRODUCT.md and DESIGN.md.

## v18 teaching toolkit

Open Math & teaching (⋯) for laser pointer, highlighter, object eraser, line/circle recognition, function plots, measured triangles, fraction diagrams, number lines, percentage bars, virtual ruler/protractor/compass/set square, exercise timer, reveal cards, frames, local lesson history and minimap. Shift-click selects multiple objects; Ctrl/Cmd+A, D, G and Shift+G select all, duplicate, group and ungroup. Copy/cut/paste, locking and layer ordering are in Object actions. Follow participants in their panel. Object locks and hidden answers are UI conveniences, not access control. Local history uses IndexedDB; shared state persists as of v26. PWA caches local app assets, not external assets. Browser testing remains required.

## v19 workflow refactor
Text, formulas and sticky notes use an anchored composer and docked inspector. Math tools use the shared nonmodal form with live preview; simple instruments and triangles insert directly. Search tools, batch eraser history, conditional selection actions, follow/minimap exit controls and improved local snapshot import/export. See docs/V19-REFACTOR-PLAN.md. No browser certification yet.

## v20 tool organization
Nine grouped toolbar categories, last-used tool per category, compact flyouts, and search (Ctrl/Cmd+K). Search all tools by name or alias; arrows and Enter select, Escape closes. Existing shortcuts and object inspector remain. No new server protocol.

## v22 mobile
Finger drawing, two-finger pan/pinch, larger touch targets, scrollable left categories, compact mobile editors and manual object properties. Browser and real-device verification remain required.

## v23 · Live lessons

- Open Search with Ctrl/Cmd+K. Star tools to pin them above recent tools. Search also accepts Russian names, including ластик, дроби and ручка. The width menu saves up to four ink and width pairs.
- Use E to split freehand ink. Object eraser removes a whole object. Hold Alt while moving a selection to bypass alignment guides. Previous paper-colored eraser marks remain compatible.
- In Teaching, create a lesson frame, then a student area. Move between frames with the arrows. Show all visits a frame once for participants who allow it. Return restores the earlier view. Follow stays active until stopped or the student pans or zooms.
- Select a fraction and tap a part to shade through it. Compare copies the bar. ×2 doubles both numbers at the same scale. Toggle graph curves with f1–f5. The plotter validates each expression before insertion.
- Use Compass & arcs for a radius and sweep. Drag from the center to set radius, or drag the endpoint to change the angle. Shift snaps to 15°. Choose 360° for a circle. Existing compass diagrams retain their original appearance until edited.
- Unsubmitted math and text drafts are held in the open tab when switching tools. Cancel discards them. The last three inserted LaTeX expressions are stored in this browser. Preview in Lesson history shows the first 400 objects of a snapshot.
- Undo and redo check versions locally and on the server before changing a shared object. A conflicting group is skipped together. Shared history needs a connection and a batch under 4.9 MB. This does not serialize ordinary simultaneous edits. Use the same app version in both tabs.

Run npm test for logic and local WebSocket checks. The manual release checks are in docs/V23-CHECKS.md.

## v24 · Lower-latency collaboration

- Keep the single WebSocket room in one compute region. The project default and vercel.json both use fra1. Check the actual running region with GET /api/ws and Settings → Collaboration.
- The browser preloads the board modules in parallel. MathJax loads asynchronously. A WebSocket handshake can take up to 20 seconds before the browser retries. A snapshot-end event releases queued edits when the initial server state has arrived.
- Pointer and ink updates share a 24 ms scheduler. Only the latest pending preview is retained. A preview has at most 144 points and omits stylus pressure. Releasing a stroke queues the complete edit in the same event loop turn, preserving pressure, fidelity and undo.
- Round-trip time is measured by WebSocket ping and pong. The drawing preview interval and local dispatch time are separate measurements. Network conditions and the client's route affect the end-to-end delay.

## v25 · Adaptive ink and compact phone layout

- Black, near-black neutral strokes and the default pen appear white on dark paper. This also applies to existing lines, live previews and saved pens. The board retains the source colors so participants can use different canvas themes. Switch back to light paper to see the originals.
- On phones, tap the color dot for ink and thickness. Tap Search to browse all nine tool groups or type a tool name. Tap the selected pen, eraser or selection tool again to see related tools.
- Open the top-right menu for Dark mode, zoom, sharing and settings. The shortcut switches the canvas and panels together. Settings → Appearance lets you change them independently. When frames are present, tap the frame counter for navigation.

## v26 · Reliability and touch input

The board is a single shared room. Anyone with the link can read and change it. The storage container is private, but the board is public. Avoid sensitive content.

- The server saves a compressed snapshot of the latest object versions, including deletions, to private Vercel Blob. Production and preview use separate paths. Link a private store to the project so the server receives BLOB_READ_WRITE_TOKEN. Keep the token server-side.
- Opening the room reads the checkpoint before accepting edits. Live updates go to peers immediately. Saves coalesce over 1.2 seconds, with priority for deletions and history. Wait for **Synced** before closing every client. A hard stop during **Saving board** can leave a recent change on the originating device. Reopening that device lets it reconcile.
- Live edits broadcast immediately on the same WebSocket instance. Changed records (including erases and undo) share a 60-second checkpoint window from the first unsaved change. To favor cross-instance freshness, set `LESSON_CHECKPOINT_SECONDS` to a whole number from 30 to 60 (default 60; invalid values fall back to 60). Health checks, empty rooms, duplicate records, cursors and read-only sessions do not create snapshots. When the last socket closes, unsaved edits flush early; repeated short editing sessions can therefore write more often. Storage failures retry with exponential backoff from 5 seconds to 15 minutes.
- A WebSocket acknowledgement is not a durable write. A sudden server stop before a checkpoint can leave the cloud copy behind; keep browser-local data for reconnect/reconciliation, or export a backup. Clients on *different* server instances receive each other’s changes through checkpoints plus the next 15-second refresh (roughly 75 seconds worst case with healthy storage). No changes to the existing snapshot format, path, or billing tier.
- Conditional writes protect against stale snapshots. Active instances refresh every 15 seconds. Cursors and live previews are still local to each server instance. Shared state is limited to 20,000 records including deletions and 32 MiB before compression. Keep an editable backup of important lessons.
- IndexedDB stores changed records individually and retains compatibility with v25 data. Imports add a copy with new IDs and preserve position, relative order, groups and locks. Duplicating an object still offsets the new copy.
- For local restart testing, set LESSON_STATE_FILE to a writable path outside the site directory before running npm start. Without it the development server uses memory. Run npm test for regression checks.

### Code map

The app starts in realm.js. It initializes input and style modules, then loads appearance.js, connection-ui.js, board.js and pen-controls.js. Board interactions live in board.js, viewport math in scene.js, and pointer handling in touch-controls.js. Local recovery and imports live in local-store.js and backup.js. WebSocket transport is in sync.js, server messages in api/ws.js and shared storage in shared-store.js.

## v33 · Multiple boards and traffic budget

Open My boards from the header (or phone menu). Create, share, rename, duplicate the current board, archive, restore or delete a board. The original classroom at the root URL and its existing Blob and IndexedDB keys are unchanged. New board links use a separate `?board=UUID` parameter. Each has independent WebSocket participants, object versions, local recovery and lesson history. Anyone holding a link can edit. Only the browser holding the randomly generated owner key can manage its boards; clearing site data loses that key. Archive hides a board from the main list without revoking its link. Delete revokes the link and replaces saved data with a small tombstone to prevent stale writes. Existing local recovery copies may remain.

The directory uses conditional writes so concurrent creation cannot exceed the allocation. New rooms are limited to 10 per browser owner, 100 non-deleted across the deployment, 20 creations per rolling 24 hours, 1,000 lifetime allocations (including retired IDs), 8 MiB of serialized records per board and 20,000 records. The original room retains its 32 MiB limit. These are application guardrails, not a guarantee of the account's monthly spend. Billing allowances are shared with other Vercel usage. Guests do not need accounts. Preview uses separate Blob paths. No new paid service or Vercel store is required.

Traffic behavior:
- Rooms open on demand and are unloaded after one idle minute once all writes are finished. Read-only/empty rooms do not create snapshots. The server limits loaded rooms to 12 and each new room to 24 simultaneous sockets, with 100 sockets total per instance.
- Live same-instance drawing is still immediate. Checkpoints coalesce over 60 seconds, with early flush on last disconnect. Active rooms conditionally refresh every 15 seconds; after 30 seconds without changes they use a 60-second interval. Idle rooms without sockets do not poll. Manual Sync can refresh after 15 seconds. Cross-instance changes still depend on checkpoints and refresh, potentially around 120 seconds in quiet rooms; true cross-instance live delivery needs a shared realtime relay.
- Room-aware clients skip server-bound cursor and preview motion when no remote peers are connected. Presence goes out every five seconds and ping every 10 seconds with peers or 20 seconds alone. Reconnect continues after Vercel closes a function connection. Hidden tabs disconnect after one minute without pending changes and reconnect on visibility. Storage failures back off for two to five minutes on the client; the directory also backs off failed reads.
- For at least 100 cached versions, reconnect first sends a SHA-256 digest. An exact match skips the version list and matching ACKs; otherwise request the usual delta manifest. Full records still travel when required. New room checkpoints pack repeated large data-URL media once, restore exact original records, and stay in a single Blob object.
- The 100 × 8 MiB worst-case raw allocation is 800 MiB, plus the legacy room and metadata, before gzip; actual monthly transfer and read/write quotas depend on use. A 60-second checkpoint can still consume 60 writes per busy hour. Avoid many concurrent long sessions on a small quota.

Run `npm test` for room isolation, ownership, persistence, digest matches and fallback, deletion, traffic estimates, and the existing editing tests. The included traffic test compares compressed synthetic payloads and schedules; it is not a production bill measurement.
