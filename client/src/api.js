const KEY = 'pm_token';
export const getToken = () => localStorage.getItem(KEY);
export const setToken = (t) => localStorage.setItem(KEY, t);
export const clearToken = () => localStorage.removeItem(KEY);

const AUTH_ERRORS = ['Authentication required', 'Invalid or expired token', 'User no longer active'];

export async function api(path, { method = 'GET', body } = {}) {
  const token = getToken();
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Session expired -> back to login (a wrong pickup code is also a 401, so match the message)
    if (res.status === 401 && token && AUTH_ERRORS.includes(data.message)) {
      clearToken();
      window.location.assign('/login');
    }
    throw new Error(data.message || `Request failed (${res.status})`);
  }
  return data;
}
