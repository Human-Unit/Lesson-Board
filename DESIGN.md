# Lesson Board design guide

Keep the infinite canvas open and legible. Controls should be easy to find while teaching, then recede while someone writes. The visual language uses lightly frosted toolbars, compact controls, and solid surfaces for settings and object properties.

## Visual tokens

Use the shared CSS variables in [precision.css](precision.css) and the appearance preferences in [design-model.js](design-model.js).

| Token | Light | Dark |
| --- | --- | --- |
| Surface | `#FFFFFF` | `#252930` |
| Primary text | `#25282E` | `#F0F1F3` |
| Secondary text | `#5B626C` | `#B8BEC8` |
| Border | `#D9DCE1` | `#484E58` |

- Use system UI or Segoe UI. Use 12 px for supporting text, 13–14 px for controls, and 16 px for panel headings.
- Use the 4, 8, 12, 16, and 24 px spacing scale. Use radii of 6 px for small controls, 8 px for buttons, 12 px for floating panels, and 16 px for dialogs.
- Default glass opacity is 84% with a 9 px blur. Use a restrained shadow. The phone layout uses near-opaque surfaces with blur disabled.
- The default accent is `#47596E`. Custom accents can mark selection, and primary and secondary text use contrast-aware tokens.
- Use the purple parabola for the app icon. Keep the icon consistent across the desktop header, browser tab, and home-screen installation.
- Use short transitions for interface feedback and respect reduced-motion preferences. Keep direct canvas input responsive while panels animate.

## Desktop and phone layouts

- **Desktop.** The left tool rail groups tools by task. The main button reopens the last tool in its category. The adjacent control opens the flyout. Right-click or long-press a tool to open its group. Global search supports names, aliases, and keyboard navigation. Show the search field in groups with seven or more entries. Keep the active tool purple and distinguish an open category with a subtle outline.
- **Pinned tools.** Pin actions from the flyout. Keep pin controls visible on touchscreens and reveal them on hover or keyboard focus with a mouse. Reorder pinned tools by dragging or using Alt with arrow keys. Preserve saved favorites between sessions.
- **Tablet.** Offer a collapse button on the vertical rail up to 1100px wide. Keep the horizontal phone dock scrollable.
- **Phone.** The whole bottom tool dock scrolls horizontally. Keep key drawing tools easy to reach and apply safe-area padding. Give the keyboard room when opening an editor. Keep dock scrolling separate from canvas gestures.
- **Canvas input.** One finger draws and two fingers pan or zoom. On desktop, a right-click opens the canvas or object menu. Right- and middle-button dragging pan according to user preferences. Preserve keyboard shortcuts such as P for Pen, Q for Select, and V for Drag.
- **Context controls.** Show only settings relevant to the active tool. For example, Pen shows ink and width, and the stroke eraser shows width. Keep properties and quick actions easy to dismiss.

## Editing and collaboration

- Keep text, formula, and diagram editing in the nonmodal composer. Commit on an explicit action. Escape dismisses the editor and preserves draft behavior where supported. Surface loading and invalid formula states next to the input.
- Select and edit individual shapes, including overlapping ones. Offer the next object through the context menu. On phones, expose object actions through the quick bar and properties through an explicit control.
- Keep fraction parts equal in horizontal, vertical, square, and circular layouts. While an angle is dragged, update its readout and commit the edit when the gesture ends.
- Lesson pages are navigable frames. Organizing or deleting a frame leaves its contents on the canvas. Render thumbnails for visible pages and refresh the ones affected by edits.
- Follow and show-page actions should give recipients a clear way back to their previous view. Keep guest editing and connection status clear. Label WebSocket round-trip time accurately when showing it.
- Keep settings grouped into Appearance, Controls, Collaboration, and Advanced. Use a sidebar on desktop and a bottom sheet on phones. Keep category navigation accessible during scrolling. Confirm destructive board-wide actions.
- Give icon buttons accessible names, preserve visible keyboard focus, and keep text and cursors legible in both themes. Adapt dark ink for a dark canvas through display colors while preserving the underlying shared ink value.

See [PRODUCT.md](PRODUCT.md) for user goals and [AGENTS.md](AGENTS.md) for verification guidance.
