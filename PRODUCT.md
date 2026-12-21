# Lesson Board product guide

Lesson Board is a lightweight, real-time whiteboard for teaching mathematics during a video call. A tutor can open the board, share its link, and work through an exercise with a student in the browser. Both can start drawing as guests.

## Who it serves

- Tutors who explain a calculation, demonstrate a construction, or prepare a sequence of exercises.
- Students who solve problems on the same board and need to see the tutor’s cursor, marks, and diagrams as they appear.
- People using mice, touchpads, touchscreens, or styluses on desktop and mobile browsers.

## Core workflows

1. **Join and write.** Open the shared board, draw with the pen, switch to the eraser or a geometry tool, then undo or redo a change.
2. **Explain an exercise.** Paste a textbook image, search for a GIF on the board or insert a formula, and use geometry, fractions, graphs, or virtual instruments.
3. **Work through a lesson.** Organize examples and practice areas into lesson pages. Follow a participant or bring collaborators to an area if they allow it. Return to your own view afterward.
4. **Keep a copy.** Save local lesson snapshots, export an editable backup, or export a PNG of the current view. Editable backups preserve GIF animation.

## Scope and data

- The original public classroom is preserved. Users can create separate link-shared boards and manage up to ten from the browser that creates them. Anyone with the link can edit. Object locks help prevent accidental edits. Authenticated ownership and role-based permissions are potential future work.
- Shared board records sync over WebSockets and persist through the configured server storage. Browser-local copies help recover work. Personal preferences and local lesson snapshots stay on the device.
- GIF files can be up to 3 MB and 2048 pixels per side. The board keeps the original animation. GIF search uses Wikimedia Commons and includes source credits when adding a result. PNG exports are still images.
- The first formula render loads MathJax on demand and requires connectivity if the library is unavailable locally.

## What success looks like

- A student reaches the pen and starts writing immediately after opening the link.
- Drawing, erasing, and moving objects feel responsive while collaborators are active.
- A tutor can show an example, switch to a practice area, and recover the previous view without losing work.
- A phone user can reach tools, page navigation, and object actions without giving up most of the canvas.
- Reconnecting restores shared work and handles conflicts predictably. Connection indicators reflect the actual connection state.

See [DESIGN.md](DESIGN.md) for interface decisions, [AGENTS.md](AGENTS.md) for contributor guidance, and [ROADMAP.md](ROADMAP.md) for proposed work.
