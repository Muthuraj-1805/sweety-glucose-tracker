import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
const MeterScene = lazy(() => import('./MeterScene.jsx'));

export function StaticMeter() {
  return <div className="static-meter" data-testid="webgl-fallback"><svg viewBox="0 0 300 300" aria-hidden="true">
    <defs>
      <linearGradient id="meter-body" x1="0" x2="1" y2="1"><stop stopColor="#ffffff"/><stop offset="1" stopColor="#dce5e8"/></linearGradient>
      <linearGradient id="meter-edge" x2="1" y2="1"><stop stopColor="#B8860B"/><stop offset=".25" stopColor="#FFD700"/><stop offset=".48" stopColor="#FFF8B0"/><stop offset=".65" stopColor="#FFDF00"/><stop offset="1" stopColor="#C99700"/></linearGradient>
      <radialGradient id="meter-drop" cx=".3" cy=".25"><stop stopColor="#f4a3ae"/><stop offset="1" stopColor="#b93c52"/></radialGradient>
    </defs>
    <g transform="translate(68 32) rotate(12 80 110)">
      <rect x="4" y="7" width="160" height="230" rx="38" fill="#092c32" opacity=".2"/>
      <rect width="160" height="230" rx="38" fill="url(#meter-edge)"/>
      <rect x="6" y="6" width="148" height="218" rx="32" fill="url(#meter-body)"/>
      <rect x="16" y="37" width="128" height="101" rx="20" fill="url(#meter-edge)"/>
      <rect x="19" y="40" width="122" height="95" rx="18" fill="#193f43"/>
      <text x="80" y="66" fill="#FFF8B0" textAnchor="middle" fontSize="10" fontFamily="sans-serif" letterSpacing="2">SWEETY</text>
      <path d="M40 105h18l9-20 13 32 10-18h28" fill="none" stroke="#FFD700" strokeWidth="3"/>
      <circle cx="80" cy="173" r="20" fill="url(#meter-edge)"/>
      <path d="M80 163v20m-10-10h20" stroke="#14212b" strokeWidth="3" strokeLinecap="round"/>
      <rect x="66" y="222" width="28" height="43" rx="5" fill="#f5faf9"/><rect x="72" y="237" width="16" height="20" fill="#d7e0e5"/>
      <rect x="63" y="220" width="34" height="7" rx="2" fill="url(#meter-edge)"/>
    </g>
    <path d="M253 118c-5 10-19 27-19 39a19 19 0 0 0 38 0c0-12-14-29-19-39Z" fill="url(#meter-drop)"/>
  </svg></div>;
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
  return <div ref={ref} className={`healthcare-visual ${large ? 'large' : ''}`} data-motion={Boolean(visible && active && !reduced)} role="img" aria-label="Sculpted Sweety glucose meter and floating blood drop illustration">
    <div className="visual-orbit orbit-one"/><div className="visual-orbit orbit-two"/><div className="visual-floor"/>
    <VisualBoundary>{supported && seen ? <Suspense fallback={<StaticMeter/>}><MeterScene animate={Boolean(!reduced && active && visible)}/></Suspense> : <StaticMeter/>}</VisualBoundary>
    <div className="gold-particles" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} style={{ '--x': `${12 + i * 11}%`, '--y': `${16 + (i * 19) % 68}%`, '--duration': `${5 + i % 4}s`, '--delay': `${-i * .8}s` }}/>)}</div>
    <div className="visual-spark spark-one" aria-hidden="true">✦</div><div className="visual-spark spark-two" aria-hidden="true">✧</div>
    <span className="visual-label">A little care. Every day.</span>
  </div>;
}
