import { readFile } from 'node:fs/promises';
import gifs from '../api/gifs.js';

const root = new URL('../', import.meta.url);
const types = {
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  png: 'image/png',
  webmanifest: 'application/manifest+json'
};

export function appRoutes({ apiRequest, access, manage, config }) {
  const origin = config?.origin || 'http://localhost';
  async function serve(req, res) {
    const url = new URL(req.url, origin);
    const path = url.pathname;
    if (config) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'DENY');
      if (path === '/api/teacher') return access.admin(req, res);
      if (path === '/api/me') {
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ teacher: access.teacher(req) }));
      }
      if (path === '/ready') {
        await manage({ action: 'list', owner: config.owner });
        return res.end('ready');
      }
    } else if (req.url === '/ready' && process.env.LESSON_PUBLIC_FALLBACK === '1') {
      res.setHeader('Cache-Control', 'no-store');
      return res.end('public-board-only');
    }
    if (path === '/api/ws') return apiRequest(req, res);
    if (path === '/api/gifs') return gifs(req, res);
    if (!config) res.setHeader('Cache-Control', 'no-cache');
    if (path === '/' || path === '/index.html') {
      const dashboard = config && !url.searchParams.has('board');
      const html = await readFile(new URL(dashboard ? 'students.html' : 'index.html', root), 'utf8');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.end(config ? html.replace('<html ', '<html data-classroom="true" ') : html);
    }
    // Publish only application assets. Server modules and volume files stay private.
    const ext = path.split('.').pop();
    const mime = !config && ext === 'html' ? 'text/html; charset=utf-8' : types[ext];
    const asset = /^\/(client|shared|public\/icons)\/(?:[\w-]+\/)*[\w-]+\.(js|css|svg|png)$/.test(path);
    const entry =
      path === '/sw.js' || path === '/manifest.webmanifest' || (!config && path === '/students.html');
    if ((!asset && !entry) || typeof mime !== 'string') {
      res.writeHead(404);
      return res.end();
    }
    const file = await readFile(new URL('.' + path, root));
    res.setHeader('Content-Type', mime);
    res.end(file);
  }
  return (req, res) =>
    serve(req, res).catch((e) => {
      if (!res.headersSent) res.writeHead(e.code === 'ENOENT' ? 404 : config ? 503 : 500);
      res.end();
    });
}
