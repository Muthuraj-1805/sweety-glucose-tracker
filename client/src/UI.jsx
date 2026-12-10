import { useEffect, useRef, useState } from 'react';
import { Moon, Sun, X, LogOut, LoaderCircle, ShieldCheck } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { api } from './api.js';

export function initialTheme() {
  try { const saved = localStorage.getItem('sweety-theme'); if (saved === 'dark' || saved === 'light') return saved; } catch { /* Private browsing can disable storage. */ }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
export function ThemeToggle() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || initialTheme());
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-color-scheme: dark)');
    const sync = event => { try { const saved = localStorage.getItem('sweety-theme'); if (saved === 'dark' || saved === 'light') return; } catch { /* Use system preference. */ } setTheme(event.matches ? 'dark' : 'light'); };
    query?.addEventListener('change', sync);
    return () => query?.removeEventListener('change', sync);
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  function toggle() { const next = theme === 'light' ? 'dark' : 'light'; setTheme(next); try { localStorage.setItem('sweety-theme', next); } catch { /* Theme still works without persistence. */ } }
  return <button className="icon-button theme-toggle" onClick={toggle} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`} title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}>{theme === 'light' ? <Moon size={18}/> : <Sun size={18}/>}</button>;
}

export function Modal({ children, titleId, descriptionId, onClose, busy = false, className = '', initialFocusSelector }) {
  const dialog = useRef(null);
  const timer = useRef(null);
  const [closing, setClosing] = useState(false);
  const reduced = useReducedMotion();
  const closingRef = useRef(false);
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current.showModal();
    if (initialFocusSelector) dialog.current.querySelector(initialFocusSelector)?.focus();
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      clearTimeout(timer.current);
      document.body.style.overflow = oldOverflow;
      if (previous?.isConnected) previous.focus();
      else { const menu = document.querySelector('[aria-label="Open navigation"]'); if (menu?.getClientRects().length) menu.focus(); else document.querySelector('[aria-label="Add reading"]')?.focus(); }
    };
  }, [initialFocusSelector]);
  function close() {
    if (busy || closingRef.current) return;
    closingRef.current = true; setClosing(true);
    if (reduced) onClose(); else timer.current = setTimeout(onClose, 160);
  }
  function keys(event) {
    if (event.key !== 'Tab') return;
    const elements = [...dialog.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]')];
    if (!elements.length) { event.preventDefault(); return; }
    const first = elements[0], last = elements.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  return <dialog ref={dialog} inert={closing} className={`${className} ${closing ? 'closing' : ''}`} aria-labelledby={titleId} aria-describedby={descriptionId} aria-busy={busy} onKeyDown={keys} onCancel={event => { event.preventDefault(); close(); }}>
    {typeof children === 'function' ? children(close, closing) : children}
  </dialog>;
}

export function SignOutDialog({ onClose, onSignedOut }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  async function confirm() {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try { await api('/auth/logout', { method: 'POST' }); onSignedOut(); }
    catch (error) { setError(error.message); pending.current = false; setBusy(false); }
  }
  return <Modal titleId="logout-title" descriptionId="logout-description" onClose={onClose} busy={busy} className="confirmation-dialog">{(close, closing) => <>
    <div className="confirmation-icon"><LogOut size={28}/></div>
    <p className="eyebrow">UNTIL NEXT TIME</p><h2 id="logout-title">Signing out?</h2>
    <p id="logout-description">Are you sure you want to sign out of Sweety? Your saved glucose readings will remain safe.</p>
    <div className="safe-note"><ShieldCheck size={16}/>Your journal stays private and secure.</div>
    {error && <p role="alert" className="error">{error}</p>}
    <div className="form-actions"><button className="secondary" onClick={close} disabled={busy || closing}>Stay logged in</button><button className="primary" onClick={confirm} disabled={busy || closing}>{busy ? <><LoaderCircle className="spin" size={16}/>Signing out…</> : <>Yes, sign out<LogOut size={16}/></>}</button></div>
  </>}</Modal>;
}

export function CloseButton({ onClick, disabled }) { return <button type="button" className="icon-button" aria-label="Close form" onClick={onClick} disabled={disabled}><X size={20}/></button>; }

export function ProgressRing({ count = 0, small = false }) {
  const complete = Math.min(4, Math.max(0, count));
  return <div className={`progress-ring ${small ? 'small' : ''}`} role="img" aria-label={`${complete} of 4 daily slots recorded`}><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42"/><circle className="progress-value" cx="50" cy="50" r="42" strokeDasharray="263.894" strokeDashoffset={263.894 * (1 - complete / 4)}/></svg><span><strong>{complete}<small>/4</small></strong>{!small && <em>recorded</em>}</span></div>;
}
