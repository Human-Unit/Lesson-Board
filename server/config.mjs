import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, isAbsolute } from 'node:path';
import { secret } from './storage/volume.mjs';

export function missingSettings(env) {
  const missing = [];
  if (!env.RAILWAY_VOLUME_MOUNT_PATH) missing.push('volume');
  if (!env.TEACHER_PASSWORD || env.TEACHER_PASSWORD.length < 16) missing.push('teacher password');
  if (!env.LESSON_DOMAIN && !env.RAILWAY_PUBLIC_DOMAIN) missing.push('domain');

  return missing;
}

export async function classroomConfig(env) {
  const port = Number(env.PORT || 3100);
  const local = !env.RAILWAY_ENVIRONMENT_ID && !env.RAILWAY_PUBLIC_DOMAIN && !env.LESSON_DOMAIN;
  const origin = local
    ? 'http://localhost:' + port
    : 'https://' + (env.LESSON_DOMAIN || env.RAILWAY_PUBLIC_DOMAIN);
  const volume =
    env.RAILWAY_VOLUME_MOUNT_PATH ||
    (local && (env.LESSON_DATA || join(env.LOCALAPPDATA || homedir(), 'LessonBoard', 'Classroom')));
  if (!volume || !isAbsolute(volume) || (!local && missingSettings(env).length))
    throw Error('Configure a volume, public domain and 16+ character TEACHER_PASSWORD');
  await mkdir(volume, { recursive: true });
  const owner = await secret(join(volume, 'owner.key'));
  const password = env.TEACHER_PASSWORD || (await secret(join(volume, 'teacher.key')));
  Object.assign(env, {
    LESSON_CLASSROOM: '1',
    LESSON_LOCAL: '1',
    LESSON_STATE_FILE: join(volume, 'state.gz')
  });

  return { local, port, origin, owner, password };
}
