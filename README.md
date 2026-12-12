# Lesson Board

Real-time mathematical whiteboard. [Live application](https://lesson-board-diamond-dogs2.vercel.app).

## Local development

```sh
npm install
npm start
```

Open http://localhost:3000. Run `npm test` for existing logic tests. Frontend source was recovered from the v17 production deployment. The WebSocket server is a reconstructed compatible implementation based on earlier source; v23 includes local two-session and WebSocket regression checks. The public board has temporary server memory and browser-local storage. MathJax requires connectivity. Icons are bundled locally. See PRODUCT.md and DESIGN.md.

## v18 teaching toolkit

Open Math & teaching (⋯) for laser pointer, highlighter, object eraser, line/circle recognition, function plots, measured triangles, fraction diagrams, number lines, percentage bars, virtual ruler/protractor/compass/set square, exercise timer, reveal cards, frames, local lesson history and minimap. Shift-click selects multiple objects; Ctrl/Cmd+A, D, G and Shift+G select all, duplicate, group and ungroup. Copy/cut/paste, locking and layer ordering are in Object actions. Follow participants in their panel. Object locks and hidden answers are UI conveniences, not access control. Local history uses IndexedDB; shared state remains temporary. PWA caches local app assets, not external assets. Browser testing remains required.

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
