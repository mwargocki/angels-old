import { angelSchema } from '@angels/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, request, setCsrfToken, setUnauthorizedHandler } from './client';
import { fieldMessage, messageFor } from './messages';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const ID = '00000000-0000-4000-8000-000000000001';

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  setCsrfToken(null);
  setUnauthorizedHandler(null);
});
afterEach(() => vi.unstubAllGlobals());

describe('request', () => {
  it('dołącza token CSRF tylko do żądań zmieniających dane', async () => {
    setCsrfToken('tok');
    fetchMock.mockImplementation(() => Promise.resolve(json({})));
    await request('GET', '/api/angels');
    await request('POST', '/api/logout');
    const [, get] = fetchMock.mock.calls[0]!;
    const [, post] = fetchMock.mock.calls[1]!;
    expect(get.headers['X-CSRF-Token']).toBeUndefined();
    expect(post.headers['X-CSRF-Token']).toBe('tok');
  });

  it('wysyła JSON z odpowiednim nagłówkiem, a zdjęcie jako surowe ciało z jego typem', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json({})));
    await request('PUT', '/api/angels/x', { json: { a: 1 } });
    await request('POST', '/api/angels', { body: new Blob(['x'], { type: 'image/png' }) });
    const [, put] = fetchMock.mock.calls[0]!;
    const [, post] = fetchMock.mock.calls[1]!;
    expect(put.headers['Content-Type']).toBe('application/json');
    expect(put.body).toBe('{"a":1}');
    expect(post.headers['Content-Type']).toBe('image/png');
  });

  it('sprawdza odpowiedź ze schematem i odrzuca niezgodną', async () => {
    const angel = { id: ID, height: 20, color: 'a', material: 'b', kind: '', images: [{ id: ID }] };
    fetchMock.mockResolvedValueOnce(json(angel));
    await expect(request('GET', '/x', { schema: angelSchema })).resolves.toEqual(angel);

    fetchMock.mockResolvedValueOnce(json({ id: 'zly' }));
    await expect(request('GET', '/x', { schema: angelSchema })).rejects.toBeInstanceOf(ApiError);
  });

  it('204 nie ma ciała', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })));
    await expect(request('DELETE', '/api/angels/x')).resolves.toBeUndefined();
  });

  it('błąd HTTP niesie status i kod z odpowiedzi', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json({ error: 'photo_limit' }, 409)));
    const error = await request('POST', '/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'photo_limit' });
  });

  it('błąd sieci to ApiError ze statusem 0', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(request('GET', '/x')).rejects.toMatchObject({ status: 0, code: null });
  });

  it('401 wywołuje obsługę wygasłej sesji, ale nie przy samym logowaniu', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    fetchMock.mockImplementation(() => Promise.resolve(json({ error: 'unauthorized' }, 401)));
    await request('DELETE', '/api/angels/x').catch(() => {});
    expect(handler).toHaveBeenCalledTimes(1);
    await request('POST', '/api/login').catch(() => {});
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('komunikaty', () => {
  it('znane kody mają polski komunikat, reszta ogólny z numerem HTTP', () => {
    expect(messageFor(new ApiError(401, 'invalid_credentials'))).toBe(
      'Błędna nazwa użytkownika lub hasło.',
    );
    expect(messageFor(new ApiError(429, 'rate_limited'))).toMatch(/Zbyt wiele prób/);
    expect(messageFor(new ApiError(413, null))).toBe(
      'Coś poszło nie tak (HTTP 413). Sprawdź wartości i spróbuj ponownie.',
    );
    expect(messageFor(new ApiError(0, null))).toMatch(/błąd sieci/);
    expect(messageFor(new Error('x'))).toMatch(/błąd sieci/);
  });

  it('kody pól walidacji zamieniają się na komunikaty, a nieznany tekst zostaje', () => {
    expect(fieldMessage('invalid_height')).toMatch(/co najmniej 1/);
    expect(fieldMessage('invalid_color')).toMatch(/Uzupełnij/);
    expect(fieldMessage('Uzupełnij to pole.')).toBe('Uzupełnij to pole.');
    expect(fieldMessage(undefined)).toBeUndefined();
  });
});
