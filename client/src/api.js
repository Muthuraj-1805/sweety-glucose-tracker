export async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, { credentials: 'same-origin', ...options, headers: { 'Content-Type': 'application/json', ...options.headers } });
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.details?.map(item => `${item.field}: ${item.message}`).join('; ') || data.error || 'Request failed');
    error.status = response.status; throw error;
  }
  return data;
}
export const slots = { morning: 'Morning (fasting)', after_breakfast: 'After breakfast', after_lunch: 'After lunch', after_dinner: 'After dinner' };
export const today = () => new Date().toISOString().slice(0, 10);
export const formatDate = value => new Date(`${value}T00:00:00Z`).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
