import { useCallback, useEffect, useRef, useState } from 'react';
import Auth, { Brand } from './Auth.jsx';
import ReadingForm from './ReadingForm.jsx';
import { DailyReadings, GlucoseChart, reportTypes, Stats } from './Reports.jsx';
import { api, slots, today, formatDate } from './api.js';

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [connectionError, setConnectionError] = useState('');
  useEffect(() => {
    api('/auth/me').then(data => setUser(data.user)).catch(error => { if (error.status !== 401) setConnectionError(error.message); }).finally(() => setBooting(false));
  }, []);
  const logout = useCallback(() => setUser(null), []);
  if (booting) return <div className="loading-page">Opening your journal…</div>;
  if (!user) return <><Auth onLogin={user => { setConnectionError(''); setUser(user); }}/>{connectionError && <p className="error connection-error" role="alert">Unable to connect: {connectionError}</p>}</>;
  return <Dashboard key={user.id} user={user} onLogout={logout}/>;
}
function Dashboard({ user, onLogout }) {
  const isDoctor = user.role === 'doctor';
  const [type, setType] = useState('daily');
  const [date, setDate] = useState(today());
  const [report, setReport] = useState(null);
  const [chart, setChart] = useState(null);
  const [readings, setReadings] = useState([]);
  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState('');
  const [patientLoading, setPatientLoading] = useState(isDoctor);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [range, setRange] = useState({ from: '', to: '' });
  const [modal, setModal] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!isDoctor) return;
    const controller = new AbortController();
    api('/patients', { signal: controller.signal }).then(data => { setPatients(data.patients); setPatientId(data.patients[0]?.id ?? ''); })
      .catch(error => { if (error.name !== 'AbortError') setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setPatientLoading(false); });
    return () => controller.abort();
  }, [isDoctor]);
  const load = useCallback(async signal => {
    if (isDoctor && !patientId) { setLoading(false); return; }
    setLoading(true); setError('');
    const query = new URLSearchParams({ limit: 10, page, ...Object.fromEntries(Object.entries(range).filter(([, v]) => v)) });
    const reportQuery = new URLSearchParams({ date, ...(isDoctor ? { patientId } : {}) });
    try {
      const [summary, monthly, entries] = await Promise.all([
        api(`/reports/${type}?${reportQuery}`, { signal }),
        type === 'monthly' ? null : api(`/reports/monthly?${reportQuery}`, { signal }),
        isDoctor ? null : api(`/readings?${query}`, { signal }),
      ]);
      if (signal?.aborted) return;
      setReport(summary); setChart(monthly ?? summary);
      if (entries) { setReadings(entries.readings); setTotal(entries.total); }
    } catch (error) {
      if (error.name !== 'AbortError') { setError(error.message); setReport(null); setChart(null); setReadings([]); setTotal(0); if (error.status === 401) onLogout(); }
    } finally { if (!signal?.aborted) setLoading(false); }
  }, [isDoctor, patientId, page, range, type, date, onLogout]);
  useEffect(() => { const controller = new AbortController(); load(controller.signal); return () => controller.abort(); }, [load]);
  async function logout() {
    try { await api('/auth/logout', { method: 'POST' }); onLogout(); } catch (error) { setError(error.message); }
  }
  async function remove() {
    setBusy(true);
    try {
      await api(`/readings/${deleting.id}`, { method: 'DELETE' }); setDeleting(null); setNotice('Reading deleted.');
      if (readings.length === 1 && page > 1) setPage(page - 1); else await load();
    } catch (error) { setDeleteError(error.message); } finally { setBusy(false); }
  }
  const hasPatient = !isDoctor || Boolean(patientId);
  const greetingName = (isDoctor ? user.name.replace(/\s*\(Demo\)$/, '') : user.name.split(' ')[0]).replace(/\.+$/, '');
  return <div className="app-shell">
    <aside><Brand/><p className="nav-label">YOUR SPACE</p><a className="nav-item active" href="#overview"><span>◫</span>{isDoctor ? 'Patient reports' : 'Overview'}</a>
      {!isDoctor && <a className="nav-item" href="#journal"><span>☷</span>Reading journal</a>}
      <div className="sidebar-note"><span>✳</span><h3>One reading at a time.</h3><p>A small daily habit helps you see the bigger picture.</p></div>
      <div className="user-card"><div className="avatar">{user.name.slice(0, 1).toUpperCase()}</div><div><strong>{user.name}</strong><small>{isDoctor ? 'Doctor · reports only' : 'Personal journal'}</small></div><button className="icon-button" aria-label="Sign out" title="Sign out" onClick={logout}>↪</button></div>
    </aside>
    <div className="workspace"><header><span>{isDoctor ? 'Patient reports' : 'My journal'} <span className="muted">/ Overview</span></span><span className="header-date">{formatDate(today())}</span></header>
      <main id="overview"><div className="page-heading"><div><p className="eyebrow">A LITTLE MORE CLARITY</p><h1>Hello, {greetingName}<span className="hello-dot">.</span></h1><p>{isDoctor ? 'A clear view of your assigned patients’ readings.' : 'Here’s the latest chapter in your glucose story.'}</p></div>
        {!isDoctor && <button className="primary" aria-label="Add reading" onClick={() => setModal('new')}><span aria-hidden="true">＋</span>Add reading</button>}
      </div>
      {error && <p role="alert" className="error">{error}</p>}{notice && <p role="status" className="notice">{notice}</p>}
      {isDoctor && <label className="patient-selector">Assigned patient<select value={patientId} onChange={event => { setReport(null); setChart(null); setPatientId(event.target.value); }} disabled={patientLoading || !patients.length}>{!patients.length && <option value="">{patientLoading ? 'Loading patients…' : 'No patients assigned'}</option>}{patients.map(patient => <option key={patient.id} value={patient.id}>{patient.name}</option>)}</select></label>}
      {!hasPatient && !patientLoading ? <div className="panel empty-table">{error ? 'Assigned patients could not be loaded. Reload the page to try again.' : 'No patients are assigned to you yet. Your administrator can manage assignments.'}</div> : <>
        <div className="report-controls"><div className="tabs" role="group" aria-label="Report period">{Object.entries(reportTypes).map(([key, label]) => <button key={key} aria-pressed={key === type} className={key === type ? 'selected' : ''} onClick={() => setType(key)}>{label}</button>)}</div><label className="date-filter">Selected date<input aria-label="Report date" type="date" required value={date} onChange={event => { if (event.target.value) setDate(event.target.value); }}/></label></div>
        <p className="period-caption">{loading ? 'Loading your report…' : report ? `${reportTypes[type]} · ${formatDate(report.start)} – ${formatDate(new Date(new Date(`${report.endExclusive}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0,10))}` : 'Report unavailable.'}</p>
        <Stats report={report} loading={loading}/>
        {!loading && report?.count === 0 && <p className="report-empty" role="status">No readings for this period. {isDoctor ? 'Choose another date to explore this patient’s reports.' : 'Add a reading or choose another date to begin.'}</p>}
        {type === 'daily' && <DailyReadings report={report} loading={loading}/>}
        <GlucoseChart report={chart} loading={loading}/>
      </>}
      {!isDoctor && <section className="panel journal" id="journal">
        <div className="panel-heading"><div><h2>Reading journal</h2><p>The little details that make up your day.</p></div><span className="count-badge">{total} readings</span></div>
        <div className="journal-filters"><label>From<input type="date" value={range.from} onChange={event => { setPage(1); setRange({ ...range, from: event.target.value }); }}/></label><label>To<input type="date" value={range.to} min={range.from} onChange={event => { setPage(1); setRange({ ...range, to: event.target.value }); }}/></label>{(range.from || range.to) && <button className="text-button" onClick={() => { setRange({ from: '', to: '' }); setPage(1); }}>Clear filters</button>}</div>
        <p className="mobile-table-hint">Swipe the table to see all reading details and actions.</p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Reading history, scroll horizontally for all columns"><table><thead><tr><th>Date</th><th>Glucose</th><th>Time slot</th><th>Notes</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{readings.map(reading => <tr key={reading.id}>
          <td>{formatDate(reading.date)}</td><td><strong>{reading.value}</strong> <span className="muted">mg/dl</span></td><td><span className={`context-badge ${reading.slot}`}>{slots[reading.slot]}</span></td><td className="notes-cell">{reading.notes || '—'}</td><td className="row-actions"><button aria-label={`Edit reading ${reading.value}`} onClick={() => setModal(reading)}>Edit</button><button aria-label={`Delete reading ${reading.value}`} onClick={() => { setDeleteError(''); setDeleting(reading); }}>Delete</button></td>
        </tr>)}</tbody></table>{!readings.length && <div className="empty-table">{loading ? 'Loading readings…' : error ? 'Reading history could not be loaded.' : 'No readings here yet. Add your first one to begin.'}</div>}</div>
        <div className="pagination"><span>{total ? `${(page - 1) * 10 + 1}–${Math.min(page * 10, total)} of ${total}` : '0 readings'}</span><div><button className="secondary" disabled={page === 1 || loading} onClick={() => setPage(page - 1)}>Previous</button><button className="secondary" disabled={page * 10 >= total || loading} onClick={() => setPage(page + 1)}>Next</button></div></div>
      </section>}
      <footer><Brand/><span>Your readings. Your rhythm.</span><span>Recorded in mg/dl · India time (IST)</span></footer>
    </main></div>
    {modal && <ReadingForm reading={modal === 'new' ? null : modal} onClose={() => setModal(null)} onSave={() => { setModal(null); setNotice('Reading saved.'); if (page !== 1) setPage(1); else load(); }}/>}
    {deleting && <DeleteDialog busy={busy} error={deleteError} onClose={() => setDeleting(null)} onDelete={remove}/>}
  </div>;
}
function DeleteDialog({ busy, error, onClose, onDelete }) {
  const ref = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    ref.current.showModal();
    return () => { if (previous?.isConnected) previous.focus(); else document.querySelector('[aria-label="Add reading"]')?.focus(); };
  }, []);
  return <dialog ref={ref} aria-labelledby="delete-title" onCancel={onClose}><h2 id="delete-title">Delete this reading?</h2><p>This will permanently remove it from your journal and reports.</p>{error && <p className="error" role="alert">{error}</p>}<div className="form-actions"><button className="secondary" onClick={onClose} disabled={busy}>Keep reading</button><button className="danger" onClick={onDelete} disabled={busy}>{busy ? 'Deleting…' : 'Delete reading'}</button></div></dialog>;
}
