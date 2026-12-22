# One-to-one classroom

## Local setup

From the repository run `npm ci` followed by `npm run classroom`. Go to http://localhost:3100 and enter the generated teacher password. In PowerShell you can copy it privately with

```powershell
Get-Content "$env:LOCALAPPDATA\LessonBoard\Classroom\teacher.key" | Set-Clipboard
```

Clear the clipboard after sign-in. Treat this file as a password. A configured `TEACHER_PASSWORD` overrides it. To reset a local password, stop the service, securely move teacher.key outside the data folder, then restart. Preserve owner.key. It identifies the teacher's board collection. Sign in again after a restart or after 12 hours.

On Windows the default classroom folder is under LOCALAPPDATA. On other systems it is under the home directory. Set LESSON_DATA to an absolute path outside the repository to override it. The original development app is still available through npm start and uses a separate data store.

## Lessons

1. Add a nickname and optional subject. Use Copy invite and send it privately. Local links work only on this computer. For a local rehearsal, paste into a private browser window.
2. Choose Continue. Explain starts following the teacher and prevents student edits. Students can pan away. Review is view-only with independent navigation.
3. Together, Practice and Homework allow student work while protecting teacher objects. Practice stops automatic follow. Homework keeps the same room available after the teacher leaves. These three modes share edit permissions. Teacher edits to a student object make it teacher-controlled.
4. Wait for Synced before closing. Ended disconnects guests. Reopen lesson restores Together. A disconnected student can refresh the same link. Deleting a board retires the link permanently.

Use one board per student. Anyone holding its link shares the student role, including access to previous student work. Guests have no separate identity. Ending a lesson cannot retract downloaded content or local browser data. Avoid sensitive material. Up to 10 boards, each with an 8 MiB serialized record limit. Export editable backups before deleting work.

## Railway

Use the revised source with railway.json on a single Node service. Keep one replica and one persistent volume, for example mounted at /data. Provide a Railway public domain, or set LESSON_DOMAIN to the exact custom hostname without the scheme. Set TEACHER_PASSWORD as a private variable with a unique random value of at least 16 characters. Keep credentials out of source control. The process reads PORT, RAILWAY_VOLUME_MOUNT_PATH and RAILWAY_PUBLIC_DOMAIN. The readiness endpoint is /ready. Both the WebSocket and the dashboard must use the configured domain.

Railway launches railway.mjs. Until the domain, password and volume are configured, /ready reports public-board-only and the original guest board runs in memory. This public mode never uses the teacher volume. Export any work before switching. After configuration /ready reports ready and the homepage shows Teacher sign in. A storage failure in configured classroom mode stops startup.

The new classroom starts empty. Existing Vercel Blob and local development boards are separate. To transfer a lesson, export its editable backup, open a fresh student board as the teacher, import the backup and confirm the result in another browser. Check both directions of live drawing over different networks, end and reopen a session, then verify a saved drawing after a redeployment before relying on this for lessons.

## Recovery

Shared edits are scheduled for disk every five seconds during activity, on last disconnect and on graceful shutdown. An abrupt stop can leave the latest changes only in browser storage. The server saves the prior compressed version on the first overwrite of a file each UTC day in three rotating slots. These copies are on the same volume. They can include deleted material and do not protect against volume loss. Keep regular separate volume backups and editable exports.

For a single board restore, stop the service and preserve a copy of the full directory first. Identify state.gz.BOARD_ID from the board URL. Inspect modification times of its .backup-0 through .backup-2 siblings. Check that the chosen gzip file decompresses to valid JSON with a records array. Copy it over the corresponding state file and restart. Verify from a clean profile before reconnecting existing browsers, which may replay newer local records. Directory recovery requires matching owner.key and state.gz.directory-v1. Never serve the volume as public assets.
