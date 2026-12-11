# Precision Glass — Lesson Board

## Direction
A mathematical instrument, not a decorative dashboard. Borrow the familiarity of professional whiteboards and the lightness of frosted desktop chrome. Keep the infinite canvas unframed.

Reference framework: [Impeccable](https://github.com/pbakaus/impeccable), Operate mode. These are project-specific rules, not a claim that its CLI audit has run.

## Tokens
- Light: canvas neutral, surface #FFFFFF, text #25282E, secondary #5B626C, border #D9DCE1.
- Dark: surface #252930, text #F0F1F3, secondary #B8BEC8, border #484E58.
- Default accent #47596E; user accents are allowed. Never use arbitrary accent colors for small text contrast.
- Typeface: system UI / Segoe UI. 12px supporting text, 13–14px controls, 16px panel headings, 20px dialog titles.
- Spacing: 4, 8, 12, 16, 24px. Radii: 6px small, 8px controls, 12px floating panels, 16px dialogs.
- One restrained elevation; 9px chrome blur. Default glass opacity 84%; existing personal opacity settings are respected.
- Solid settings and object-property surfaces. No nested blur or colored shadows.
- Motion 140ms, reduce motion when requested.

## Interaction rules
- Tool palette remains visible; show active state using neutral fill plus an accent marker.
- Context toolbar: pen/line/arrow/shapes show ink and width; eraser shows width only; text/math/sticky show ink only, font size lives in their editor. Hide it for pan/select/image. Geometry fill and other object properties remain in the existing selection panel.
- Keep undo, redo, participants, share, gear, zoom on the main board.
- Settings have Appearance, Controls, Collaboration, Advanced. One section at a time; shortcuts collapsed. Use flat preference rows, native controls, and clear danger styling for destructive actions.
- Canvas tint is personal and optional. Existing preferences are preserved; fresh browsers use a quiet light theme with 6% tint.
- Keep real connection text and avoid invented metrics or status.
- Visible focus, accessible names, reduced-motion support, responsive layout and keyboard shortcuts. Do not claim accessibility compliance without browser testing.

## Anti-patterns
No default purple glow, ornamental gradients, rainbow UI buttons, card-on-card layouts, decorative badges, inconsistent radii, unnecessary tool properties, or duplicated settings. Functional gradients such as the adjustable canvas tint and slider progress are allowed.

## Regression gate
Check both themes, custom accent/opacity, mobile sizing, all tools, keyboard shortcuts, middle/right drag, settings open/close and each section, selection properties, image/LaTeX entry, and live collaboration. Browser and performance checks must be reported separately from pure logic tests.

## v19 teaching flow
Use one nonmodal composer for content: create near click, edit in a docked inspector. No blocking content dialogs or browser naming prompts. Drafts commit only on explicit Apply/Insert; Escape cancels. Keep one primary action, remember typography, preview math immediately, offer advanced settings progressively. Default geometry and instruments insert directly. Group/search math tools; selection UI shows only applicable actions. Follow status has an explicit stop action. Local history is visibly local and restore adds copies. Settings remains a dedicated modal; destructive board-wide actions retain confirmation.

## v20 grouped tool rail
Nine categories and global tool search on the left. Main category button activates last-used tool (or opens category until selected); chevron opens flyout. Right click also opens category. Ctrl/Cmd+K searches all tools, arrows and Enter navigate results, Escape closes. Search matches names, categories, aliases and shortcuts. One flyout, no permanent math library on right. Keep existing bottom contextual ink controls and right object inspector. Original engine tool buttons are hidden compatibility targets for shortcuts.

## v21 geometry
Choose horizontal, vertical, square or circle fraction diagrams with equal-area subdivisions. Angles: drag from vertex, Shift snaps to 15°, click uses previous degree, select to drag ray or edit degrees with live preview. Edits commit once per gesture. Frames behind content, border/title selection, dedicated name and fit controls; deleting a frame leaves contents untouched.

## v22 phone layout
Keep the left tool rail; on narrow touch viewports each category is a full tap target, opening its tool list without automatically raising the keyboard. Draw with one finger; two fingers pan and pinch in one gesture without committing the pending stroke. After pinching, require all fingers lifted before new drawing. Touch object eraser stages changes until release. Selected objects expose an explicit Properties button on mobile instead of automatically obscuring the canvas. Use safe-area padding, visual viewport sizing for the keyboard, larger geometry handles, and compact nonmodal editors. Desktop mouse and keyboard remain independent.
