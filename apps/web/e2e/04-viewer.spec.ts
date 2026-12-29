import type { APIRequestContext, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { Api } from './helpers';
import {
  apiLoggedIn,
  cardPhoto,
  dragAcross,
  lastCard,
  picker,
  viewer,
  viewLabel,
  waitForCards,
} from './helpers';

const seedIds = new Set<string>();
let api: Api;
let apiContext: APIRequestContext;

test.beforeAll(async ({ playwright, baseURL }) => {
  apiContext = await playwright.request.newContext({ baseURL });
  api = await apiLoggedIn(apiContext);
  for (const existing of await api.list()) seedIds.add(existing.id);
  // dodana figurka: 4 zdjęcia, ostatnia na liście
  await api.create({ height: 20, color: 'gold', material: 'wood' }, 4);
});

test.afterAll(async () => {
  await api.removeAllExcept(seedIds);
  await apiContext.dispose();
});

async function openLast(page: Page) {
  await page.goto('/');
  await waitForCards(page, 7);
  await cardPhoto(lastCard(page)).scrollIntoViewIfNeeded();
  await cardPhoto(lastCard(page)).click();
  await expect(viewer(page)).toBeVisible();
  await expect(viewLabel(page)).toHaveText('Widok 1 / 4');
}

const position = (page: Page) => viewer(page).getByText(/^\d+ \/ \d+$/);

test('karta w galerii nie obraca zdjęć: strzałka i przeciąganie nic nie zmieniają', async ({
  page,
}) => {
  await page.goto('/');
  await waitForCards(page, 7);
  const target = lastCard(page);
  const photo = cardPhoto(target);
  await photo.scrollIntoViewIfNeeded();
  const cover = await photo.locator('img').getAttribute('src');

  await photo.focus();
  await page.keyboard.press('ArrowRight');
  await expect(viewer(page)).toBeHidden();
  // Przeciągnięcie myszą kończy się kliknięciem na tym samym elemencie, więc otwiera podgląd,
  // ale na samej karcie zdjęcie się nie obraca.
  await dragAcross(page, photo, -0.3);
  expect(await photo.locator('img').getAttribute('src')).toBe(cover);
  if (await viewer(page).isVisible()) await page.keyboard.press('Escape');
  await expect(viewer(page)).toBeHidden();
  await expect(target.getByText('⟲ 4')).toBeVisible();
  await expect(photo).toHaveCSS('cursor', 'pointer');
});

test('podgląd: otwiera się od okładki i pozwala obracać oraz przechodzić między figurami', async ({
  page,
}) => {
  await page.goto('/');
  await waitForCards(page, 7);
  await cardPhoto(lastCard(page)).focus();
  await page.keyboard.press('Enter');
  const dialog = viewer(page);
  await expect(dialog).toBeVisible();

  await expect(viewLabel(page)).toHaveText('Widok 1 / 4');
  await expect(dialog.getByRole('group', { name: 'Zdjęcia' }).getByRole('button')).toHaveCount(4);
  await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');

  // właściwości i pozycja
  await expect(dialog.getByText('20 cm')).toBeVisible();
  await expect(dialog.getByText('gold')).toBeVisible();
  await expect(dialog.getByText('wood', { exact: true })).toBeVisible();
  await expect(position(page)).toHaveText('7 / 7');

  // zdjęcia
  await dialog.getByRole('button', { name: 'Pokaż zdjęcie 1' }).click();
  await expect(viewLabel(page)).toHaveText('Widok 1 / 4');
  await expect(dialog.getByRole('button', { name: 'Pokaż zdjęcie 1' })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await page.keyboard.press('ArrowLeft');
  await expect(viewLabel(page)).toHaveText('Widok 4 / 4');
  await page.keyboard.press('ArrowRight');
  await expect(viewLabel(page)).toHaveText('Widok 1 / 4');
  await dialog.getByRole('button', { name: 'Obróć w prawo' }).click();
  await expect(viewLabel(page)).toHaveText('Widok 2 / 4');
  await dialog.getByRole('button', { name: 'Obróć w lewo' }).click();
  await expect(viewLabel(page)).toHaveText('Widok 1 / 4');

  // inne figury
  await page.keyboard.press('Shift+ArrowRight');
  await expect(position(page)).toHaveText('1 / 7');
  await expect(dialog.getByText('20 cm')).toBeHidden();
  await page.keyboard.press('Shift+ArrowLeft');
  await expect(position(page)).toHaveText('7 / 7');
  await page.keyboard.press('PageUp');
  await expect(position(page)).toHaveText('6 / 7');
  await page.keyboard.press('PageDown');
  await expect(position(page)).toHaveText('7 / 7');
  await dialog.getByRole('button', { name: 'Następny anioł' }).click();
  await expect(position(page)).toHaveText('1 / 7');
  await dialog.getByRole('button', { name: 'Poprzedni anioł' }).click();
  await expect(position(page)).toHaveText('7 / 7');
});

test('automatyczny obrót przechodzi przez zdjęcia, a ręczny obrót go zatrzymuje', async ({
  page,
}) => {
  await openLast(page);
  const play = viewer(page).getByRole('button', { name: 'Włącz automatyczny obrót' });
  await play.click();
  await expect(
    viewer(page).getByRole('button', { name: 'Zatrzymaj automatyczny obrót' }),
  ).toHaveAttribute('aria-pressed', 'true');

  const seen = new Set<string>();
  for (let i = 0; i < 22; i += 1) {
    seen.add((await viewLabel(page).textContent()) ?? '');
    await page.waitForTimeout(100);
  }
  expect(seen.size).toBeGreaterThanOrEqual(3);

  await page.keyboard.press('ArrowRight');
  const after = await viewLabel(page).textContent();
  await page.waitForTimeout(1500);
  await expect(viewLabel(page)).toHaveText(after ?? '');
  await expect(
    viewer(page).getByRole('button', { name: 'Włącz automatyczny obrót' }),
  ).toHaveAttribute('aria-pressed', 'false');
});

test.describe('zamykanie', () => {
  test('przycisk × zamyka od razu, przywraca przewijanie i nie zostawia lotu', async ({ page }) => {
    await openLast(page);
    await viewer(page).getByRole('button', { name: 'Zamknij' }).click();
    await expect(viewer(page)).toBeHidden();
    await expect(page.locator('html')).not.toHaveCSS('overflow', 'hidden');
    await expect(page.locator('.flight')).toHaveCount(0);
    // fokus wraca na kartę, z której otwarto podgląd
    await expect(cardPhoto(lastCard(page))).toBeFocused();
    // karta nadal pokazuje okładkę
    await expect(cardPhoto(lastCard(page)).locator('img')).toBeVisible();
  });

  test('Esc zamyka podgląd', async ({ page }) => {
    await openLast(page);
    await page.keyboard.press('Escape');
    await expect(viewer(page)).toBeHidden();
  });

  test('kliknięcie w tło zamyka podgląd', async ({ page }) => {
    await openLast(page);
    await page.mouse.click(8, 450);
    await expect(viewer(page)).toBeHidden();
  });

  test('przeciągnięcie zdjęcia w podglądzie obraca je i nie zamyka okna', async ({ page }) => {
    await openLast(page);
    const before = await viewLabel(page).textContent();
    await dragAcross(page, page.getByTestId('viewer-photo'), -0.3);
    await expect(viewLabel(page)).not.toHaveText(before ?? '');
    await expect(viewer(page)).toBeVisible();
  });
});

test('nawigacja w podglądzie obejmuje tylko figury spełniające filtr', async ({ page }) => {
  await page.goto('/');
  await waitForCards(page, 7);
  const list = picker(page, 'find-material');
  await list.locator('summary').click();
  await list.getByRole('checkbox', { name: 'wood' }).check();
  await page.keyboard.press('Escape');
  await expect(page.locator('#gallery article:not([hidden])')).toHaveCount(2);

  await cardPhoto(page.locator('#gallery article:not([hidden])').last()).click();
  await expect(viewer(page)).toBeVisible();
  await expect(position(page)).toHaveText('2 / 2');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(position(page)).toHaveText('1 / 2');
  await expect(viewer(page).getByText('wood', { exact: true })).toBeVisible();
});

test('przy jednym zdjęciu strzałki przechodzą między figurami', async ({ page }) => {
  const single = await api.create({ height: 5, color: 'blue', material: 'clay' }, 1);
  try {
    await page.goto('/');
    await waitForCards(page, 8);
    await cardPhoto(page.locator(`article[data-id="${single.id}"]`)).click();
    await expect(viewer(page)).toBeVisible();
    await expect(position(page)).toHaveText('8 / 8');
    await expect(viewer(page).getByRole('group', { name: 'Zdjęcia' })).toBeHidden();
    await page.keyboard.press('ArrowLeft');
    await expect(position(page)).toHaveText('7 / 8');
  } finally {
    await api.remove(single.id);
  }
});

test('zmienione dane figury widać też w podglądzie (kolor, rodzaj)', async ({ page }) => {
  const kind = await api.create(
    { height: 9, color: 'red, czerwony', material: 'glass', kind: 'Magnet' },
    2,
  );
  try {
    await page.goto('/');
    await waitForCards(page, 8);
    await cardPhoto(page.locator(`article[data-id="${kind.id}"]`)).click();
    const dialog = viewer(page);
    await expect(dialog.locator('.swatch')).toHaveCount(2);
    await expect(dialog.getByText('Magnet')).toBeVisible();
    await page.keyboard.press('Shift+ArrowLeft');
    // figura bez rodzaju nie pokazuje jego wiersza
    await expect(dialog.getByText('Rodzaj')).toBeHidden();
  } finally {
    await api.remove(kind.id);
  }
});
