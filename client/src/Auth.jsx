import { useRef, useState } from 'react';
import { AnimatePresence, motion as Motion } from 'motion/react';
import { Activity, ArrowUpRight, Eye, EyeOff, LockKeyhole, LoaderCircle, ShieldCheck, Heart } from 'lucide-react';
import { api } from './api.js';
import HealthcareVisual from './HealthcareVisual.jsx';
import { ThemeToggle } from './UI.jsx';
export function Brand() { return <a className="brand" href="/" aria-label="Sweety home"><span className="brand-icon"><Activity size={23} strokeWidth={2.5}/></span>sweety<span className="brand-dot">.</span></a>; }
export default function Auth({ onLogin }) {
  const [register, setRegister] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  async function submit(event) {
    event.preventDefault(); if (pending.current) return;
    pending.current = true; setError(''); setBusy(true);
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try { const result = await api(`/auth/${register ? 'register' : 'login'}`, { method: 'POST', body: JSON.stringify(form) }); onLogin(result.user); }
    catch (error) { setError(error.message); } finally { pending.current = false; setBusy(false); }
  }
  return <div className="auth-page">
    <section className="auth-story"><Brand/><div className="auth-narrative"><span className="pill"><span className="live-dot"/>YOUR EVERYDAY GLUCOSE COMPANION</span><h1>A little clarity.<br/>A lot more <em>life.</em></h1><p>Your numbers are just one part of your story.<br/>Make space for the bigger picture.</p><HealthcareVisual large/><div className="auth-floating-note"><span className="note-icon"><Heart size={20}/></span><div><strong>Small steps. A meaningful habit.</strong><small>A calmer way to keep track.</small></div></div></div><div className="auth-story-footer"><ShieldCheck size={17}/><span>Private by design. Personal by nature.</span><span>01 — EVERY DAY COUNTS</span></div></section>
    <main className="auth-main"><div className="auth-top"><span>YOUR HEALTH, AT YOUR PACE</span><ThemeToggle/></div>
      <AnimatePresence mode="wait"><Motion.div key={register ? 'register' : 'login'} className="auth-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: .2 }}>
        <div className="auth-lock"><LockKeyhole size={23}/></div><p className="eyebrow">WELCOME TO YOUR SPACE</p><h2>{register ? 'Start your journal' : 'Good to see you.'}</h2><p>{register ? 'A fresh page for your daily readings.' : 'A moment for you. Sign in to your journal.'}</p>
        <form onSubmit={submit} aria-busy={busy}>
          {register && <label>Your name<input name="name" autoComplete="name" required maxLength={100} placeholder="How should we call you?" disabled={busy}/></label>}
          <label>Email address<input name="email" type="email" autoComplete="email" required placeholder="you@example.com" disabled={busy}/></label>
          <label htmlFor="auth-password">Password</label><div className="password-field"><input id="auth-password" name="password" type={visible ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} required minLength={10} maxLength={72} placeholder="At least 10 characters" disabled={busy}/><button type="button" className="icon-button" aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>
          {error && <p role="alert" className="error">{error}</p>}<button className="primary wide" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={18}/>Please wait…</> : <>{register ? 'Create account' : 'Sign in'}<ArrowUpRight size={19}/></>}</button>
        </form><p className="auth-switch">{register ? 'Already have an account?' : 'New around here?'} <button className="text-button" disabled={busy} onClick={() => { setRegister(!register); setVisible(false); setError(''); }}>{register ? 'Sign in' : 'Create an account'}</button></p><div className="privacy-note"><ShieldCheck size={15}/><span>Your journal is private. Your assigned doctor can view reports.</span></div>
      </Motion.div></AnimatePresence>
      <div className="auth-bottom"><span>Made for your daily rhythm.</span><span>SWEETY © {new Date().getFullYear()}</span></div>
    </main>
  </div>;
}
