import { expect, test } from '@playwright/test';
import { cards, visibleCards, waitForCards } from './helpers';

// Ten plik biegnie pierwszy (kolejność nazw), więc widzi nietknięte dane startowe.

test.describe('gość', () => {
  test('widzi sześć figur startowych i żadnych przycisków zarządzania', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/angels');
    await waitForCards(page, 6);

    await expect(page).toHaveTitle('Galeria aniołów');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pl');
    await expect(page.getByRole('button', { name: 'Zaloguj się' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Dodaj anioła' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^(Edytuj|Usuń) anioła/ })).toHaveCount(0);

    // każda karta pokazuje wysokość, kolor i materiał
    for (const card of await cards(page).all()) {
      await expect(card.getByText(/^\d+ cm$/)).toBeVisible();
    }
    await expect(page.locator('#gallery')).toContainText('gold');
    await expect(page.locator('#gallery')).toContainText('porcelain');
    expect(errors).toEqual([]);
  });

  test('strona działa pod / i pod /angels/', async ({ page }) => {
    for (const url of ['/', '/angels', '/angels/']) {
      await page.goto(url);
      await waitForCards(page, 6);
    }
  });

  test('wyszukiwanie na bieżąco', async ({ page }) => {
    await page.goto('/');
    await waitForCards(page, 6);
    const count = page.locator('#find-count');
    await expect(count).toHaveText('Wyświetlono 6 z 6');

    // materiał "wood": jedna figura
    await page.getByTestId('find-material').locator('summary').click();
    await page.getByLabel('Wybierz (materiał)').getByText('wood', { exact: true }).click();
    await expect(visibleCards(page)).toHaveCount(1);
    await expect(count).toHaveText('Wyświetlono 1 z 6');
    await page.getByRole('button', { name: 'Wyczyść', exact: true }).click();
    await expect(visibleCards(page)).toHaveCount(6);

    // przedział wysokości jest włącznie
    await page.locator('#find-min').fill('170');
    await page.locator('#find-max').fill('180');
    await expect(visibleCards(page)).toHaveCount(3);

    // "od" większe niż "do" nic nie pokazuje i mówi dlaczego
    await page.locator('#find-min').fill('180');
    await page.locator('#find-max').fill('170');
    await expect(visibleCards(page)).toHaveCount(0);
    await expect(count).toContainText('większe niż');
    await expect(page.getByText('Żaden anioł nie pasuje do tych filtrów.')).toBeVisible();
    await page.getByRole('button', { name: 'Wyczyść filtry' }).click();
    await expect(visibleCards(page)).toHaveCount(6);
  });

  test('lista materiałów podpowiada sześć materiałów z galerii', async ({ page }) => {
    await page.goto('/');
    await waitForCards(page, 6);
    await page.getByTestId('find-material').locator('summary').click();
    const options = page.getByLabel('Wybierz (materiał)').locator('label');
    await expect(options).toHaveCount(6);
  });

  test('bezpośrednia zmiana danych bez logowania jest odrzucana kodem 401', async ({ page }) => {
    await page.goto('/');
    await waitForCards(page, 6);
    const statuses = await page.evaluate(async () => {
      const [first] = await (await fetch('/api/angels')).json();
      const status = async (method: string, url: string, init: RequestInit = {}) =>
        (await fetch(url, { method, ...init })).status;
      return [
        await status('DELETE', `/api/angels/${first.id}`),
        await status('POST', '/api/angels?height=1&color=a&material=b', {
          body: 'x',
          headers: { 'content-type': 'image/png' },
        }),
        await status('PUT', `/api/angels/${first.id}`, {
          body: '{}',
          headers: { 'content-type': 'application/json' },
        }),
      ];
    });
    expect(statuses).toEqual([401, 401, 401]);
    expect(
      await page.evaluate(async () => (await (await fetch('/api/angels')).json()).length),
    ).toBe(6);
  });
});
