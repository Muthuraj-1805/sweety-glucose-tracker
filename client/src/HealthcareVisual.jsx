import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
const MeterScene = lazy(() => import('./MeterScene.jsx'));

export function StaticMeter() {
  return <div className="static-meter" data-testid="webgl-fallback"><svg viewBox="0 0 300 300" aria-hidden="true"><defs><linearGradient id="meter-body" x1="0" x2="1" y2="1"><stop stopColor="#ffffff"/><stop offset="1" stopColor="#b9d7d0"/></linearGradient><linearGradient id="meter-edge" x2="1" y2="1"><stop stopColor="#54d8bb"/><stop offset="1" stopColor="#137969"/></linearGradient></defs><g transform="translate(68 32) rotate(12 80 110)"><rect x="4" y="7" width="160" height="230" rx="38" fill="#092c32" opacity=".2"/><rect width="160" height="230" rx="38" fill="url(#meter-body)"/><rect x="19" y="40" width="122" height="95" rx="18" fill="#193f43"/><text x="80" y="66" fill="#c8f8e7" textAnchor="middle" fontSize="10" fontFamily="sans-serif" letterSpacing="2">SWEETY</text><path d="M40 105h18l9-20 13 32 10-18h28" fill="none" stroke="#9be6cc" strokeWidth="3"/><circle cx="80" cy="173" r="20" fill="url(#meter-edge)"/><path d="M80 163v20m-10-10h20" stroke="white" strokeWidth="3" strokeLinecap="round"/><rect x="66" y="222" width="28" height="43" rx="5" fill="#f5faf9"/><rect x="72" y="237" width="16" height="20" fill="#d7e8e2"/></g></svg></div>;
}
class VisualBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <StaticMeter/> : this.props.children; }
}
export default function HealthcareVisual({ large = false }) {
  const ref = useRef(null);
  const [supported, setSupported] = useState(false);
  const [visible, setVisible] = useState(false);
  const [seen, setSeen] = useState(false);
  const [active, setActive] = useState(!document.hidden);
  const reduced = useReducedMotion();
  useEffect(() => {
    let context;
    try { const canvas = document.createElement('canvas'); context = canvas.getContext('webgl2'); setSupported(Boolean(context)); context?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { setSupported(false); }
    const observer = new IntersectionObserver(([entry]) => { setVisible(entry.isIntersecting); if (entry.isIntersecting) setSeen(true); });
    observer.observe(ref.current);
    const change = () => setActive(!document.hidden);
    document.addEventListener('visibilitychange', change);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', change); };
  }, []);
  return <div ref={ref} className={`healthcare-visual ${large ? 'large' : ''}`} role="img" aria-label="Sculpted Sweety glucose meter and floating blood drop illustration">
    <div className="visual-orbit orbit-one"/><div className="visual-orbit orbit-two"/><div className="visual-floor"/>
    <VisualBoundary>{supported && seen ? <Suspense fallback={<StaticMeter/>}><MeterScene animate={Boolean(!reduced && active && visible)}/></Suspense> : <StaticMeter/>}</VisualBoundary>
    <div className="visual-spark spark-one">✦</div><div className="visual-spark spark-two">+</div>
    <span className="visual-label">A little care. Every day.</span>
  </div>;
}
