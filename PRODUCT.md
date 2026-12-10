# Lesson Board — product context

## Purpose
A lightweight real-time whiteboard for mathematics lessons and remote teaching. A teacher and student need to draw, explain equations, paste textbook exercises, manipulate geometry, and move through one shared canvas without registration.

## Users and environment
Teachers and students using laptops, mice, touchpads and ordinary browsers during a video call. Low latency and usable screen space matter more than decorative features.

## Primary tasks
- Draw or erase without interruption; switch tools with shortcuts.
- Paste exercise images, insert LaTeX and construct geometric figures.
- See collaborators and their cursors; bring participants to a relevant area.
- Navigate, zoom, undo and redo reliably.
- Customize personal controls and appearance without affecting other participants.

## Product constraints
One borderless board, no compulsory account, existing WebSocket transport, local preferences and browser-local board persistence. Shared server memory is temporary. The public URL permits guest editing; never promise private or durable cloud storage.

## Design mode
Operate. The drawing surface is the work; the interface should recede. Precision, predictability, readable contrast, input feedback and keyboard access take priority over decoration.

## Success criteria
A student can join and draw immediately; a teacher can explain an exercise without hunting through settings. No redundant panels, obstructive decorations, or false connection indicators. Design changes must preserve synchronization, keyboard behavior, drawing geometry and existing settings.
