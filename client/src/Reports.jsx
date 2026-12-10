import { useEffect, useRef, useState } from 'react';
import { motion as Motion, useReducedMotion } from 'motion/react';
import { Activity, ArrowDownLeft, ArrowUpRight, Layers, Sunrise, Coffee, Sun, Moon, Plus, Pencil, Check, ChartNoAxesCombined } from 'lucide-react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { slots, formatDate } from './api.js';
import { ProgressRing } from './UI.jsx';
export const reportTypes = { daily: 'Daily', 'month-to-date': 'Month to date', monthly: 'Previous month' };
export function AnimatedNumber({ value, decimals = 0 }) {
  const [display, setDisplay] = useState(value);
  const previous = useRef(value);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (value == null || reduced) { setDisplay(value); previous.current = value; return; }
    const from = previous.current ?? 0;
    previous.current = value;
    let frame, start;
    const tick = time => { start ??= time; const progress = Math.min((time - start) / 550, 1); setDisplay(from + (value - from) * (1 - (1 - progress) ** 3)); if (progress < 1) frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, [value, reduced]);
  return <><span className="sr-only">{value == null ? '—' : value.toFixed(decimals)}</span><span aria-hidden="true">{display == null || value == null ? '—' : display.toFixed(decimals)}</span></>;
}
export function Stats({ report, loading }) {
  return <section className="stats" aria-label="Report summary">{[
    ['Average glucose', report?.average, 'mg/dl', Activity, 'teal', 'Your period in perspective', 1],
    ['Lowest reading', report?.minimum, 'mg/dl', ArrowDownLeft, 'blue', 'The lowest recorded value', 0],
    ['Highest reading', report?.maximum, 'mg/dl', ArrowUpRight, 'amber', 'The highest recorded value', 0],
    ['Readings logged', report?.count, 'this period', Layers, 'violet', 'Every entry adds clarity', 0],
  ].map(([label, value, unit, Icon, color, caption, decimals], i) => <Motion.article className={`stat stat-${color}`} key={label} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * .055, duration: .3 }}>
    <div className="stat-top"><span>{label}</span><span className="stat-icon"><Icon size={20} aria-hidden="true"/></span></div><p>{loading ? <span className="skeleton number-skeleton"/> : <><span className="stat-number"><AnimatedNumber value={value} decimals={decimals}/></span> <small>{unit}</small></>}</p><div className="stat-caption"><span className="mini-line"/>{caption}</div>
  </Motion.article>)}</section>;
}
function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return <div className="chart-tooltip"><strong>{formatDate(label)}</strong>{payload.map(item => <p key={item.dataKey}><span style={{ background: item.color }}/>{item.name}<b>{item.value} mg/dl</b></p>)}</div>;
}
export function GlucoseChart({ report, loading }) {
  const reduced = useReducedMotion();
  const byDay = new Map();
  for (const reading of report?.readings ?? []) {
    if (!byDay.has(reading.date)) byDay.set(reading.date, { date: reading.date });
    byDay.get(reading.date)[reading.slot] = reading.value;
  }
  const data = [...byDay.values()];
  const end = report && formatDate(new Date(new Date(`${report.endExclusive}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10));
  return <section className="panel trend-panel" id="trends"><div className="panel-heading"><div><p className="eyebrow">THE BIGGER PICTURE</p><h2>Previous month at a glance</h2><p>{report ? `${formatDate(report.start)} – ${end}` : 'Your monthly glucose chart'}</p></div><span className="legend"><Activity size={14}/>Glucose · mg/dl</span></div>
    {loading ? <div className="empty-chart" role="status"><div className="skeleton chart-skeleton"/><span>Loading chart…</span></div> : !report ? <div className="empty-chart">Chart unavailable. Please try again.</div> : !data.length ? <div className="empty-chart"><span className="empty-icon"><ChartNoAxesCombined size={28}/></span>No readings in the previous month.<small>Your next reading starts the picture.</small></div> : <div className="recharts-container" role="img" aria-label="Previous month glucose readings by date and time slot">
      <ResponsiveContainer width="100%" height={260}><LineChart data={data} margin={{ top: 14, right: 25, left: 0, bottom: 8 }}><CartesianGrid strokeDasharray="3 6" vertical={false} stroke="var(--line)"/><XAxis dataKey="date" tickFormatter={date => date.slice(8)} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24}/><YAxis domain={['auto', 'auto']} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={46}/><Tooltip content={<ChartTooltip/>} cursor={{ stroke: 'var(--muted)', strokeDasharray: '4 4' }}/><Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, paddingTop: 14 }}/>{Object.entries(slots).map(([key, label], i) => <Line key={key} type="monotone" dataKey={key} name={label} stroke={['var(--chart-teal)', 'var(--chart-blue)', 'var(--chart-amber)', 'var(--chart-violet)'][i]} strokeWidth={2.4} dot={false} activeDot={{ r: 5, strokeWidth: 3, stroke: 'var(--surface)' }} connectNulls={false} isAnimationActive={!reduced} animationDuration={500}/>)}</LineChart></ResponsiveContainer>
    </div>}
  </section>;
}
const slotIcons = { morning: Sunrise, after_breakfast: Coffee, after_lunch: Sun, after_dinner: Moon };
export function DailyReadings({ report, loading, onAdd, onEdit, readOnly = false, selectedDate }) {
  if (!report && !loading) return <section className="panel daily-panel"><p className="empty-table">Daily readings could not be loaded.</p></section>;
  return <section className="panel daily-panel"><div className="panel-heading"><div><p className="eyebrow">YOUR DAILY RHYTHM</p><h2>Daily readings</h2><p>Four small moments. One clearer picture.</p></div><div className="daily-completion"><span>{report?.count ?? 0} / 4 recorded</span><ProgressRing count={report?.count ?? 0} small/></div></div><div className="daily-slots">{Object.entries(slots).map(([slot, label], i) => {
    const reading = report?.readings?.find(item => item.slot === slot);
    const Icon = slotIcons[slot];
    return <Motion.article className={`slot-card slot-${i} ${reading ? 'completed' : ''}`} key={slot} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .25, delay: i * .05 }}>
      <div className="slot-top"><span className="slot-illustration"><Icon size={29} strokeWidth={1.5}/></span><span className={`slot-status ${reading ? 'done' : ''}`}>{reading ? <><Check size={11}/>Recorded</> : 'Not recorded'}</span></div>
      <h3>{label}</h3><strong>{loading ? <span className="skeleton number-skeleton"/> : reading?.value ?? '—'} <small>mg/dl</small></strong><p>{reading?.notes || (reading ? 'A moment, made note of.' : 'Ready when you are.')}</p>
      {!readOnly && <button className="slot-action" disabled={loading} onClick={() => reading ? onEdit?.(reading) : onAdd?.({ date: selectedDate, slot })}>{reading ? <><Pencil size={13}/>Edit reading</> : <><Plus size={14}/>Add to journal</>}</button>}
    </Motion.article>;
  })}</div></section>;
}
