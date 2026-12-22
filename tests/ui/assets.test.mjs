import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const root = new URL('../../', import.meta.url);
const read = (url) => readFileSync(url, 'utf8');
test('every offline asset exists and covers the public board module graph', () => {
  let assets;
  const callbacks = {};
  runInNewContext(read(new URL('sw.js', root)), {
    self: {
      addEventListener(type, cb) {
        callbacks[type] = cb;
      }
    },
    caches: {
      open: async () => ({
        addAll(items) {
          assets = items;
        }
      })
    }
  });
  return callbacks.install({
    waitUntil: async (promise) => {
      await promise;
      assert.equal(assets.length, new Set(assets).size);
      for (const path of assets) assert.ok(existsSync(new URL('.' + path, root)), path);
      const publicPage = read(new URL('index.html', root));
      for (const [, path] of publicPage.matchAll(/(?:href|src)="(\/[^"?]+)/g))
        assert.ok(assets.includes(path), path);
      for (const path of assets.filter((path) => path.endsWith('.js'))) {
        const file = read(new URL('.' + path, root));
        for (const [, ref] of file.matchAll(/from\s+['"](\.[^'"]+\.js)['"]/g)) {
          const imported = new URL(ref, 'https://board.example' + path).pathname;
          assert.ok(assets.includes(imported), path + ' depends on ' + imported);
        }
      }
    }
  });
});
