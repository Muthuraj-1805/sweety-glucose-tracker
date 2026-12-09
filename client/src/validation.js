import { slots, today } from './api.js';
export function validateReading(data, existing = [], id = null) {
  if (data.value === '' || data.value === undefined || data.value === null) return 'Please enter a glucose value.';
  const value = Number(data.value);
  if (!/^\d+$/.test(String(data.value)) || !Number.isInteger(value) || value < 40 || value > 600) return 'Value must be between 40 and 600 mg/dl.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date ?? '') || data.date.startsWith('0000-') || Number.isNaN(Date.parse(`${data.date}T00:00:00Z`)) || new Date(`${data.date}T00:00:00Z`).toISOString().slice(0,10) !== data.date) return 'Please enter a valid date.';
  if (data.date > today()) return 'Date cannot be in the future.';
  if (typeof data.slot !== 'string' || !Object.hasOwn(slots, data.slot)) return 'Please select a valid time slot.';
  const others = existing.filter(item => item.id !== id && item.date === data.date);
  if (others.length >= 4) return 'You can add only 4 readings per day.';
  if (others.some(item => item.slot === data.slot)) return `You already have ${data.slot === 'morning' ? 'a' : 'an'} ${slots[data.slot]} reading for this date.`;
  if (data.notes?.length > 500) return 'Notes must be at most 500 characters.';
  return '';
}
