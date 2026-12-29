import type { Angel } from '../src/shared/contract';
import type { APIRequestContext } from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { Api } from './helpers';
import { apiLoggedIn, cardPhoto, cards, loginAndWait, viewer, waitForCards } from './helpers';

const seedIds = new Set<string>();
let api: Api;
let apiContext: APIRequestContext;

test.beforeAll(async ({ playwright, baseURL }) => {
  apiContext = await playwright.request.newContext({ baseURL });
  api = await apiLoggedIn(apiContext);
  for (const existing of await api.list()) seedIds.add(existing.id);
});

test.afterEach(async () => {
  await api.removeAllExcept(seedIds);
});

test.afterAll(async () => {
  await apiContext.dispose();
});

test.describe('bezpieczeństwo w przeglądarce', () => {
  test('zmiana bez tokenu CSRF jest odrzucana (403), a token po wylogowaniu nie pomaga (401)', async ({
    page,
  }) => {
    await page.goto('/');
    await loginAndWait(page);
    const csrf = await page.evaluate(
      async () => (await (await fetch('/api/session')).json()).csrfToken as string,
    );

    const withoutToken = await page.evaluate(async () => {
      const [first] = await (await fetch('/api/angels')).json();
      return (await fetch(`/api/angels/${first.id}`, { method: 'DELETE' })).status;
    });
    expect(withoutToken).toBe(403);

    await page.getByRole('button', { name: 'Wyloguj się' }).click();
    await expect(page.getByRole('button', { name: 'Zaloguj się' })).toBeVisible();
    const afterLogout = await page.evaluate(async (token) => {
      const [first] = await (await fetch('/api/angels')).json();
      return (
        await fetch(`/api/angels/${first.id}`, {
          method: 'DELETE',
          headers: { 'x-csrf-token': token },
        })
      ).status;
    }, csrf);
    expect(afterLogout).toBe(401);
  });

  test('wgrany SVG ze skryptem nie uruchamia go po otwarciu bezpośrednio', async ({ page }) => {
    const evil = await (async (): Promise<Angel> => {
      const res = await apiContext.post('/api/angels?height=1&color=evil&material=svg', {
        data: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg"><script>window.pwned = 1</script><rect width="9" height="9"/></svg>',
        ),
        headers: { 'content-type': 'image/svg+xml', 'x-csrf-token': api.csrf },
      });
      expect(res.status()).toBe(201);
      return res.json();
    })();

    await page.goto(`/api/angels/${evil.id}/images/${evil.images[0]!.id}`);
    await page.waitForTimeout(300);
    expect(
      await page.evaluate(() => (window as unknown as { pwned?: number }).pwned),
    ).toBeUndefined();
  });

  test('tekst przypominający CSS i HTML jest pokazywany dosłownie i niczego nie wstrzykuje', async ({
    page,
  }) => {
    await api.create({ height: 5, color: 'red;background:url(x)', material: 'a' });
    await api.create({ height: 6, color: '<b>x</b>', material: 'b' });
    await page.goto('/');
    await waitForCards(page, 8);

    const [css, html] = (await cards(page).all()).slice(-2) as [
      ReturnType<typeof cards>,
      ReturnType<typeof cards>,
    ];
    await expect(css!.getByText('red;background:url(x)')).toBeVisible();
    await expect(css!.locator('.swatch')).toHaveCount(0);
    await expect(html!.getByText('<b>x</b>')).toBeVisible();
    await expect(html!.locator('b')).toHaveCount(0);
    expect(
      await page.evaluate(() =>
        [...document.querySelectorAll('[style]')].some((e) =>
          /url\(/.test(e.getAttribute('style') ?? ''),
        ),
      ),
    ).toBe(false);
  });

  test('strona nie łamie własnej polityki CSP (brak błędów w konsoli)', async ({ page }) => {
    const problems: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' || /Content Security Policy/i.test(msg.text())) {
        problems.push(msg.text());
      }
    });
    page.on('pageerror', (err) => problems.push(err.message));
    await page.goto('/');
    await loginAndWait(page);
    await cardPhoto(cards(page).first()).click();
    await expect(viewer(page)).toBeVisible();
    await page.keyboard.press('Escape');
    expect(problems).toEqual([]);

    const csp = (await page.request.get('/')).headers()['content-security-policy'];
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("style-src 'self'");
  });
});

test.describe('układ 360 px', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  test('bez poziomego przewijania, tytuł łamie się między słowami, podgląd mieści się w szerokości', async ({
    page,
  }) => {
    await page.goto('/');
    await waitForCards(page, 6);
    await page.waitForTimeout(1500);

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    const brokenWords = await page.evaluate(
      () =>
        [...document.querySelectorAll<HTMLElement>('h1 [class*="word"]')].filter(
          (word) =>
            new Set([...word.children].map((letter) => (letter as HTMLElement).offsetTop)).size > 1,
        ).length,
    );
    expect(brokenWords).toBe(0);

    const first = cardPhoto(cards(page).first());
    await first.scrollIntoViewIfNeeded();
    await first.tap();
    await expect(viewer(page)).toBeVisible();
    await page.waitForTimeout(800);

    const layout = await page.evaluate(() => {
      const photo = document.querySelector('[data-testid="viewer-photo"]')!.getBoundingClientRect();
      const panel = document.querySelector('dialog[open] aside')!.getBoundingClientRect();
      const tops = [...document.querySelectorAll('dialog[open] aside dd')]
        .filter((d) => d.getClientRects().length)
        .map((d) => Math.round(d.getBoundingClientRect().top));
      const layoutEl = document.querySelector('dialog[open] [data-layout]')!;
      return {
        panelBelow: panel.top >= photo.bottom - 1,
        oneRow: new Set(tops).size === 1,
        fits: layoutEl.scrollWidth <= window.innerWidth,
      };
    });
    expect(layout).toEqual({ panelBelow: true, oneRow: true, fits: true });
  });
});

test.describe('ograniczony ruch', () => {
  test.use({ reducedMotion: 'reduce' });

  test('tło i animacje są wyłączone, a funkcje działają', async ({ page }) => {
    await page.goto('/');
    await waitForCards(page, 6);
    await page.waitForTimeout(500);

    await expect(page.locator('#sky')).toBeHidden();
    await expect(page.locator('.aurora')).toBeHidden();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    for (const card of await cards(page).all()) await expect(card).toHaveCSS('opacity', '1');
    await expect(page.locator('h1 [class*="ch"]').first()).toHaveCSS('opacity', '1');

    // podgląd i obrót działają
    await cardPhoto(cards(page).first()).click();
    await expect(viewer(page)).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(viewer(page).getByText('Widok 2 / 3')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(viewer(page)).toBeHidden();

    // wyszukiwanie działa od razu, bez zanikania
    await page.locator('#find-min').fill('190');
    await expect(page.locator('#gallery article:not([hidden])')).toHaveCount(1);
  });
});

test('zdjęcia po odświeżeniu pochodzą z pamięci podręcznej przeglądarki', async ({ page }) => {
  await page.goto('/');
  await waitForCards(page, 6);
  await page.waitForTimeout(1200);
  await page.reload();
  await waitForCards(page, 6);
  await page.waitForTimeout(1500);
  const sizes = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .filter((entry) => entry.name.includes('/images/'))
      .map((entry) => (entry as PerformanceResourceTiming).transferSize),
  );
  expect(sizes.length).toBeGreaterThan(0);
  expect(sizes.every((size) => size === 0)).toBe(true);
});
