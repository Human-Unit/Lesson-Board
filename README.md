# Lesson Board

Lesson Board is a real-time math whiteboard for tutors and students. It runs as native browser modules and a Node.js WebSocket server.

## Start locally

Use Node.js 24 and run `npm ci`. Choose the server for the lesson you want to test.

| Command | Address | Behavior |
| --- | --- | --- |
| `npm start` | http://localhost:3000 | Public guest board. Server state is in memory unless you set `LESSON_STATE_FILE`. |
| `npm run classroom` | http://localhost:3100 | Teacher sign-in, invitation links, persistent files and rotating backups. |

Use a private window for the student. [Classroom setup](docs/CLASSROOM.md) covers the teacher password, Railway configuration and recovery. MathJax loads from the network when you use formulas.

## Development

| Command | Purpose |
| --- | --- |
| `npm test` | Run tests grouped under `tests/`. |
| `npm run lint` | Check JavaScript with ESLint. |
| `npm run format` | Apply Prettier to source, configuration and tests. |
| `npm run build` | Copy browser assets to `dist/` for static hosting. The WebSocket and GIF endpoints still require a server. |
| `npm run check` | Run lint, formatting checks, tests and the build in the same order as GitHub Actions. |

## Code map

| Location | Responsibility |
| --- | --- |
| `client/core/` | Startup, board interaction, editing operations, undo, selection and viewport math |
| `client/rendering/` | SVG shapes, ink, formulas and participant cursors |
| `client/tools/` | Math and geometry tools, palette, preferences, sticky notes and GIFs |
| `client/ui/`, `client/styles/` | Controls, settings, touch and keyboard input, minimap, responsive styles |
| `client/classroom/` | Student dashboard, lesson modes, participants, board library and lesson pages |
| `client/collaboration/` | Socket transport, pending edits, snapshots and status labels |
| `client/storage/` | Browser storage, editable backups, image decoding and downloads |
| `shared/` | Permission rules, supported shapes and record version ordering |
| `server/`, `server/storage/` | HTTP routing, sign-in, WebSocket rooms, protocol validation and persistence |
| `public/icons/` | App and installation icons |
| `tests/` | Classroom, drawing, server and interface regression tests |

The board starts at `index.html` and `client/core/realm.js`. Stylesheets are listed in cascade order in the HTML. Keep `sw.js` at the root for site-wide scope. When changing offline assets, update the asset list and cache version together.

Railway starts `railway.mjs` and serves the app directly. Vercel uses the static build and the handlers in `api/`. The public and teacher modes have separate storage. A URL containing `?board=` opens an individual board.

Read the [product guide](PRODUCT.md), [design guide](DESIGN.md), [contributor guide](AGENTS.md) and [release history](docs/RELEASES.md). The original frontend was recovered from the v17 deployment. The WebSocket server was reconstructed from earlier source. The [source manifest](deployment-source-manifest.json) records historical filenames.
