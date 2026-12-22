import { classroomConfig } from './server/config.mjs';
import { createBoardServer } from './server/board-server.mjs';
import { appRoutes } from './server/http.mjs';

const config = await classroomConfig(process.env);
const { port, local, origin } = config;
const { server, drain } = createBoardServer({ routes: appRoutes, config });
server.listen(port, local ? '127.0.0.1' : '0.0.0.0', () => console.log('Lesson Board ' + origin));
async function shutdown() {
  const flushing = drain();
  server.close();
  try {
    await flushing;
  } catch {
    console.error('Unable to flush lesson changes');
    process.exitCode = 1;
  }
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
