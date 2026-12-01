import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';
export const PUBLIC_SITE_URL = import.meta.env.VITE_PUBLIC_SITE_URL || 'https://kdrsoftwares.in';

function readCookie(name: string): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(new RegExp(`(^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[2]) : '';
}

export const panelApi = axios.create({
  baseURL: `${API_BASE_URL}/panel`,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

export const publicCmsApi = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

export async function ensureCsrfToken(): Promise<string> {
  let token = readCookie('csrftoken');
  if (!token) {
    const res = await panelApi.get<{ csrfToken: string }>('/auth/csrf/');
    token = res.data.csrfToken || readCookie('csrftoken');
  }
  return token;
}

panelApi.interceptors.request.use(async (config) => {
  const method = (config.method || 'get').toUpperCase();
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const token = readCookie('csrftoken') || (await ensureCsrfToken());
    if (token) {
      config.headers.set('X-CSRFToken', token);
    }
  }
  return config;
});

panelApi.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 || err.response?.status === 403) {
      window.dispatchEvent(new CustomEvent('kdr-panel:auth-error', { detail: { status: err.response.status } }));
    }
    return Promise.reject(err);
  }
);

