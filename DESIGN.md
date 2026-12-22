# Lesson Board design guide

Keep the infinite canvas open and legible. Controls should be easy to find while teaching, then recede while someone writes. The high-contrast tool dock anchors the edge of the page. The header, zoom controls, pen controls and quick actions share its near-black surface, white icons and rounded ends. Settings and object properties use solid surfaces.

## Visual tokens

Use the shared CSS variables in [precision.css](client/styles/precision.css) and the appearance preferences in [design-model.js](client/ui/design-model.js).

| Token | Light | Dark |
| --- | --- | --- |
| Surface | `#FFFFFF` | `#19191F` |
| Primary text | `#15151F` | `#FAFAFF` |
| Secondary text | `#495061` | `#C5C7D4` |
| Border | `#C6CAD5` | `#484955` |

- Use system UI or Segoe UI. Use 12 px for supporting text, 13–14 px for controls, and 16 px for panel headings.
- Use the 4, 8, 12, 16, and 24 px spacing scale. Use radii of 6 px for small controls, 8 px for buttons, 12 px for floating panels, and 16 px for dialogs.
- Default glass opacity is 84% with a 9 px blur. Use a restrained shadow. The phone layout uses near-opaque surfaces with blur disabled.
- The default accent is `#47596E`. Custom accents can mark selection, and primary and secondary text use contrast-aware tokens.
- Use the purple parabola for the app icon. Keep the icon consistent across the desktop header, browser tab, and home-screen installation.
- Use short transitions for interface feedback and respect reduced-motion preferences. Keep direct canvas input responsive while panels animate.

## Edge dock and motion

- Attach the desktop rail to the left edge. Pair rounded outer corners with inward curves where the rail meets the paper. Keep the settings button in its own circle below the scrolling tools. On phones, use the same dark surface in the bottom dock and keep settings in the phone menu.
- Use near-black `#0B0B10` behind white symbols in both themes. Drawing and erasing use orange `#FF7443`, geometry and mathematics use mint `#28E5AE`, content and lesson tools use yellow `#F6E74D`, and navigation uses lavender `#BBABFF`. Use a complete ring for selection. Reserve partial arcs for measured values, such as stroke width divided by the maximum width. Keep the exact pixel value alongside the slider.
- Keep color washes behind the grid and away from the main writing area. Tie intensity to the background tint control. Avoid animated textures or continuous movement behind handwriting.
- Slide the dock in over 260 ms and reveal the gear 85 ms later. Let a selection ring expand and settle in 190 ms. Rotate the gear 35 degrees on hover or keyboard focus. Ease the thickness indicator over 145 ms while applying actual ink changes immediately.
- Animate on state changes only. Do not replay the entrance on every tool change. Respect reduced motion and performance mode. Keep menu hit areas, ink input, and camera coordinates independent of visual motion.

## Visibility and contrast

- Keep a curved handle outside the scroll area. Click it or swipe toward the screen edge to tuck the dock away. Reverse the gesture to reveal it. Remember the dock state locally. The transition lasts 220 ms unless motion is reduced.
- Allow automatic hiding at the start of a drawing or erasing action through Settings → Appearance. Leave this option off by default. Keep navigation and selection available without triggering it.
- Hide inactive floating controls after five seconds by default. Settings → Appearance → Hide idle controls offers three, five or ten seconds and Never. Keep the handle, open panels and object actions available. Restore controls on mouse movement, keyboard use or a handle tap. Keep this temporary state separate from the saved dock preference.
- Tab on the canvas toggles temporary focus mode. Escape restores the prior layout. Preserve normal Tab navigation within controls, editing surfaces, dialogs and tool search.
- Use dark floating controls on either paper theme. Adapt the larger reading surfaces to the selected glass theme. Keep selection outlines, visible focus, and text labels alongside colored indicators. Show the actual stroke color on a black or white sample background selected by relative luminance.

## Desktop and phone layouts

- **Desktop.** The left tool rail groups tools by task. The main button reopens the last tool in its category. The adjacent control opens the flyout. Right-click or long-press a tool to open its group. Global search supports names, aliases, and keyboard navigation. Show the search field in groups with seven or more entries. Use a colored ring for the active tool and a neutral outline for an open group.
- **Pinned tools.** Pin actions from the flyout. Keep pin controls visible on touchscreens and reveal them on hover or keyboard focus with a mouse. Reorder pinned tools by dragging or using Alt with arrow keys. Preserve saved favorites between sessions.
- **Tablet.** Use the same curved handle as the desktop rail. Keep the horizontal phone dock scrollable.
- **Phone.** The whole bottom tool dock scrolls horizontally. Keep key drawing tools easy to reach and apply safe-area padding. Give the keyboard room when opening an editor. Keep dock scrolling separate from canvas gestures.
- **Canvas input.** One finger draws and two fingers pan or zoom. On desktop, a right-click opens the canvas or object menu. Right- and middle-button dragging pan according to user preferences. Preserve keyboard shortcuts such as P for Pen, Q for Select, and V for Drag.
- **Context controls.** Show only settings relevant to the active tool. For example, Pen shows ink and width, and the stroke eraser shows width. Keep properties and quick actions easy to dismiss.

## Editing and collaboration

- My boards opens from the desktop brand or phone menu. Keep board creation in one row, show the current board, and place secondary rename, archive and deletion actions beside each owned board. Keep the original classroom reachable, use clear share permissions, and confirm deletion before removing shared storage.

- In Participants, edit your name in place and preserve drafts when guests join or leave. Prioritize copying the link when alone and bringing everyone together when guests are present. Keep individual actions beside each guest and put connection maintenance under the live status.
- Place a sticky note directly at the chosen board point with N or the canvas menu. Focus the note immediately. Enter or clicking away keeps even an empty note. Shift+Enter adds a line. Escape cancels. Double-click or use Edit to change the text. Keep paper color, text color and font size in object properties. Save once per completed edit and preserve a concurrent edit as a separate note.

- Keep text, formula, and diagram editing in the nonmodal composer. Commit on an explicit action. Escape dismisses the editor and preserves draft behavior where supported. Surface loading and invalid formula states next to the input.
- Select and edit individual shapes, including overlapping ones. Offer the next object through the context menu. On phones, expose object actions through the quick bar and properties through an explicit control.
- Keep fraction parts equal in horizontal, vertical, square, and circular layouts. While an angle is dragged, update its readout and commit the edit when the gesture ends.
- Lesson pages are navigable frames. Organizing or deleting a frame leaves its contents on the canvas. Render thumbnails for visible pages and refresh the ones affected by edits.
- Follow and show-page actions should give recipients a clear way back to their previous view. Keep guest editing and connection status clear. Label WebSocket round-trip time accurately when showing it.
- Keep settings grouped into Appearance, Controls, Collaboration, and Advanced. Use a sidebar on desktop and a bottom sheet on phones. Keep category navigation accessible during scrolling. Confirm destructive board-wide actions.
- Collaboration shows live sync state, participant count, round-trip latency, and server region. Keep name editing and permission to move the viewport inline. Use Participants to choose a person to follow. Keep the edit permission visible beside link sharing.
- Give icon buttons accessible names, preserve visible keyboard focus, and keep text and cursors legible in both themes. Adapt dark ink for a dark canvas through display colors while preserving the underlying shared ink value.

See [PRODUCT.md](PRODUCT.md) for user goals and [AGENTS.md](AGENTS.md) for verification guidance.
