import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true, // send httpOnly auth cookies
});

// Auth endpoints that must never trigger a silent refresh (avoids loops and masks real login errors).
const SKIP_REFRESH = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

let refreshPromise = null;

// Several requests can fail at once when the access token expires; share one refresh call between them.
function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = api
      .post('/auth/refresh')
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error;
    const url = config?.url || '';

    const canRefresh =
      response?.status === 401 && !config._retried && !SKIP_REFRESH.some((p) => url.includes(p));

    if (!canRefresh) return Promise.reject(error);

    config._retried = true;
    try {
      await refreshSession();
      return api(config);
    } catch (refreshError) {
      window.dispatchEvent(new Event('auth:expired'));
      return Promise.reject(refreshError);
    }
  }
);

/** Pulls a readable message and per-field errors out of an API error. */
export function parseApiError(error) {
  const data = error?.response?.data;
  if (data) {
    return { message: data.message || 'Something went wrong', code: data.code, fields: data.errors || [] };
  }
  if (error?.code === 'ERR_NETWORK') {
    return { message: 'Cannot reach the server. Check your connection and try again.', fields: [] };
  }
  return { message: 'Something went wrong. Try again.', fields: [] };
}

export default api;
