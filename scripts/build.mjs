import { cp, mkdir, readdir, copyFile, lstat } from 'node:fs/promises';
import { join } from 'node:path';

// Vercel serves this directory and deploys api/ separately. Railway runs the Node server.
const output = 'dist';
await mkdir(output, { recursive: true });
for (const file of ['index.html', 'manifest.webmanifest', 'sw.js']) {
  await copyFile(file, join(output, file));
}
for (const directory of ['client', 'shared', 'public/icons']) {
  await cp(directory, join(output, directory), {
    recursive: true,
    filter: async (path) => {
      const entry = await lstat(path);
      return entry.isDirectory() || (entry.isFile() && /\.(js|css|svg|png)$/.test(path));
    }
  });
}
console.log('Prepared', (await readdir(output, { recursive: true })).length, 'entries for static hosting.');
