// Small helpers for the integration tests: an HTTP client that keeps cookies, like a browser would.

export class Client {
  constructor(base) {
    this.base = base;
    this.cookies = new Map();
  }

  /** A second "browser" that starts with specific cookies (used to replay an old refresh token). */
  withCookies(entries) {
    const copy = new Client(this.base);
    for (const [k, v] of Object.entries(entries)) copy.cookies.set(k, v);
    return copy;
  }

  async request(method, path, body) {
    const headers = { 'content-type': 'application/json' };
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');

    const res = await fetch(this.base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });

    for (const header of res.headers.getSetCookie()) {
      const [pair] = header.split(';');
      const index = pair.indexOf('=');
      const name = pair.slice(0, index);
      const value = pair.slice(index + 1);
      if (value === '' || /expires=thu, 01 jan 1970/i.test(header)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }

    const json = await res.json().catch(() => null);
    return { status: res.status, body: json, data: json?.data, headers: res.headers };
  }

  /** Sends multipart/form-data (file uploads). The browser-style boundary header is set by fetch itself. */
  async form(path, formData, method = 'POST') {
    const headers = {};
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(this.base + path, { method, headers, body: formData });
    const json = await res.json().catch(() => null);
    return { status: res.status, body: json, data: json?.data, headers: res.headers };
  }

  get = (path) => this.request('GET', path);
  post = (path, body = {}) => this.request('POST', path, body);
  patch = (path, body) => this.request('PATCH', path, body);
  delete = (path) => this.request('DELETE', path);
}

let counter = 0;
export const uniqueEmail = (prefix = 'user') => `${prefix}${Date.now()}${counter++}@example.com`;

export async function signUp(base, name = 'Test User') {
  const client = new Client(base);
  const email = uniqueEmail();
  const res = await client.post('/api/auth/register', { name, email, password: 'Password123' });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { client, email, user: res.data.user };
}

export const hoursFromNow = (h) => new Date(Date.now() + h * 3_600_000).toISOString();

/** Gives each test file its own database so files can run at the same time without wiping each other. */
export const dbUriFor = (uri, suffix) => uri.replace(/\/([^/?]+)(\?|$)/, `/$1_${suffix}$2`);
