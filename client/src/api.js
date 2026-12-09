export async function api(path, options = {}) {
  let response;
  try { response = await fetch(`/api${path}`, { credentials: 'same-origin', ...options, headers: { 'Content-Type': 'application/json', ...options.headers } }); }
  catch (error) { if (error.name === 'AbortError') throw error; throw new Error('Unable to connect to Sweety. Please try again.'); }
  if (response.status === 204) return null;
  let data;
  try { data = await response.json(); }
  catch { const error = new Error('The server could not complete this request. Please try again.'); error.status = response.ok ? 502 : response.status; throw error; }
  if (!response.ok) {
    const error = new Error(data.details?.map(item => `${item.field}: ${item.message}`).join('; ') || data.error || 'Request failed');
    error.status = response.status; throw error;
  }
  return data;
}
export const slots = { morning: 'Morning (fasting)', after_breakfast: 'After breakfast', after_lunch: 'After lunch', after_dinner: 'After dinner' };
export const APP_TIME_ZONE = 'Asia/Kolkata';
export const today = (now = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = name => parts.find(item => item.type === name).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
};
export const formatDate = value => new Date(`${value}T00:00:00Z`).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
