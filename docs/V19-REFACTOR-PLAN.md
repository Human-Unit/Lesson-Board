# v19 — Teaching-flow refactor

## Impeccable shape / critique / distill / harden
References: https://impeccable.style/docs/shape/ ; https://impeccable.style/docs/distill/ ; https://impeccable.style/docs/audit/. Manual source-based pass, not an executed detector. PRODUCT.md and DESIGN.md govern Operate mode. One job: keep teaching and drawing while editing. Do not interrupt the lesson to open configuration windows. One primary action per surface; preserve existing shared records and avoid new network protocols.

## Feature-by-feature sanity gate
| Feature | Sanity check | Plan / acceptance |
|---|---|---|
| Text / LaTeX / sticky | Blocking window interrupts repeated insertion; dark preview has mismatched white surface | Anchor compact composer to click, live preview, remember size, Enter inserts, Shift+Enter newline, Ctrl+Enter repeat, Escape cancels; existing object editing uses inspector; no hidden commits |
| Plot | Defaults useful; raw formulas/ranges need feedback | Nonblocking inspector, instant preview, range disclosure, error before insertion; no eval |
| Triangle | Six normalized coordinates are obscure | Insert default measured triangle immediately, drag vertices; advanced coordinates remain editable |
| Fraction bar | Useful for elementary tutoring | Small numerator/denominator fields, live diagram, bounded valid values |
| Fraction circle | Useful alternate representation | Same fraction form and preview, not a second design system |
| Number line | Useful; range/mark must agree | Compact range inputs, visible marked value |
| Percentage bar | Useful; redundant settings | One percentage control and live preview |
| Ruler | Useful as reference, not calibrated physical scale | Insert default immediately; edit divisions, rotate/resize; clarify units |
| Protractor | Useful as reference | Default insertion, angle editing, clear degree label |
| Compass | Current implementation is a diagram, not a construction tool | Label honestly; default insertion, angle editing; no false claim of geometric construction |
| Set square | No configuration necessary | Insert immediately; move/rotate/resize |
| Laser | Nonpersistent pointer should not look like a pen | Visible active state, use existing temporary shared preview, never history |
| Highlighter | Useful but hidden and opacity fixed | Drawing group, existing ink/width controls; configurable opacity not required for this release |
| Object eraser | Destructive but undoable | Distinct label and cursor; locked objects unaffected; batch one drag as one history operation |
| Multi-select | Shift-click is familiar | Show selection count; no irrelevant single-object fields in multi-select |
| Group/ungroup | Only meaningful with multiple objects or existing group | Conditional actions; one undo batch |
| Lock | Useful, not security | Show obvious unlock action; prevent accidental edits/deletion |
| Layers | Ordering useful, full panel unnecessary | Keep front/back actions under arrange; preserve layer order on duplicate |
| Copy/cut/paste/duplicate | Familiar keyboard actions | Contextual enablement, preserve external text/image paste; no ghost placeholders |
| Shape recognition | Unexpected conversions harm trust | Opt-in, clearly indicate status and supported line/circle scope |
| Stylus | Existing pressure metadata valuable | Preserve pressure strokes; no new control needed |
| Incremental SVG | Useful, regressions possible | Preserve node identity for unchanged records; validate syntax and browser performance separately |
| Minimap | Useful on large boards, distracting on small boards | Optional, labeled, close control; avoid modal/extra permanent chrome |
| Participant following | Useful; must be easy to exit | Explicit stop following status, manual pan cancels; no forced following |
| Lesson frames | Browser prompt interrupts | Inline name editor, direct frame placement, jump list |
| Student area | Spatial guide, not permissions | Name clearly; public board limitations remain |
| Timer | Useful when explicitly started | Minutes/seconds understandable; live preview and restart |
| Reveal card | Useful pedagogically, not secrecy | Inline fields, hide/reveal actions; shared answer remains accessible |
| Local history | Browser prompts and invalid export format | Inline name, compact rows, restore copy, valid versioned export, inline deletion confirmation; local only |
| Snapshot restoration/export | Must not silently overwrite board | New IDs, preserve relative ordering, valid records and timestamps |
| PWA/offline | Must not serve mixed versions | Update cache version and asset list, document external assets limitations |

## Release order
1. Shared nonmodal composer/inspector and focus handling. Keep settings dialog independent; destructive confirmations remain deliberate.
2. Math forms, live preview and instant simple objects. Consolidate tool library into categorized searchable view, selection actions, frame naming and local history.
3. Harden eraser batches, duplication order, follow controls, minimap, export and PWA asset version.
4. Syntax/logic checks, deploy only after checked. Browser two-client smoke test required before claiming end-to-end verification.

## Known constraints
No new cloud store, model, authentication, permissions or paid service. Browser performance and accessibility cannot be certified from source inspection. Native settings dialog and destructive board-clear confirmation are outside the content-editor refactor.
