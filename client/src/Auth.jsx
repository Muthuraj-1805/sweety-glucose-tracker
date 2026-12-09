import { useState } from 'react';
import { api } from './api.js';
export function Brand() { return <a className="brand" href="/" aria-label="Sweety home"><span className="brand-icon">s</span>sweety<span className="brand-dot">.</span></a>; }
export default function Auth({ onLogin }) {
  const [register, setRegister] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setError(''); setBusy(true);
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try { const result = await api(`/auth/${register ? 'register' : 'login'}`, { method: 'POST', body: JSON.stringify(form) }); onLogin(result.user); }
    catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  return <div className="auth-page">
    <section className="auth-story"><Brand /><div><p className="eyebrow">YOUR EVERYDAY GLUCOSE JOURNAL</p><h1>A little clarity.<br/>Every day.</h1><p>Keep your readings in one place. Find the patterns.<br/>Make room for the rest of life.</p><div className="decorative-chart" aria-hidden="true"><span>SMALL STEPS, BIG PICTURE</span><svg viewBox="0 0 400 130"><path d="M0 90 C30 90 30 40 60 50 S100 120 135 75 S180 20 210 55 S255 100 290 50 S350 65 400 20"/></svg><small>Your numbers have a story.</small></div></div><small>Made for your daily rhythm.</small></section>
    <main className="auth-main"><div className="auth-card"><p className="eyebrow">WELCOME TO SWEETY</p><h2>{register ? 'Start your journal' : 'Good to see you.'}</h2><p>{register ? 'A fresh page for your daily readings.' : 'Sign in and pick up where you left off.'}</p><form onSubmit={submit}>
      {register && <label>Your name<input name="name" autoComplete="name" required maxLength={100}/></label>}
      <label>Email address<input name="email" type="email" autoComplete="email" required placeholder="you@example.com"/></label><label>Password<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} required minLength={10} maxLength={72} placeholder="At least 10 characters"/></label>
      {error && <p role="alert" className="error">{error}</p>}<button className="primary wide" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}<span>↗</span></button>
    </form><p className="auth-switch">{register ? 'Already have an account?' : 'New around here?'} <button className="text-button" onClick={() => { setRegister(!register); setError(''); }}>{register ? 'Sign in' : 'Create an account'}</button></p><p className="privacy-note">Your journal is private. Your assigned doctor can view reports.</p></div></main>
  </div>;
}
