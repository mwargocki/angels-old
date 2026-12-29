import { buildApp } from './app';
import { loadConfig } from './config/config';

const started = performance.now();
const config = loadConfig();
const { server, users } = buildApp(config);

try {
  await server.listen({ host: config.host, port: config.port });
} catch (err) {
  server.log.error(err);
  process.exit(1);
}

const ms = Math.round(performance.now() - started);
server.log.info(`Angel Gallery gotowa po ${ms} ms, katalog danych: ${config.dataDir}`);
if (users.size === 0) {
  server.log.warn(
    'Brak skonfigurowanych kont: galeria jest tylko do odczytu. Zobacz README (USERS_FILE / ANGELS_USERS).',
  );
} else {
  server.log.info(`Skonfigurowane konta: ${users.size}`);
}
if (!config.webDistDir) {
  server.log.info('Brak zbudowanego frontendu (apps/web/dist): działa tylko API.');
}

let stopping = false;
async function shutdown(): Promise<void> {
  if (stopping) return;
  stopping = true;
  await server.close();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
