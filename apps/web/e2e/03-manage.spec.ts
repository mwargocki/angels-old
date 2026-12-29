import type { APIRequestContext, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { Api } from './helpers';
import {
  apiLoggedIn,
  bigPhoto,
  cards,
  lastCard,
  loginAndWait,
  photos,
  pickValues,
  picker,
  pickerSummary,
  visibleCards,
  waitForCards,
} from './helpers';

const seedIds = new Set<string>();
let api: Api;
let apiContext: APIRequestContext;

// Własny kontekst API na czas całego pliku (fixture `request` nie może przeżyć jednego testu).
test.beforeAll(async ({ playwright, baseURL }) => {
  apiContext = await playwright.request.newContext({ baseURL });
  api = await apiLoggedIn(apiContext);
  for (const angel of await api.list()) seedIds.add(angel.id);
});

test.afterAll(async () => {
  await apiContext.dispose();
});

// Każdy test sprząta po sobie, żeby następne widziały tylko sześć figur startowych.
test.afterEach(async () => {
  await api.removeAllExcept(seedIds);
});

const card = (page: Page, id: string) => page.locator(`article[data-id="${id}"]`);
const addForm = (page: Page) => page.locator('#add-form');
const editDialog = (page: Page) => page.getByRole('dialog', { name: 'Edytuj właściwości' });

async function openEditor(page: Page, id: string) {
  await card(page, id)
    .getByRole('button', { name: /^Edytuj anioła/ })
    .click();
  await expect(editDialog(page)).toBeVisible();
}

test.describe('dodawanie', () => {
  test('figurka z czterema zdjęciami naraz spada z nieba i czyści formularz', async ({ page }) => {
    await page.goto('/');
    await loginAndWait(page);
    await waitForCards(page, 6);

    await expect(page.locator('#add-files-names')).toHaveText('Nie wybrano plików');
    await page.locator('#add-files').setInputFiles(photos(4));
    await expect(page.locator('#add-files-names')).toHaveText('Wybrano plików: 4');
    await page.locator('#add-height').fill('20');
    await pickValues(page, 'add-color', 'gold');
    await pickValues(page, 'add-material', 'wood');
    await page.locator('#add-submit').click();

    await waitForCards(page, 7);
    const created = lastCard(page);
    await expect(created.getByText('⟲ 4')).toBeVisible();
    await expect(created).toHaveClass(/fxFall/);
    await expect(created).toBeInViewport();
    // iskry po wylądowaniu
    await expect.poll(() => page.locator('.spark').count()).toBeGreaterThan(10);

    // formularz wyczyszczony
    await expect(page.locator('#add-height')).toHaveValue('');
    await expect(page.locator('#add-files-names')).toHaveText('Nie wybrano plików');
    for (const id of ['add-color', 'add-material', 'add-kind']) {
      await expect(pickerSummary(page, id)).toHaveText('Brak');
    }
    await expect(page.locator('#add-message')).toBeEmpty();
    // po zakończeniu animacji wysokość pokazuje wartość docelową
    await expect(created.getByText('20 cm')).toBeVisible();
  });

  test('kilka kolorów, materiałów i rodzaj tworzą jedną figurkę z próbkami', async ({ page }) => {
    await page.goto('/');
    await loginAndWait(page);
    await waitForCards(page, 6);

    await page.locator('#add-files').setInputFiles(photos(1));
    await page.locator('#add-height').fill('77');
    await pickValues(page, 'add-color', 'red', 'rgb(10, 20, 30)');
    await pickValues(page, 'add-material', 'wood', 'glass');
    await pickValues(page, 'add-kind', 'Hanging', 'Magnet');
    await expect(pickerSummary(page, 'add-kind')).toHaveText('Hanging, Magnet');
    await page.locator('#add-submit').click();
    await waitForCards(page, 7);

    const created = lastCard(page);
    await expect(created.locator('.swatch')).toHaveCount(2);
    // kolor z przecinkami w nawiasach zostaje jednym kolorem
    await expect(created.locator('.color-item')).toHaveText(['red', 'rgb(10, 20, 30)']);
    await expect(created.getByText('wood, glass')).toBeVisible();
    await expect(created.getByText('Hanging, Magnet')).toBeVisible();
    // karty bez rodzaju nie pokazują jego wiersza
    await expect(cards(page).first().getByText('Rodzaj')).toBeHidden();

    // rodzaje figury są teraz podpowiadane we wszystkich listach, i tylko one
    await picker(page, 'find-kind').locator('summary').click();
    await expect(picker(page, 'find-kind').locator('label')).toHaveText(['Hanging', 'Magnet']);
    await page.keyboard.press('Escape');

    // szukanie kilku wartości wymaga wszystkich
    await pickValues(page, 'find-color', 'rgb(10, 20, 30)', 'red');
    await expect(visibleCards(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Wyczyść', exact: true }).click();
    await pickValues(page, 'find-color', 'red', 'gold');
    await expect(visibleCards(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Wyczyść', exact: true }).click();
    await expect(pickerSummary(page, 'find-color')).toHaveText('Dowolny');
    await pickValues(page, 'find-kind', 'Magnet', 'Standing');
    await expect(visibleCards(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Wyczyść', exact: true }).click();
    await pickValues(page, 'find-kind', 'Magnet', 'Hanging');
    await expect(visibleCards(page)).toHaveCount(1);
    await expect(page.locator('#find-count')).toHaveText('Wyświetlono 1 z 7');
    await page.getByRole('button', { name: 'Wyczyść', exact: true }).click();
    await expect(visibleCards(page)).toHaveCount(7);
  });

  test('polskie nazwy kolorów dostają próbki', async ({ page }) => {
    await page.goto('/');
    await loginAndWait(page);
    await page.locator('#add-files').setInputFiles(photos(1));
    await page.locator('#add-height').fill('3');
    await pickValues(page, 'add-color', 'czerwony', 'złota');
    await pickValues(page, 'add-material', 'glina');
    await page.locator('#add-submit').click();
    await waitForCards(page, 7);

    const swatches = lastCard(page).locator('.swatch');
    await expect(swatches).toHaveCount(2);
    await expect(swatches.nth(0)).toHaveCSS('background-color', 'rgb(224, 32, 32)');
    await expect(swatches.nth(1)).toHaveCSS('background-color', 'rgb(242, 194, 0)');

    // lista też pokazuje próbki także dla nazw wpisanych na bieżąco
    await picker(page, 'add-color').locator('summary').click();
    const filter = picker(page, 'add-color').getByPlaceholder('Filtruj lub dodaj');
    for (const name of ['ciemnoniebieski', 'biało-czerwony', 'zielona bez znaków']) {
      await filter.fill(name);
      await filter.press('Enter');
    }
    const row = (name: string) =>
      picker(page, 'add-color').locator('label', { hasText: new RegExp(`^${name}$`) });
    await expect(row('ciemnoniebieski').locator('.swatch')).toHaveCount(1);
    await expect(row('biało-czerwony').locator('.swatch')).toHaveCSS(
      'background-image',
      /linear-gradient/,
    );
    await expect(row('zielona bez znaków').locator('.swatch')).toHaveCount(0);
  });
});

test.describe('listy wyboru', () => {
  test('pole filtra zawęża listę, Enter dodaje własną nazwę i nie wysyła formularza', async ({
    page,
  }) => {
    await page.goto('/');
    await loginAndWait(page);
    await waitForCards(page, 6);

    const list = picker(page, 'add-material');
    await list.locator('summary').click();
    const filter = list.getByPlaceholder('Filtruj lub dodaj');
    await expect(filter).toBeFocused();

    const all = await list.getByRole('checkbox').count();
    expect(all).toBe(6);
    await filter.fill('wo');
    await expect(list.getByRole('checkbox')).toHaveCount(1);
    await filter.fill('zzz own');
    await expect(list.getByRole('checkbox')).toHaveCount(0);
    await expect(list.getByRole('button', { name: 'Dodaj „zzz own”' })).toBeVisible();

    await filter.press('Enter');
    await expect(pickerSummary(page, 'add-material')).toHaveText('zzz own');
    await filter.fill('ZZZ OWN');
    await filter.press('Enter');
    // ta sama nazwa wielkimi literami nie dodaje się drugi raz
    await expect(pickerSummary(page, 'add-material')).toHaveText('zzz own');
    await expect(cards(page)).toHaveCount(6);

    await page.keyboard.press('Escape');
    await expect(list.locator('summary')).toBeFocused();
    await expect(pickerSummary(page, 'add-material')).toHaveText('zzz own');
  });

  test('klawiatura: spacja zaznacza, Tab przechodzi dalej, Esc zamyka tylko listę', async ({
    page,
  }) => {
    await page.goto('/');
    await loginAndWait(page);
    await picker(page, 'add-color').locator('summary').click();
    // po otwarciu fokus trafia na pole filtra: dopiero stąd Tab prowadzi do pól wyboru
    await expect(picker(page, 'add-color').getByPlaceholder('Filtruj lub dodaj')).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press(' ');
    await expect(picker(page, 'add-color').getByRole('checkbox', { checked: true })).toHaveCount(1);
    await page.keyboard.press('Tab');
    await page.keyboard.press(' ');
    await expect(picker(page, 'add-color').getByRole('checkbox', { checked: true })).toHaveCount(2);
    await page.keyboard.press('Escape');
    await expect(picker(page, 'add-color').locator('summary')).toBeFocused();
    await expect(picker(page, 'add-color').getByPlaceholder('Filtruj lub dodaj')).toBeHidden();
  });

  test('kliknięcie poza listą zamyka ją i zostawia wybór', async ({ page }) => {
    await page.goto('/');
    await loginAndWait(page);
    await pickValues(page, 'add-kind', 'Hanging');
    await picker(page, 'add-kind').locator('summary').click();
    await page.getByRole('heading', { name: 'Dodaj anioła' }).click();
    await expect(picker(page, 'add-kind').getByPlaceholder('Filtruj lub dodaj')).toBeHidden();
    await expect(pickerSummary(page, 'add-kind')).toHaveText('Hanging');
  });
});

test.describe('edycja', () => {
  test('zmienia właściwości, dodaje i usuwa zdjęcia, pilnuje limitu 12', async ({ page }) => {
    const angel = await api.create({ height: 20, color: 'gold', material: 'wood' }, 4);
    await page.goto('/');
    await loginAndWait(page);
    await waitForCards(page, 7);
    await openEditor(page, angel.id);

    const dialog = editDialog(page);
    const thumbs = dialog.locator('#edit-thumbs img');
    await expect(thumbs).toHaveCount(4);
    await expect(dialog.locator('#edit-count')).toHaveText('4 / 12');
    const original = await thumbs.evaluateAll((imgs) => imgs.map((i) => i.getAttribute('src')));

    // usunięcie zdjęcia 2 zostawia kolejność pozostałych
    await dialog.getByRole('button', { name: 'Usuń zdjęcie 2' }).click();
    await expect(dialog.locator('#edit-count')).toHaveText('3 / 12');
    const afterRemove = await thumbs.evaluateAll((imgs) => imgs.map((i) => i.getAttribute('src')));
    expect(afterRemove).toEqual([original[0], original[2], original[3]]);

    // dwa nowe zdjęcia trafiają na koniec
    await dialog.locator('#edit-files').setInputFiles(photos(2, 5));
    await expect(dialog.locator('#edit-count')).toHaveText('5 / 12');
    const afterAdd = await thumbs.evaluateAll((imgs) => imgs.map((i) => i.getAttribute('src')));
    expect(afterAdd.slice(0, 3)).toEqual(afterRemove);

    // do jednego zdjęcia: ostatniego nie da się usunąć, karta nie ma plakietki
    while ((await dialog.getByRole('button', { name: /^Usuń zdjęcie/ }).count()) > 0) {
      const before = await thumbs.count();
      await dialog
        .getByRole('button', { name: /^Usuń zdjęcie/ })
        .first()
        .click();
      await expect(thumbs).toHaveCount(before - 1);
    }
    await expect(thumbs).toHaveCount(1);
    await expect(card(page, angel.id).getByText(/^⟲/)).toBeHidden();

    // 13 plików przy jednym zdjęciu: 11 wchodzi, 2 pominięte
    await dialog.locator('#edit-files').setInputFiles(photos(13, 20));
    await expect(dialog.locator('#edit-count')).toHaveText('12 / 12', { timeout: 30_000 });
    await expect(dialog.locator('#edit-status')).toHaveText('Pominięte zdjęcia: 2. Limit to 12.');
    await expect(dialog.locator('#edit-files')).toBeDisabled();

    // właściwości
    await dialog.locator('#edit-height').fill('33');
    await pickValues(page, 'edit-color', 'red');
    await pickValues(page, 'edit-material', 'glass');
    await dialog.getByRole('button', { name: 'Zapisz' }).click();
    await expect(dialog).toBeHidden();

    const updated = card(page, angel.id);
    await expect(updated.getByText('33 cm')).toBeVisible();
    await expect(updated.getByText('glass')).toBeVisible();
    await expect(updated.getByText('⟲ 12')).toBeVisible();
    await expect(updated).toHaveClass(/fxPulse/);
  });

  test('okno pokazuje bieżące wartości, Esc zamyka listę, a nie okno, zapis zmienia rodzaj', async ({
    page,
  }) => {
    const angel = await api.create(
      {
        height: 20,
        color: 'red, rgb(10, 20, 30)',
        material: 'wood, glass',
        kind: 'Hanging, Magnet',
      },
      2,
    );
    await page.goto('/');
    await loginAndWait(page);
    await openEditor(page, angel.id);

    await expect(pickerSummary(page, 'edit-kind')).toHaveText('Hanging, Magnet');
    await expect(pickerSummary(page, 'edit-material')).toHaveText('wood, glass');
    await expect(pickerSummary(page, 'edit-color')).toHaveText('red, rgb(10, 20, 30)');
    await expect(editDialog(page).locator('#edit-height')).toBeFocused();

    const list = picker(page, 'edit-kind');
    await list.locator('summary').click();
    await list.getByRole('checkbox', { name: 'Magnet' }).uncheck();
    await list.getByPlaceholder('Filtruj lub dodaj').fill('Standing');
    await list.getByPlaceholder('Filtruj lub dodaj').press('Enter');
    await expect(pickerSummary(page, 'edit-kind')).toHaveText('Hanging, Standing');

    await page.keyboard.press('Escape');
    await expect(list.getByPlaceholder('Filtruj lub dodaj')).toBeHidden();
    await expect(editDialog(page)).toBeVisible();

    await editDialog(page).getByRole('button', { name: 'Zapisz' }).click();
    await expect(editDialog(page)).toBeHidden();
    await expect(card(page, angel.id).getByText('Hanging, Standing')).toBeVisible();
  });

  test('Anuluj zamyka okno bez zmian, a pola są sprawdzane po polsku', async ({ page }) => {
    const angel = await api.create({ height: 20 });
    await page.goto('/');
    await loginAndWait(page);
    await openEditor(page, angel.id);
    const dialog = editDialog(page);

    await dialog.locator('#edit-height').fill('0');
    await dialog.getByRole('button', { name: 'Zapisz' }).click();
    await expect(
      dialog.getByText('Wpisz wysokość: liczbę całkowitą, co najmniej 1.'),
    ).toBeVisible();
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: 'Anuluj' }).click();
    await expect(dialog).toBeHidden();
    await expect(card(page, angel.id).getByText('20 cm')).toBeVisible();
  });
});

test.describe('walidacja formularza dodawania', () => {
  async function fill(
    page: Page,
    {
      height = '20',
      color = 'gold',
      material = 'wood',
      files = [photos(1)[0]!],
    }: { height?: string; color?: string; material?: string; files?: ReturnType<typeof photos> },
  ) {
    await page.locator('#add-files').setInputFiles(files);
    await page.locator('#add-height').fill(height);
    if (color) await pickValues(page, 'add-color', color);
    if (material) await pickValues(page, 'add-material', material);
  }

  async function expectNothingSaved(page: Page) {
    await page.waitForTimeout(400);
    expect((await api.list()).length).toBe(6);
    await expect(cards(page)).toHaveCount(6);
  }

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await loginAndWait(page);
    await waitForCards(page, 6);
  });

  test('wysokość: zero i brak są odrzucane z komunikatem', async ({ page }) => {
    await fill(page, { height: '0' });
    await page.locator('#add-submit').click();
    await expect(
      addForm(page).getByText('Wpisz wysokość: liczbę całkowitą, co najmniej 1.'),
    ).toBeVisible();
    await expectNothingSaved(page);

    await page.locator('#add-height').fill('');
    await page.locator('#add-submit').click();
    await expect(
      addForm(page).getByText('Wpisz wysokość: liczbę całkowitą, co najmniej 1.'),
    ).toBeVisible();
    await expectNothingSaved(page);
  });

  test('pusty kolor i materiał są odrzucane', async ({ page }) => {
    await fill(page, { color: '', material: '' });
    await page.locator('#add-submit').click();
    await expect(addForm(page).getByText('Uzupełnij to pole (najwyżej 50 znaków).')).toHaveCount(2);
    await expectNothingSaved(page);
  });

  test('zbyt długi kolor (51 znaków) jest odrzucany', async ({ page }) => {
    await fill(page, { color: 'c'.repeat(51) });
    await page.locator('#add-submit').click();
    await expect(addForm(page).getByText('Uzupełnij to pole (najwyżej 50 znaków).')).toBeVisible();
    await expectNothingSaved(page);
  });

  test('plik tekstowy zamiast obrazu daje komunikat o typie', async ({ page }) => {
    await fill(page, {
      files: [{ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('to nie obraz') }],
    });
    await page.locator('#add-submit').click();
    await expect(page.locator('#add-message')).toHaveText(
      'Nieobsługiwany typ obrazu. Użyj PNG, JPEG, GIF, WebP lub SVG.',
    );
    await expectNothingSaved(page);
  });

  test('plik większy niż 5 MB jest odrzucany', async ({ page }) => {
    await fill(page, { files: [bigPhoto()] });
    await page.locator('#add-submit').click();
    await expect(page.locator('#add-message')).toHaveText(/Coś poszło nie tak \(HTTP 413\)/);
    await expectNothingSaved(page);
  });

  test('brak pliku jest zgłaszany po polsku', async ({ page }) => {
    await page.locator('#add-height').fill('20');
    await pickValues(page, 'add-color', 'gold');
    await pickValues(page, 'add-material', 'wood');
    await page.locator('#add-submit').click();
    await expect(addForm(page).getByText('Wybierz plik.')).toBeVisible();
    await expect(page.locator('#add-files-names')).toHaveText('Nie wybrano plików');
    await expectNothingSaved(page);
  });

  test('więcej niż 12 plików: "Wybierz najwyżej 12 zdjęć."', async ({ page }) => {
    await page.locator('#add-files').setInputFiles(photos(13));
    await expect(page.locator('#add-message')).toHaveText('Wybierz najwyżej 12 zdjęć.');
  });
});

test.describe('usuwanie', () => {
  test('wymaga potwierdzenia, a Anuluj i Esc zachowują figurkę', async ({ page }) => {
    const angel = await api.create({ color: 'blue' });
    await page.goto('/');
    await loginAndWait(page);
    await waitForCards(page, 7);
    const target = card(page, angel.id);
    const remove = target.getByRole('button', { name: /^Usuń anioła/ });
    const confirm = page.getByRole('dialog', { name: 'Potwierdź' });

    await remove.click();
    await expect(
      confirm.getByText('Usunąć tego anioła? Wszystkie jego zdjęcia również zostaną usunięte.'),
    ).toBeVisible();
    await expect(confirm.getByRole('button', { name: 'Usuń' })).toBeVisible();
    // bezpieczna domyślna akcja: fokus na "Anuluj"
    await expect(confirm.getByRole('button', { name: 'Anuluj' })).toBeFocused();
    await confirm.getByRole('button', { name: 'Anuluj' }).click();
    await expect(confirm).toBeHidden();
    expect((await api.list()).length).toBe(7);

    await remove.click();
    await expect(confirm).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(confirm).toBeHidden();
    expect((await api.list()).length).toBe(7);
    await expect(cards(page)).toHaveCount(7);
  });

  test('po potwierdzeniu karta odlatuje, a figurka znika z serwera', async ({ page }) => {
    const angel = await api.create({}, 2);
    await page.goto('/');
    await loginAndWait(page);
    await waitForCards(page, 7);

    const target = card(page, angel.id);
    await target.getByRole('button', { name: /^Usuń anioła/ }).click();
    await page
      .getByRole('dialog', { name: 'Potwierdź' })
      .getByRole('button', { name: 'Usuń' })
      .click();
    await expect(target).toHaveClass(/fxAscend/);
    await expect(target).toHaveCount(0);
    await waitForCards(page, 6);
    expect((await api.list()).map((a) => a.id)).not.toContain(angel.id);
  });
});

test.describe('wygaśnięcie sesji', () => {
  test('odrzucona zmiana odsyła do logowania z komunikatem i widoku gościa', async ({ page }) => {
    const angel = await api.create({});
    await page.goto('/');
    await loginAndWait(page);
    await openEditor(page, angel.id);

    // Serwer zapomina sesję (tu: wylogowanie własnym żądaniem), a strona o tym nie wie.
    const csrf = await page.evaluate(
      async () => (await (await fetch('/api/session')).json()).csrfToken,
    );
    const res = await page.request.post('/api/logout', { headers: { 'x-csrf-token': csrf } });
    expect(res.status()).toBe(200);

    await editDialog(page).getByRole('button', { name: 'Zapisz' }).click();
    const login = page.getByRole('dialog', { name: 'Logowanie' });
    await expect(login.getByRole('alert')).toHaveText('Twoja sesja wygasła. Zaloguj się ponownie.');
    await expect(editDialog(page)).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Dodaj anioła' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Edytuj anioła/ })).toHaveCount(0);

    // ponowne logowanie przywraca widok zarządzania (okno edycji się nie otwiera samo)
    await login.getByLabel('Hasło').fill('correct horse battery staple');
    await login.getByRole('button', { name: 'Zaloguj się' }).click();
    await expect(page.getByRole('heading', { name: 'Dodaj anioła' })).toBeVisible();
    await expect(editDialog(page)).toBeHidden();
  });
});
