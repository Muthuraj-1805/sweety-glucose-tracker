import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { slots, formatDate } from './api.js';
export const reportTypes = { daily: 'Daily', 'month-to-date': 'Month to date', monthly: 'Previous month' };
export function Stats({ report, loading }) {
  return <section className="stats" aria-label="Report summary">{[
    ['Average glucose', report?.average === null || report?.average === undefined ? null : report.average.toFixed(1), 'mg/dl', '↗'],
    ['Lowest reading', report?.minimum, 'mg/dl', '↓'], ['Highest reading', report?.maximum, 'mg/dl', '↑'], ['Readings logged', report?.count, 'this period', '☷'],
  ].map(([label, value, unit, icon]) => <article className="stat" key={label}><div><span>{label}</span><span className="stat-icon" aria-hidden="true">{icon}</span></div><p>{loading ? '…' : value ?? '—'} <small>{unit}</small></p></article>)}</section>;
}
export function GlucoseChart({ report, loading }) {
  const byDay = new Map();
  for (const reading of report?.readings ?? []) {
    if (!byDay.has(reading.date)) byDay.set(reading.date, { date: reading.date });
    byDay.get(reading.date)[reading.slot] = reading.value;
  }
  const data = [...byDay.values()];
  return <section className="panel trend-panel"><div className="panel-heading"><div><h2>Previous month at a glance</h2><p>{report ? `${formatDate(report.start)} – ${formatDate(new Date(new Date(`${report.endExclusive}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0,10))}` : 'Your monthly glucose chart'}</p></div><span className="legend">Glucose · mg/dl</span></div>
    {loading ? <div className="empty-chart" role="status">Loading chart…</div> : !report ? <div className="empty-chart">Chart unavailable. Please try again.</div> : !data.length ? <div className="empty-chart">No readings in the previous month.<small>Your next reading starts the picture.</small></div> : <div className="recharts-container" role="img" aria-label="Previous month glucose readings by date and time slot">
      <ResponsiveContainer width="100%" height={250}><LineChart data={data} margin={{ top: 10, right: 25, left: 0, bottom: 10 }}><CartesianGrid strokeDasharray="3 6" vertical={false} stroke="#e4eeee"/><XAxis dataKey="date" tickFormatter={date => date.slice(8)} tick={{ fill: '#49665f', fontSize: 10 }} axisLine={false} tickLine={false}/><YAxis domain={['auto', 'auto']} tick={{ fill: '#49665f', fontSize: 10 }} axisLine={false} tickLine={false} width={45}/><Tooltip labelFormatter={formatDate} formatter={(value, name) => [`${value} mg/dl`, name]}/><Legend iconType="circle" wrapperStyle={{ fontSize: 10 }}/>{Object.entries(slots).map(([key, label], i) => <Line key={key} dataKey={key} name={label} stroke={['#237b78','#357c57','#97641b','#626e9c'][i]} strokeWidth={2} dot={false} activeDot={{ r: 4 }} connectNulls={false} isAnimationActive={false}/>)}</LineChart></ResponsiveContainer>
    </div>}
  </section>;
}
export function DailyReadings({ report, loading }) {
  if (!report && !loading) return <section className="panel daily-panel"><p className="empty-table">Daily readings could not be loaded.</p></section>;
  return <section className="panel daily-panel"><div className="panel-heading"><div><h2>Daily readings</h2><p>Every time slot for the selected date.</p></div><span className="count-badge">{report?.count ?? 0} / 4 recorded</span></div><div className="daily-slots">{Object.entries(slots).map(([slot, label]) => {
    const reading = report?.readings.find(item => item.slot === slot);
    return <div key={slot}><span>{label}</span><strong>{loading ? '…' : reading?.value ?? '—'} <small>mg/dl</small></strong><small>{reading ? reading.notes || 'Recorded' : 'No reading yet'}</small></div>;
  })}</div></section>;
}
