import { randomBytes, scryptSync } from 'node:crypto';
import { defineConfig } from '@playwright/test';

const PORT = 3100;
const BASE_URL = `http://127.0.0.1:${PORT}`;

// Hasło konta testowego. Hash w tym samym formacie co w aplikacji (scrypt N=2^15, r=8, p=3).
export const E2E_USER = 'tester';
export const E2E_PASSWORD = 'correct horse battery staple';

function scryptHash(password: string): string {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 256 * 1024 * 1024 });
  return `scrypt$32768$8$3$${salt.toString('base64')}$${key.toString('base64')}`;
}

export default defineConfig({
  testDir: './e2e',
  // Testy dzielą jeden serwer i jego dane, więc idą po kolei, w kolejności nazw plików.
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: BASE_URL,
    // Lokalnie używamy zainstalowanego Chrome, w CI przeglądarki Playwrighta.
    channel: process.env.CI ? undefined : 'chrome',
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    // Jar backendu z wbudowanym frontendem (`./gradlew :apps:api:bootJar`), świeża baza przy każdym uruchomieniu.
    command: 'rm -rf .e2e-data && java -jar ../api/build/libs/angels.jar',
    url: `${BASE_URL}/api/session`,
    reuseExistingServer: false,
    timeout: 30_000,
    env: {
      HOST: '127.0.0.1',
      PORT: String(PORT),
      DATA_DIR: '.e2e-data',
      USERS_INLINE: `${E2E_USER}:${scryptHash(E2E_PASSWORD)}`,
      // Pozwala testom podawać własny adres klienta (limit prób logowania jest liczony na adres).
      TRUST_PROXY: '1',
      LOGGING_LEVEL_ROOT: 'warn',
    },
  },
});
