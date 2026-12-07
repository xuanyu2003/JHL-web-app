// Admin source management API (backend /api/sources, admin only).
import { auth } from '../config/firebase';

const API_URL = import.meta.env.VITE_API_URL;

const getAuthHeaders = async () => {
  const token = await auth.currentUser?.getIdToken();
  return { Authorization: `Bearer ${token}` };
};

// Throws an Error carrying the HTTP status so view models can react to 409/413/422.
const request = async (path, options = {}) => {
  const response = await fetch(`${API_URL}/api/sources${path}`, {
    ...options,
    headers: { ...(await getAuthHeaders()), ...(options.headers || {}) },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(body?.error || 'Request failed');
    error.status = response.status;
    throw error;
  }
  return body;
};

export const getSourcesApi = () => request('');

export const getSourceApi = (id) => request(`/${encodeURIComponent(id)}`);

export const updateSourceApi = (id, payload) => request(`/${encodeURIComponent(id)}`, {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
});
