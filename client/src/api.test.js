import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, formatDate } from './api.js';
afterEach(() => vi.unstubAllGlobals());
it('turns proxy/network failures into useful messages and preserves cancellation', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
  await expect(api('/readings')).rejects.toThrow('Unable to connect to Sweety');
  const abort = new DOMException('Cancelled', 'AbortError');
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(abort));
  await expect(api('/readings')).rejects.toBe(abort);
});
it('handles an HTML proxy error without exposing JSON parser internals', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 502, json: async () => { throw new SyntaxError('Unexpected token'); } }));
  await expect(api('/readings')).rejects.toMatchObject({ status: 502, message: 'The server could not complete this request. Please try again.' });
});
describe('API client', () => {
  it('sends same-origin credentials and parses JSON', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ user: { name: 'Alice' } }) });
    vi.stubGlobal('fetch', fetch);
    expect((await api('/auth/me')).user.name).toBe('Alice');
    expect(fetch).toHaveBeenCalledWith('/api/auth/me', expect.objectContaining({ credentials: 'same-origin' }));
  });
  it('handles a successful deletion without attempting to parse JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 204 }));
    expect(await api('/readings/id', { method: 'DELETE' })).toBeNull();
  });
  it('surfaces server field validation and unauthorized status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({ details: [{ field: 'value', message: 'Too small' }] }) }));
    await expect(api('/readings')).rejects.toThrow('value: Too small');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({ error: 'Please sign in' }) }));
    await expect(api('/auth/me')).rejects.toMatchObject({ status: 401 });
  });
});
it('formats date-only readings without shifting the calendar date', () => {
  expect(formatDate('2025-01-15')).toContain('15');
  expect(formatDate('2025-01-15')).toContain('2025');
});
