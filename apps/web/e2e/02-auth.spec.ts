import { expect, test } from '@playwright/test';
import { login, loginAndWait, PASSWORD, USER, waitForCards } from './helpers';

test.describe('logowanie', () => {
  test('poprawne logowanie pokazuje panel dodawania i przyciski zarządzania', async ({ page }) => {
    await page.goto('/');
    await waitForCards(page, 6);
    await loginAndWait(page);

    await expect(page.getByText(`Zalogowano jako ${USER}`)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Wyloguj się' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Dodaj anioła' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Edytuj anioła/ })).toHaveCount(6);
    await expect(page.getByRole('button', { name: /^Usuń anioła/ })).toHaveCount(6);
  });

  test('wylogowanie wraca do widoku gościa', async ({ page }) => {
    await page.goto('/');
    await loginAndWait(page);
    await page.getByRole('button', { name: 'Wyloguj się' }).click();
    await expect(page.getByRole('button', { name: 'Zaloguj się' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Dodaj anioła' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Edytuj anioła/ })).toHaveCount(0);
  });

  test('sesja przeżywa odświeżenie strony', async ({ page }) => {
    await page.goto('/');
    await loginAndWait(page);
    await page.reload();
    await expect(page.getByText(`Zalogowano jako ${USER}`)).toBeVisible();
    await page.getByRole('button', { name: 'Wyloguj się' }).click();
  });

  test('błędne hasło daje czytelny komunikat, a okno zostaje otwarte', async ({ page }) => {
    await page.goto('/');
    await login(page, USER, 'nieprawidłowe');
    const dialog = page.getByRole('dialog', { name: 'Logowanie' });
    await expect(dialog.getByRole('alert')).toHaveText('Błędna nazwa użytkownika lub hasło.');
    await expect(dialog.getByLabel('Hasło')).toHaveValue('');
    await expect(dialog.getByLabel('Nazwa użytkownika')).toHaveValue(USER);
    await dialog.getByRole('button', { name: 'Anuluj' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Dodaj anioła' })).toHaveCount(0);
  });

  test('puste pola są zgłaszane po polsku', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Zaloguj się' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Logowanie' });
    await dialog.getByRole('button', { name: 'Zaloguj się' }).click();
    await expect(dialog.getByText('Uzupełnij to pole.')).toHaveCount(2);
  });
});

// Limit prób logowania liczy się na adres klienta, a serwer testowy ufa nagłówkowi
// X-Forwarded-For. Własny adres w tym pliku chroni pozostałe testy przed zablokowaniem.
test.describe('limit prób logowania', () => {
  test.use({ extraHTTPHeaders: { 'x-forwarded-for': '203.0.113.50' } });

  test('szósta próba jest odrzucana, nawet z poprawnym hasłem', async ({ page }) => {
    await page.goto('/');
    await login(page, USER, 'zle-hasło-1');
    const dialog = page.getByRole('dialog', { name: 'Logowanie' });
    await expect(dialog.getByRole('alert')).toHaveText('Błędna nazwa użytkownika lub hasło.');

    const attempts: [string, string][] = [
      ['nobody', 'x'],
      [USER, 'x'],
      [USER, 'y'],
      [USER, 'z'],
    ];
    for (const [user, pass] of attempts) {
      await dialog.getByLabel('Nazwa użytkownika').fill(user);
      await dialog.getByLabel('Hasło').fill(pass);
      await dialog.getByRole('button', { name: 'Zaloguj się' }).click();
      await expect(dialog.getByRole('button', { name: 'Zaloguj się' })).toBeEnabled();
    }

    await dialog.getByLabel('Nazwa użytkownika').fill(USER);
    await dialog.getByLabel('Hasło').fill(PASSWORD);
    await dialog.getByRole('button', { name: 'Zaloguj się' }).click();
    await expect(dialog.getByRole('alert')).toHaveText(
      'Zbyt wiele prób. Spróbuj ponownie za kilka minut.',
    );
    await expect(page.getByRole('heading', { name: 'Dodaj anioła' })).toHaveCount(0);
  });
});
