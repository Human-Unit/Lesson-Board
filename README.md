# Lesson Board

A realtime collaborative mathematics whiteboard for online teaching.

**Live site:** https://lesson-board-diamond-dogs2.vercel.app

## Features

- One shared borderless SVG canvas; guest access.
- WebSocket collaboration and live participant cursors.
- Freehand smoothing, geometry, LaTeX, image paste, undo/redo.
- Glass panels, configurable accent and background grid.
- Contextual toolbar with active tool, ink palette, live stroke preview, thickness slider, and presets.

## Source status

This repository currently contains the v12 UI enhancement files and a manifest of the exact Vercel source-file references. The older application modules have not yet been imported in full. Do not treat this checkout as a standalone build until the source recovery is complete.

The production deployment includes those existing modules unchanged. The application uses browser-local persistence; the WebSocket server keeps temporary state. Anyone with the public board link can edit. Do not place private student information on the board.

## v13 keyboard fix

Canvas shortcuts are layout-independent. Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y redoes. Native undo remains available in text editors. Test with `node --experimental-default-type=module tests/keyboard.test.mjs`.

## v14 settings and personal controls

Open Settings → Controls to choose middle/right/both mouse-button dragging, wheel pan or zoom, scroll sensitivity, or reverse direction. Preferences are local to each browser. Settings now have Appearance, Controls, Board, and Collaboration tabs. Run `node --experimental-default-type=module tests/controls.test.mjs`.

## v15 interaction optimization

Camera updates are coalesced per animation frame. Settings observe only direct structural changes; connection text is updated only when visible and changed. Test with `node --experimental-default-type=module tests/camera-batch.test.mjs`.

## v16 dedicated settings

The gear opens a separate modal with Appearance, Controls, Collaboration, and Advanced sections. Keyboard shortcuts are collapsed initially. Existing mouse preferences, viewport updates, and WebSocket synchronization are retained. Native modal focus and Escape dismissal isolate settings from canvas shortcuts. Run `node --experimental-default-type=module tests/settings-structure.test.mjs` for logic and structural checks; browser testing is still required.

## v17 Precision Glass

See [PRODUCT.md](PRODUCT.md) and [DESIGN.md](DESIGN.md). The interface uses neutral tokens, restrained glass, flat settings, and tool-specific controls. Existing local preferences and collaboration are retained. Run `node --experimental-default-type=module tests/design-model.test.mjs`. The older deployment-only source modules remain referenced by the manifest; this checkout is not yet a full standalone build.
