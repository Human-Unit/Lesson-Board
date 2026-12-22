const commonsApi = 'https://commons.wikimedia.org/w/api.php';
const mediaHost = 'upload.wikimedia.org';
const maxGifBytes = 3_000_000;
const clientName = 'LessonBoard/1.0 (https://github.com/Human-Unit/Lesson-Board)';

function wikimediaUrl(value, host, prefix) {
  try {
    const url = new URL(value);
    if (url.origin === 'https://' + host && !url.username && !url.password && url.pathname.startsWith(prefix))
      return url;
  } catch {}
  return null;
}

function respond(res, code, body, cache = 'no-store') {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': cache
  });
  res.end(JSON.stringify(body));
}

function normalizeResult(page) {
  const media = page.imageinfo?.[0];
  if (
    !media ||
    media.mime !== 'image/gif' ||
    !Number.isFinite(media.size) ||
    media.size > maxGifBytes ||
    !media.width ||
    !media.height ||
    Math.max(media.width, media.height) > 2048
  )
    return null;
  const file = wikimediaUrl(media.url, mediaHost, '/wikipedia/commons/');
  const preview = wikimediaUrl(media.thumburl, mediaHost, '/wikipedia/commons/');
  const source = wikimediaUrl(media.descriptionurl, 'commons.wikimedia.org', '/wiki/File:');
  if (!file || !preview || !source) return null;
  file.search = '';
  file.hash = '';
  preview.search = '';
  preview.hash = '';
  const license = media.extmetadata?.LicenseShortName?.value || '';
  const artist = media.extmetadata?.Artist?.value || '';
  const publicDomain = /^(?:Public domain|CC0)(?:\s|$)/i.test(license);
  if (!publicDomain && (!/^CC BY(?:-SA)?\s[1-4]\.\d$/i.test(license) || !artist.trim())) return null;
  return {
    title: page.title
      .slice(5)
      .replace(/\.gif$/i, '')
      .slice(0, 180),
    file: file.href,
    preview: preview.href,
    source: source.href,
    license: license.slice(0, 80),
    artist: artist.slice(0, 1400)
  };
}

export default async function gifs(req, res, fetcher = fetch) {
  if (req.method !== 'GET') {
    respond(res, 405, { error: 'Use GET for GIF requests' });
    return;
  }

  const params = new URL(req.url, 'http://localhost').searchParams;
  const chosenFile = params.get('file');
  const request = {
    signal: AbortSignal.timeout(9000),
    redirect: 'error',
    headers: { 'User-Agent': clientName }
  };

  try {
    if (chosenFile !== null) {
      const media = wikimediaUrl(chosenFile, mediaHost, '/wikipedia/commons/');
      if (
        !media ||
        media.search ||
        media.hash ||
        !/^\/wikipedia\/commons\/[0-9a-f]\/[0-9a-f]{2}\/[^/]+\.gif$/i.test(media.pathname)
      ) {
        respond(res, 400, { error: 'Invalid GIF source' });
        return;
      }
      const upstream = await fetcher(media, request);
      if (
        !upstream.ok ||
        !upstream.headers.get('Content-Type')?.startsWith('image/gif') ||
        Number(upstream.headers.get('Content-Length')) > maxGifBytes
      ) {
        respond(res, 502, { error: 'This GIF could not be downloaded' });
        return;
      }
      const reader = upstream.body.getReader();
      const chunks = [];
      let length = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        length += value.length;
        if (length > maxGifBytes) {
          await reader.cancel();
          respond(res, 413, { error: 'This GIF exceeds 3 MB' });
          return;
        }
        chunks.push(value);
      }
      res.writeHead(200, { 'Content-Type': 'image/gif', 'Cache-Control': 'public, max-age=3600' });
      res.end(Buffer.concat(chunks, length));
      return;
    }

    const query = (params.get('q') || '').trim().slice(0, 70);
    if (query.length < 2) {
      respond(res, 400, { error: 'Enter at least two characters' });
      return;
    }
    const search = new URL(commonsApi);
    search.search = new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrnamespace: '6',
      gsrlimit: '24',
      gsrsearch: query + ' filemime:image/gif',
      prop: 'imageinfo',
      iiprop: 'url|size|mime|extmetadata',
      iiurlwidth: '240',
      iiextmetadatafilter: 'LicenseShortName|Artist',
      format: 'json',
      formatversion: '2'
    });
    let upstream = await fetcher(search, request);
    if (upstream.status >= 500 && upstream.status < 600) {
      await upstream.body?.cancel();
      await new Promise((resolve) => setTimeout(resolve, 250));
      upstream = await fetcher(search, request);
    }
    if (!upstream.ok) throw Error('Search failed');
    const data = await upstream.json();
    if (data.error) throw Error('Search failed');
    const items = (data.query?.pages || [])
      .sort((a, b) => a.index - b.index)
      .map(normalizeResult)
      .filter(Boolean)
      .slice(0, 16);
    respond(res, 200, { items }, 'public, max-age=120, s-maxage=300');
  } catch {
    respond(res, 502, { error: 'Wikimedia Commons is temporarily unavailable. Try again or upload a GIF.' });
  }
}
