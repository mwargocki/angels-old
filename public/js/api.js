import { state } from './state.js';

const KNOWN_MESSAGES = {
  unsupported_type: 'Nieobsługiwany typ obrazu. Użyj PNG, JPEG, GIF, WebP lub SVG.',
  photo_limit: 'Anioł może mieć najwyżej 12 zdjęć.',
  last_photo: 'Anioł musi mieć co najmniej jedno zdjęcie.',
  invalid_credentials: 'Błędna nazwa użytkownika lub hasło.',
  rate_limited: 'Zbyt wiele prób. Spróbuj ponownie za kilka minut.',
};

export class ApiError extends Error {
  constructor(status, code) {
    super(code || `HTTP ${status}`);
    this.status = status;
    this.code = code || null;
  }
}

// What a visitor sees for a failed request: a known message, or a generic one without details.
export function messageFor(err) {
  if (err instanceof ApiError) {
    if (err.code && KNOWN_MESSAGES[err.code]) return KNOWN_MESSAGES[err.code];
    return `Coś poszło nie tak (HTTP ${err.status}). Sprawdź wartości i spróbuj ponownie.`;
  }
  return 'Coś poszło nie tak (błąd sieci). Sprawdź wartości i spróbuj ponownie.';
}

export const hooks = { onSessionLost: null };

async function request(method, url, { json, body, type } = {}) {
  const headers = {};
  if (state.csrf && method !== 'GET') headers['X-CSRF-Token'] = state.csrf;
  let payload = body;
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(json);
  } else if (body !== undefined) {
    headers['Content-Type'] = type || 'application/octet-stream';
  }

  let res;
  try {
    res = await fetch(url, { method, headers, body: payload, credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, 'network');
  }
  if (!res.ok) {
    let code = null;
    try {
      code = (await res.json()).error;
    } catch {
      // no JSON body: the status alone is reported
    }
    // A rejected change because the session is gone sends the visitor back to the login.
    if (res.status === 401 && url !== '/api/login') hooks.onSessionLost?.();
    throw new ApiError(res.status, code);
  }
  return res.status === 204 ? null : res.json();
}

export const imageUrl = (angelId, imageId) => `/api/angels/${angelId}/images/${imageId}`;

const fieldsQuery = ({ height, color, material, kind = '' }) => new URLSearchParams({ height, color, material, kind }).toString();

export const api = {
  session: () => request('GET', '/api/session'),
  login: (username, password) => request('POST', '/api/login', { json: { username, password } }),
  logout: () => request('POST', '/api/logout'),
  list: () => request('GET', '/api/angels'),
  create: (fields, file) => request('POST', `/api/angels?${fieldsQuery(fields)}`, { body: file, type: file.type }),
  update: (id, fields) => request('PUT', `/api/angels/${id}`, { json: fields }),
  remove: (id) => request('DELETE', `/api/angels/${id}`),
  addPhoto: (id, file) => request('POST', `/api/angels/${id}/images`, { body: file, type: file.type }),
  removePhoto: (id, imageId) => request('DELETE', `/api/angels/${id}/images/${imageId}`),
};
