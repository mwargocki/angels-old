import { createApp } from './src/app.js';
import { configFromEnv } from './src/config.js';

const started = performance.now();
const config = configFromEnv();
const app = createApp(config);

app.server.listen(config.port, config.host, () => {
  const ms = Math.round(performance.now() - started);
  console.log(`Angel Gallery listening on http://${config.host}:${config.port} (ready in ${ms} ms)`);
  console.log(`Data directory: ${config.dataDir}`);
  if (app.users.size === 0) {
    console.warn('No accounts configured: the gallery is read-only. See README (USERS_FILE / ANGELS_USERS).');
  } else {
    console.log(`${app.users.size} account(s) configured.`);
  }
});

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  await app.close();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
