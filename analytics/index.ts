import CubejsServer from '@cubejs-backend/server';

const server = new CubejsServer();

server.listen().then(({ port }: { port: number }) => {
  console.log(`🚀 Cube.js server is listening on port ${port}`);
}).catch((e: Error) => {
  console.error('Fatal error during server start: ', e.stack || e);
  process.exit(1);
});
