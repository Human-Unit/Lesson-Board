import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';

// HTTP sign-in and WebSocket admission share one session store per server.
export function createTeacherAccess({ password, owner, local, originAllowed, manage, onSignOut }) {
  const sessions = new Map();
  function teacherToken(req) {
    const token = req.headers.cookie?.match(/(?:^|; *)lesson_session=([a-f0-9]{64})(?:;|$)/)?.[1];
    return token && sessions.get(token) > Date.now() ? token : null;
  }
  const teacher = (req) => !!teacherToken(req);
  function signOut(req) {
    const token = teacherToken(req);
    if (!token) return;
    sessions.delete(token);
    onSignOut(token);
  }

  const hash = (value) => createHash('sha256').update(value).digest();
  const attempts = new Map();
  async function admin(req, res) {
    function json(status, value) {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(value));
    }
    if (req.method !== 'POST' || !originAllowed(req) || req.headers['content-type'] !== 'application/json')
      return json(403, { error: 'Check the classroom address.' });
    let body = '';
    req.setEncoding('utf8');
    for await (const part of req) {
      body += part;
      if (body.length > 4096) return json(413, { error: 'Too much data' });
    }
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      return json(400, { error: 'Invalid request' });
    }
    if (data?.action === 'login') {
      const ip = req.headers['x-real-ip'] || req.socket.remoteAddress;
      const now = Date.now();
      for (const [k, until] of sessions) if (until <= now) sessions.delete(k);
      for (const [k, v] of attempts) if (v.until <= now) attempts.delete(k);
      const counter = attempts.get(ip) || { count: 0, until: now + 60000 };
      attempts.set(ip, counter);
      if (++counter.count > 8) return json(429, { error: 'Wait one minute before trying again.' });
      if (!timingSafeEqual(hash(String(data.password)), hash(password)))
        return json(401, { error: 'Check your teacher password.' });
      attempts.delete(ip);
      const token = randomBytes(32).toString('hex');
      sessions.set(token, now + 43200000);
      res.setHeader(
        'Set-Cookie',
        'lesson_session=' +
          token +
          '; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200' +
          (local ? '' : '; Secure')
      );
      return json(200, { ok: true });
    }
    if (!teacher(req)) return json(401, { error: 'Sign in as teacher.' });
    if (data?.action === 'logout') {
      signOut(req);
      res.setHeader('Set-Cookie', 'lesson_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax');
      return json(200, { ok: true });
    }
    try {
      return json(200, await manage({ ...data, owner }));
    } catch (e) {
      return json(e.status || 503, { error: e.status ? e.message : 'Storage unavailable. Try again.' });
    }
  }

  return { admin, teacher, teacherToken, sessionActive: (token) => sessions.get(token) > Date.now() };
}
