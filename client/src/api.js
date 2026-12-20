// Tiny API client. Every call sends the JWT and turns error responses into thrown Errors
// carrying the server's message and code (e.g. SELF_APPROVAL), so pages can show them directly.

const TOKEN_KEY = 'pac.token';

export const tokenStore = {
  get() {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  set(token) {
    try { token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY); } catch { /* private mode */ }
  },
};

export class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let onUnauthorized = () => {};
export function setUnauthorizedHandler(fn) { onUnauthorized = fn; }

async function request(method, path, body) {
  const headers = {};
  const token = tokenStore.get();
  if (token) headers.authorization = `Bearer ${token}`;
  let payload = body;
  if (body && !(body instanceof FormData)) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(path, { method, headers, body: payload });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.', 'NETWORK');
  }

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : null;
  if (!res.ok) {
    if (res.status === 401 && path !== '/api/auth/login') onUnauthorized();
    throw new ApiError(res.status, data?.error ?? `Request failed (${res.status})`, data?.code);
  }
  return data;
}

export const api = {
  login: (email, password) => request('POST', '/api/auth/login', { email, password }),
  me: () => request('GET', '/api/auth/me'),
  team: () => request('GET', '/api/auth/team'),
  products: () => request('GET', '/api/products'),
  artworks: (params = {}) => request('GET', `/api/artworks?${new URLSearchParams(params)}`),
  artwork: (id) => request('GET', `/api/artworks/${id}`),
  createArtwork: (form) => request('POST', '/api/artworks', form),
  addVersion: (id, form) => request('POST', `/api/artworks/${id}/versions`, form),
  decide: (versionId, decision, comment) => request('POST', `/api/versions/${versionId}/decisions`, { decision, comment }),
  recheck: (versionId) => request('POST', `/api/versions/${versionId}/recheck`),
  artworkAudit: (id) => request('GET', `/api/artworks/${id}/audit`),
  audit: (limit = 200) => request('GET', `/api/audit?limit=${limit}`),
  verifyAudit: () => request('GET', '/api/audit/verify'),
};

/** Download the CSV check report (needs the auth header, so it can't be a plain link). */
export async function downloadReport(artworkId, versionNumber, filename) {
  const res = await fetch(`/api/artworks/${artworkId}/report.csv?version=${versionNumber}`, {
    headers: { authorization: `Bearer ${tokenStore.get()}` },
  });
  if (!res.ok) throw new ApiError(res.status, 'Could not download the report');
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
