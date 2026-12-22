import { readFile, writeFile, rename, stat } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';

export async function secret(path) {
  try {
    await writeFile(path, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
  const value = (await readFile(path, 'utf8')).trim();
  if (!/^[a-f0-9]{64}$/.test(value)) throw Error('Invalid saved owner key');
  return value;
}

// Keep the last good state before the first write of each UTC day.
export async function backup(file, bytes) {
  const day = Math.floor(Date.now() / 86400000),
    dest = file + '.backup-' + (day % 3);
  const prior = await stat(dest).catch((e) => {
    if (e.code !== 'ENOENT') throw e;
  });
  if (prior && Math.floor(prior.mtimeMs / 86400000) === day) return;
  await writeFile(dest + '.tmp', bytes);
  await rename(dest + '.tmp', dest);
}
