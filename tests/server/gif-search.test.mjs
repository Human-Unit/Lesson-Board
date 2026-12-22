import test from 'node:test';
import assert from 'node:assert/strict';
import gifs from '../../api/gifs.js';

async function request(url, fetcher) {
  const response = {};
  await gifs(
    { url, method: 'GET' },
    {
      writeHead(status, headers) {
        Object.assign(response, { status, headers });
      },
      end(body) {
        response.body = body;
      }
    },
    fetcher
  );
  return response;
}

const original = 'https://upload.wikimedia.org/wikipedia/commons/a/a3/Example.gif';
const image = {
  mime: 'image/gif',
  size: 300,
  width: 120,
  height: 80,
  url: original + '?utm_source=commons.wikimedia.org',
  thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a3/Example.gif/240px-Example.gif',
  descriptionurl: 'https://commons.wikimedia.org/wiki/File:Example.gif',
  extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, Artist: { value: 'Example artist' } }
};

test('GIF search keeps suitable Commons results and strips URL tracking parameters', async () => {
  const response = await request('/api/gifs?q=cat', async (url) => {
    assert.equal(url.hostname, 'commons.wikimedia.org');
    assert.equal(url.searchParams.get('gsrsearch'), 'cat filemime:image/gif');
    return Response.json({
      query: {
        pages: [
          { title: 'File:Example.gif', imageinfo: [image] },
          { title: 'File:Large.gif', imageinfo: [{ ...image, width: 5000 }] },
          { title: 'File:Unlicensed.gif', imageinfo: [{ ...image, extmetadata: {} }] }
        ]
      }
    });
  });
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(response.body).items, [
    {
      title: 'Example',
      file: original,
      preview: image.thumburl,
      source: image.descriptionurl,
      license: 'CC BY-SA 4.0',
      artist: 'Example artist'
    }
  ]);
});

test('GIF download accepts only original Commons GIF URLs', async () => {
  const body = Buffer.from('GIF89a');
  const response = await request('/api/gifs?file=' + encodeURIComponent(original), async (url, options) => {
    assert.equal(url.href, original);
    assert.equal(options.redirect, 'error');
    return new Response(body, { headers: { 'Content-Type': 'image/gif' } });
  });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, body);

  for (const bad of [
    'https://example.com/Example.gif',
    'https://upload.wikimedia.org/wikipedia/commons/Example.png',
    'https://upload.wikimedia.org/wikipedia/commons/a/a3/Example.gif?tracking=1'
  ]) {
    const rejected = await request('/api/gifs?file=' + encodeURIComponent(bad), () => {
      assert.fail('Invalid media URL reached the upstream fetch');
    });
    assert.equal(rejected.status, 400);
  }
});
