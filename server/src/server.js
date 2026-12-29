const http = require('http');
const app = require('./app');
const env = require('./config/env');
const { connectDatabase } = require('./config/database');
const { initializeSockets } = require('./sockets');

async function start() {
  await connectDatabase();
  const server = http.createServer(app);
  initializeSockets(server, app);
  server.listen(env.PORT, () =>
    console.log(`FindIt API listening on http://localhost:${env.PORT}`),
  );
  return server;
}
if (require.main === module) {
  start().catch((error) => {
    console.error('Failed to start FindIt API:', error.message);
    process.exit(1);
  });
}
module.exports = { start };
