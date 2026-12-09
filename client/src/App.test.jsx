import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import App from './App.jsx';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('shows authentication errors accessibly and supports registration mode', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({ error: 'Invalid email or password' }) }));
  render(<App/>);
  await screen.findByRole('heading', { name: 'Good to see you.' });
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'alice@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong-password' } });
  fireEvent.submit(screen.getByRole('button', { name: /Sign in/ }).closest('form'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  fireEvent.click(screen.getByRole('button', { name: 'Create an account' }));
  await waitFor(() => expect(screen.getByLabelText('Your name')).toBeInTheDocument());
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
