import { createBoardServer } from './server/board-server.mjs';
import { appRoutes } from './server/http.mjs';

process.env.LESSON_LOCAL = '1';
const { server } = createBoardServer({ routes: appRoutes });
const host = process.env.RAILWAY_ENVIRONMENT_ID && process.env.PORT ? '0.0.0.0' : '127.0.0.1';
server.listen(Number(process.env.PORT || 3000), host, () => {
  console.log('Lesson Board: http://localhost:' + server.address().port);
});
