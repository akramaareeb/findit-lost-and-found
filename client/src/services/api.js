import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  withCredentials: true,
});
function csrfToken() {
  return document.cookie
    .split('; ')
    .find((row) => row.startsWith('csrf_token='))
    ?.split('=')[1];
}
api.interceptors.request.use((config) => {
  const token = csrfToken();
  if (token && ['post', 'put', 'patch', 'delete'].includes(config.method?.toLowerCase())) {
    config.headers['x-csrf-token'] = decodeURIComponent(token);
  }
  return config;
});
let refreshing = null;
async function refreshSession() {
  const run = () => api.post('/auth/refresh');
  if (navigator.locks?.request) {
    return navigator.locks.request('findit-session-refresh', run);
  }
  return run();
}
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const authEndpoint =
      original?.url?.includes('/auth/login') ||
      original?.url?.includes('/auth/register') ||
      original?.url?.includes('/auth/refresh');
    if (error.response?.status === 401 && original && !original._retry && !authEndpoint) {
      original._retry = true;
      try {
        refreshing ||= refreshSession();
        await refreshing;
        return api(original);
      } catch (refreshError) {
        if (refreshError?.response?.status === 409) {
          await new Promise((resolve) => setTimeout(resolve, 600));
          return api(original);
        }
      } finally {
        refreshing = null;
      }
    }
    return Promise.reject(error);
  },
);
export function apiError(error, fallback = 'Something went wrong. Please try again.') {
  const data = error?.response?.data;
  const detail = Array.isArray(data?.details) ? data.details[0] : null;
  if (detail?.message) {
    const field = detail.field && detail.field !== 'request' ? `${detail.field}: ` : '';
    return `${field}${detail.message}`;
  }
  return data?.message || fallback;
}
export function imageUrl(url) {
  if (!url) return '';
  if (url.startsWith('http')) return url;
  const socketUrl = import.meta.env.VITE_SOCKET_URL;
  return socketUrl && import.meta.env.PROD ? `${socketUrl}${url}` : url;
}
export default api;
