# Lesson Board

Real-time mathematical whiteboard. [Live application](https://lesson-board-diamond-dogs2.vercel.app).

## Local development

```sh
npm install
npm start
```

Open http://localhost:3000. Run `npm test` for existing logic tests. Frontend source was recovered from the v17 production deployment. The WebSocket server is a reconstructed compatible implementation based on earlier source; local runtime testing remains outstanding. The public board has temporary server memory and browser-local storage. External MathJax and icon assets require connectivity. See PRODUCT.md and DESIGN.md.

## v18 teaching toolkit

Open Math & teaching (⋯) for laser pointer, highlighter, object eraser, line/circle recognition, function plots, measured triangles, fraction diagrams, number lines, percentage bars, virtual ruler/protractor/compass/set square, exercise timer, reveal cards, frames, local lesson history and minimap. Shift-click selects multiple objects; Ctrl/Cmd+A, D, G and Shift+G select all, duplicate, group and ungroup. Copy/cut/paste, locking and layer ordering are in Object actions. Follow participants in their panel. Object locks and hidden answers are UI conveniences, not access control. Local history uses IndexedDB; shared state remains temporary. PWA caches local app assets, not external assets. Browser testing remains required.

## v19 workflow refactor
Text, formulas and sticky notes use an anchored composer and docked inspector. Math tools use the shared nonmodal form with live preview; simple instruments and triangles insert directly. Search tools, batch eraser history, conditional selection actions, follow/minimap exit controls and improved local snapshot import/export. See docs/V19-REFACTOR-PLAN.md. No browser certification yet.

## v20 tool organization
Nine grouped toolbar categories, last-used tool per category, compact flyouts, and search (Ctrl/Cmd+K). Search all tools by name or alias; arrows and Enter select, Escape closes. Existing shortcuts and object inspector remain. No new server protocol.

## v22 mobile
Finger drawing, two-finger pan/pinch, larger touch targets, scrollable left categories, compact mobile editors and manual object properties. Browser and real-device verification remain required.
