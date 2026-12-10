import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { initialTheme, SignOutDialog, ThemeToggle } from './UI.jsx';
beforeEach(() => { localStorage.clear(); delete document.documentElement.dataset.theme; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('opening and cancelling sign-out never calls the logout API', async () => {
  vi.stubGlobal('fetch', vi.fn());
  const close = vi.fn(), signedOut = vi.fn();
  render(<SignOutDialog onClose={close} onSignedOut={signedOut}/>);
  expect(screen.getByRole('heading', { name:'Signing out?' })).toBeInTheDocument();
  expect(screen.getByText('Are you sure you want to sign out of Sweety? Your saved glucose readings will remain safe.')).toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name:'Stay logged in' }));
  expect(screen.getByRole('button', { name:'Yes, sign out' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name:'Yes, sign out' }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(fetch).not.toHaveBeenCalled(); expect(signedOut).not.toHaveBeenCalled();
});
it('only confirmation logs out, disables repeat requests and blocks Escape during a request', async () => {
  let finish;
  vi.stubGlobal('fetch', vi.fn(() => new Promise(resolve => { finish = resolve; })));
  const close = vi.fn(), signedOut = vi.fn();
  render(<SignOutDialog onClose={close} onSignedOut={signedOut}/>);
  const confirm = screen.getByRole('button', { name:'Yes, sign out' });
  fireEvent.click(confirm); fireEvent.click(confirm);
  expect(fetch).toHaveBeenCalledOnce();
  expect(fetch.mock.calls[0][0]).toBe('/api/auth/logout');
  expect(fetch.mock.calls[0][1].method).toBe('POST');
  expect(screen.getByRole('button', { name:'Signing out…' })).toBeDisabled();
  expect(screen.getByRole('button', { name:'Stay logged in' })).toBeDisabled();
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable:true }));
  expect(close).not.toHaveBeenCalled();
  finish({ status:204, ok:true });
  await waitFor(() => expect(signedOut).toHaveBeenCalledOnce());
});
it('logout failure remains visible and permits retry without clearing authentication', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ status:503, ok:false, json:async () => ({ error:'Please try again shortly.' }) }).mockResolvedValueOnce({ status:204, ok:true }));
  const signedOut = vi.fn(); render(<SignOutDialog onClose={vi.fn()} onSignedOut={signedOut}/>);
  fireEvent.click(screen.getByRole('button', { name:'Yes, sign out' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Please try again shortly.');
  expect(signedOut).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name:'Yes, sign out' }));
  await waitFor(() => expect(signedOut).toHaveBeenCalledOnce());
});
it('Escape cancels sign-out without making a request', async () => {
  vi.stubGlobal('fetch', vi.fn()); const close = vi.fn();
  render(<SignOutDialog onClose={close} onSignedOut={vi.fn()}/>);
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable:true }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(fetch).not.toHaveBeenCalled();
});
it('theme preference persists and applies to the document', async () => {
  render(<ThemeToggle/>);
  fireEvent.click(screen.getByRole('button', { name:'Switch to dark theme' }));
  await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));
  expect(localStorage.getItem('sweety-theme')).toBe('dark');
  cleanup(); render(<ThemeToggle/>);
  expect(screen.getByRole('button', { name:'Switch to light theme' })).toBeInTheDocument();
});
it('uses system theme initially and ignores unsupported persisted values', () => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches:true })));
  expect(initialTheme()).toBe('dark');
  localStorage.setItem('sweety-theme', 'invalid'); expect(initialTheme()).toBe('dark');
  localStorage.setItem('sweety-theme', 'light'); expect(initialTheme()).toBe('light');
});
