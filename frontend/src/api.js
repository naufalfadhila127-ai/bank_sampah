const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

export async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });
  if (response.status === 204) return null;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error || `Permintaan gagal (${response.status}).`);
  }
  return body;
}

export { API_URL };

export function getDashboardSummary() {
  return apiRequest('/dashboard/summary');
}

export function getMonthlyWaste() {
  return apiRequest('/dashboard/monthly');
}

export function getDistrictSummary() {
  return apiRequest('/dashboard/districts');
}

export function getRegions() {
  return apiRequest('/regions');
}

export function getBanks(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== '' && value !== null && value !== undefined) {
      params.set(key, String(value));
    }
  });
  const query = params.toString();
  return apiRequest(`/banks${query ? `?${query}` : ''}`);
}
