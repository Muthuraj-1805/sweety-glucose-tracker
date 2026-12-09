import { expect, it } from 'vitest';
import { today } from './api.js';
import { validateReading } from './validation.js';
it.each([
  ['2026-12-09T18:29:59Z', '2026-12-09'], ['2026-12-09T18:30:00Z', '2026-12-10'],
  ['2026-12-31T18:30:00Z', '2027-01-01'], ['2024-02-29T18:30:00Z', '2024-03-01'],
])('uses the India calendar at %s', (instant, expected) => expect(today(new Date(instant))).toBe(expected));
it('rejects year zero and malformed slots without throwing', () => {
  expect(validateReading({ value: '100', date: '0000-01-01', slot: 'morning' })).toBe('Please enter a valid date.');
  expect(validateReading({ value: '100', date: '2025-01-01', slot: {} })).toBe('Please select a valid time slot.');
});
