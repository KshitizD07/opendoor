import { tokenStore } from './auth.js';

const BASE = import.meta.env?.VITE_API_URL ?? '';

let _refreshing = false;
let _queue = [];

function enqueueRefresh(resolve, reject) {
  _queue.push({ resolve, reject });
}

function drainQueue(newToken, err) {
  _queue.forEach(({ resolve, reject }) => (err ? reject(err) : resolve(newToken)));
  _queue = [];
}

async function silentRefresh() {
  if (_refreshing) {
    return new Promise((resolve, reject) => enqueueRefresh(resolve, reject));
  }

  _refreshing = true;
  try {
    const res = await fetch(`${BASE}/api/v1/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!res.ok) throw new Error('REFRESH_FAILED');
    const { data } = await res.json();
    tokenStore.set(data.accessToken);
    drainQueue(data.accessToken, null);
    return data.accessToken;
  } catch (err) {
    tokenStore.clear();
    drainQueue(null, err);
    throw err;
  } finally {
    _refreshing = false;
  }
}

async function request(method, path, body, opts = {}) {
  const token = tokenStore.get();

  const res = await fetch(`${BASE}${path}`, {
    method,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...opts.headers,
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });

  if (res.status === 401 && !opts._retry && !opts.skipRefresh) {
    try {
      const newToken = await silentRefresh();
      return request(method, path, body, {
        ...opts,
        _retry: true,
        headers: { Authorization: `Bearer ${newToken}` },
      });
    } catch {
      const err = new Error('SESSION_EXPIRED');
      err.status = 401;
      throw err;
    }
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.message ?? `Request failed with status ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  get:    (path, opts)       => request('GET',    path, undefined, opts),
  post:   (path, body, opts) => request('POST',   path, body,      opts),
  put:    (path, body, opts) => request('PUT',    path, body,      opts),
  patch:  (path, body, opts) => request('PATCH',  path, body,      opts),
  delete: (path, opts)       => request('DELETE', path, undefined, opts),
};
