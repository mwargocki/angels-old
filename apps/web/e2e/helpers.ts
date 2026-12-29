import type { Angel } from '../src/shared/contract';
import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';

export const USER = 'tester';
export const PASSWORD = 'correct horse battery staple';

/** Mały, ale poprawny SVG: każdy numer ma inny kolor i cyfrę, więc zdjęcia da się odróżnić. */
export function svgPhoto(n: number): { name: string; mimeType: string; buffer: Buffer } {
  const colors = ['#c0392b', '#2980b9', '#27ae60', '#8e44ad', '#d35400', '#16a085'];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500"><rect width="400" height="500" fill="${colors[n % 6]}"/>` +
    `<text x="200" y="280" font-size="160" text-anchor="middle" fill="#fff">${n}</text></svg>`;
  return { name: `photo${n}.svg`, mimeType: 'image/svg+xml', buffer: Buffer.from(svg) };
}

export const photos = (count: number, from = 1) =>
  Array.from({ length: count }, (_, i) => svgPhoto(from + i));

// ---- elementy strony ----

export const cards = (page: Page) => page.locator('#gallery article');
export const visibleCards = (page: Page) => page.locator('#gallery article:not([hidden])');
export const lastCard = (page: Page) => cards(page).last();
export const cardPhoto = (card: Locator) => card.getByRole('button', { name: /^Otwórz zdjęcie/ });
export const viewer = (page: Page) => page.getByRole('dialog', { name: 'Podgląd anioła' });
export const viewLabel = (page: Page) => viewer(page).getByText(/^Widok \d+ \/ \d+$/);

export async function waitForCards(page: Page, count: number) {
  await expect(cards(page)).toHaveCount(count);
}

// ---- logowanie ----

export async function login(page: Page, user = USER, password = PASSWORD) {
  await page.getByRole('button', { name: 'Zaloguj się' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Logowanie' });
  await dialog.getByLabel('Nazwa użytkownika').fill(user);
  await dialog.getByLabel('Hasło').fill(password);
  await dialog.getByRole('button', { name: 'Zaloguj się' }).click();
}

export async function loginAndWait(page: Page) {
  await login(page);
  await expect(page.getByText('Zalogowano jako')).toBeVisible();
}

// ---- API (do przygotowania danych i sprawdzeń poza interfejsem) ----

/** Klient API z własną sesją: tworzy i usuwa dane szybciej niż przez interfejs. */
export class Api {
  csrf = '';
  constructor(private readonly request: APIRequestContext) {}

  async login() {
    const res = await this.request.post('/api/login', {
      data: { username: USER, password: PASSWORD },
    });
    expect(res.status()).toBe(200);
    this.csrf = (await res.json()).csrfToken;
    return this;
  }

  private headers(type?: string) {
    return { 'x-csrf-token': this.csrf, ...(type ? { 'content-type': type } : {}) };
  }

  async list(): Promise<Angel[]> {
    return (await this.request.get('/api/angels')).json();
  }

  async create(
    fields: { height?: number; color?: string; material?: string; kind?: string } = {},
    photoCount = 1,
  ): Promise<Angel> {
    const query = new URLSearchParams({
      height: String(fields.height ?? 20),
      color: fields.color ?? 'gold',
      material: fields.material ?? 'wood',
      kind: fields.kind ?? '',
    });
    const [first, ...rest] = photos(photoCount);
    let res = await this.request.post(`/api/angels?${query}`, {
      data: first!.buffer,
      headers: this.headers(first!.mimeType),
    });
    expect(res.status()).toBe(201);
    let angel: Angel = await res.json();
    for (const photo of rest) {
      res = await this.request.post(`/api/angels/${angel.id}/images`, {
        data: photo.buffer,
        headers: this.headers(photo.mimeType),
      });
      expect(res.status()).toBe(201);
      angel = await res.json();
    }
    return angel;
  }

  async remove(id: string) {
    const res = await this.request.delete(`/api/angels/${id}`, { headers: this.headers() });
    expect([204, 404]).toContain(res.status());
  }

  /** Usuwa wszystkie figurki poza tymi o podanych id (np. startowymi). */
  async removeAllExcept(keep: Set<string>) {
    for (const angel of await this.list()) if (!keep.has(angel.id)) await this.remove(angel.id);
  }
}

export async function apiLoggedIn(request: APIRequestContext): Promise<Api> {
  return new Api(request).login();
}

// ---- listy wyboru ----

export const picker = (page: Page, testId: string) => page.getByTestId(testId);

/** Otwiera listę, wpisuje nazwy (Enter dodaje i zaznacza każdą) i zamyka ją klawiszem Esc. */
export async function pickValues(page: Page, testId: string, ...values: string[]) {
  const list = picker(page, testId);
  await list.locator('summary').click();
  for (const value of values) {
    await list.getByPlaceholder('Filtruj lub dodaj').fill(value);
    await list.getByPlaceholder('Filtruj lub dodaj').press('Enter');
  }
  await page.keyboard.press('Escape');
}

export const pickerSummary = (page: Page, testId: string) =>
  picker(page, testId).locator('summary');

// ---- kursor ----

/** Przeciąga myszą poziomo o ułamek szerokości elementu (ujemny = w lewo). */
export async function dragAcross(page: Page, target: Locator, fraction: number) {
  const box = await target.boundingBox();
  if (!box) throw new Error('Element nie ma rozmiaru');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + box.width * fraction, y, { steps: 8 });
  await page.mouse.up();
}

/** Plik większy niż limit 5 MB (poprawny SVG z doklejonymi spacjami). */
export function bigPhoto() {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>';
  return {
    name: 'big.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(svg + ' '.repeat(5 * 1024 * 1024)),
  };
}
