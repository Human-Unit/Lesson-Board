// Preserve the original public classroom during a staged rollout. Never
// expose the teacher volume or its directory through the public server.
const env=process.env;
const missing=[];
if(!env.RAILWAY_VOLUME_MOUNT_PATH)missing.push('volume');
if(!env.TEACHER_PASSWORD||env.TEACHER_PASSWORD.length<16)missing.push('teacher password');
if(!env.LESSON_DOMAIN&&!env.RAILWAY_PUBLIC_DOMAIN)missing.push('domain');
if(missing.length){
  console.warn('Public board only. Classroom configuration needed: '+missing.join(', '));
  delete env.LESSON_STATE_FILE;
  delete env.LESSON_CLASSROOM;
  env.LESSON_PUBLIC_FALLBACK='1';
  await import('./dev.mjs')
}else{
  await import('./classroom.mjs')
}
