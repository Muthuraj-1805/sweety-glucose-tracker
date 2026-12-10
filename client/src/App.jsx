import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion as Motion } from 'motion/react';
import { ArrowUpRight, BookOpen, CalendarDays, ChartNoAxesCombined, ChevronLeft, ChevronRight, Check, Heart, LayoutDashboard, LogOut, Menu, PanelLeftClose, Pencil, Plus, ShieldCheck, Sparkles, Stethoscope, Trash2, X } from 'lucide-react';
import Auth, { Brand } from './Auth.jsx';
import ReadingForm from './ReadingForm.jsx';
import { DailyReadings, GlucoseChart, reportTypes, Stats } from './Reports.jsx';
import { api, slots, today, formatDate } from './api.js';
import { Modal, ProgressRing, SignOutDialog, ThemeToggle } from './UI.jsx';
import HealthcareVisual from './HealthcareVisual.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [connectionError, setConnectionError] = useState('');
  useEffect(() => {
    api('/auth/me').then(data => setUser(data.user)).catch(error => { if (error.status !== 401) setConnectionError(error.message); }).finally(() => setBooting(false));
  }, []);
  const logout = useCallback(() => { setUser(null); history.replaceState(null, '', location.pathname); }, []);
  if (booting) return <div className="loading-page" role="status"><Brand/><div className="loading-bars"><i/><i/><i/></div><p>Opening your journal…</p></div>;
  if (!user) return <><Auth onLogin={user => { setConnectionError(''); setUser(user); }}/>{connectionError && <p className="error connection-error" role="alert">Unable to connect: {connectionError}</p>}</>;
  return <Dashboard key={user.id} user={user} onLogout={logout}/>;
}
function Dashboard({ user, onLogout }) {
  const isDoctor = user.role === 'doctor';
  const [type, setType] = useState('daily');
  const [date, setDate] = useState(today());
  const [report, setReport] = useState(null);
  const [chart, setChart] = useState(null);
  const [daily, setDaily] = useState(null);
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
  const deletePending = useRef(false);
  const [signingOut, setSigningOut] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [navigation, setNavigation] = useState('overview');
  useEffect(() => {
    if (!isDoctor) return;
    const controller = new AbortController();
    api('/patients', { signal: controller.signal }).then(data => { setPatients(data.patients); setPatientId(data.patients[0]?.id ?? ''); })
      .catch(error => { if (error.name !== 'AbortError') setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setPatientLoading(false); });
    return () => controller.abort();
  }, [isDoctor]);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 5000); return () => clearTimeout(timer); }, [notice]);
  const load = useCallback(async signal => {
    if (isDoctor && !patientId) { setLoading(false); return; }
    setLoading(true); setError('');
    const query = new URLSearchParams({ limit: 10, page, ...Object.fromEntries(Object.entries(range).filter(([, v]) => v)) });
    const reportQuery = new URLSearchParams({ date, ...(isDoctor ? { patientId } : {}) });
    try {
      const [summary, monthly, entries, day] = await Promise.all([
        api(`/reports/${type}?${reportQuery}`, { signal }),
        type === 'monthly' ? null : api(`/reports/monthly?${reportQuery}`, { signal }),
        isDoctor ? null : api(`/readings?${query}`, { signal }),
        type === 'daily' ? null : api(`/reports/daily?${reportQuery}`, { signal }),
      ]);
      if (signal?.aborted) return;
      setReport(summary); setChart(monthly ?? summary); setDaily(day ?? summary);
      if (entries) { setReadings(entries.readings); setTotal(entries.total); }
    } catch (error) {
      if (error.name !== 'AbortError') { setError(error.message); setReport(null); setChart(null); setDaily(null); setReadings([]); setTotal(0); if (error.status === 401) onLogout(); }
    } finally { if (!signal?.aborted) setLoading(false); }
  }, [isDoctor, patientId, page, range, type, date, onLogout]);
  useEffect(() => { const controller = new AbortController(); load(controller.signal); return () => controller.abort(); }, [load]);
  async function remove() {
    if (deletePending.current) return;
    deletePending.current = true; setBusy(true);
    try {
      await api(`/readings/${deleting.id}`, { method: 'DELETE' }); setDeleting(null); setNotice('Reading deleted.');
      if (readings.length === 1 && page > 1) setPage(page - 1); else await load();
    } catch (error) { setDeleteError(error.message); } finally { setBusy(false); deletePending.current = false; }
  }
  const hasPatient = !isDoctor || Boolean(patientId);
  const greetingName = (isDoctor ? user.name.replace(/\s*\(Demo\)$/, '') : user.name.split(' ')[0]).replace(/\.+$/, '');
  const patient = patients.find(item => item.id === patientId);
  const navItems = [['overview', isDoctor ? 'Patient reports' : 'Overview', LayoutDashboard], ...(!isDoctor ? [['journal', 'Reading journal', BookOpen]] : []), ['trends', 'Glucose trends', ChartNoAxesCombined]];
  function navigationContent(mobile = false) {
    return <><div className="sidebar-brand"><Brand/>{mobile ? <button className="icon-button" aria-label="Close navigation" onClick={() => setDrawer(false)}><X size={20}/></button> : <button className="icon-button collapse-button" aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} onClick={() => setCollapsed(!collapsed)}><PanelLeftClose size={17}/></button>}</div>
      <div className="sidebar-context"><span className="live-dot"/>{isDoctor ? 'CLINICIAN WORKSPACE' : 'YOUR PERSONAL SPACE'}</div><p className="nav-label">WORKSPACE</p><nav aria-label={mobile ? 'Mobile navigation' : 'Main navigation'}>{navItems.map(([id, label, Icon]) => <a key={id} className={`nav-item ${navigation === id ? 'active' : ''}`} href={`#${id}`} aria-current={navigation === id ? 'location' : undefined} title={label} onClick={() => { setNavigation(id); setDrawer(false); }}><Icon size={19}/><span>{label}</span>{navigation === id && <Motion.i layoutId={mobile ? 'mobile-nav' : 'desktop-nav'} className="nav-marker"/>}</a>)}</nav>
      <div className="sidebar-note"><span className="care-orb"><Heart size={25}/></span><h3>A little care,<br/>every day.</h3><p>One reading at a time.<br/>Find your own rhythm.</p><span className="note-line"/></div>
      <div className="sidebar-bottom"><div className="user-card"><div className="avatar">{isDoctor ? <Stethoscope size={20}/> : user.name.slice(0, 1).toUpperCase()}</div><div><strong>{user.name}</strong><small>{isDoctor ? 'Doctor · reports only' : 'Personal journal'}</small></div><span className="online-dot"/></div><button className="signout-button" onClick={() => { setDrawer(false); setSigningOut(true); }} title="Sign out"><LogOut size={18}/><span>Sign out</span></button></div>
    </>;
  }
  const end = report && formatDate(new Date(new Date(`${report.endExclusive}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10));
  return <div className={`app-shell ${collapsed ? 'nav-collapsed' : ''}`}>
    <a href="#overview" className="skip-link">Skip to dashboard</a><aside className="desktop-sidebar">{navigationContent()}</aside>
    <div className="workspace"><header className="topbar"><div><button className="icon-button mobile-menu" aria-label="Open navigation" aria-expanded={drawer} onClick={() => setDrawer(true)}><Menu size={21}/></button><span className="breadcrumb">My space <ChevronRight size={13}/><strong>{isDoctor ? 'Patient reports' : 'Overview'}</strong></span></div><div className="header-tools"><span className="header-date"><CalendarDays size={15}/>{formatDate(today())}</span><ThemeToggle/><span className="header-avatar">{user.name.slice(0, 1).toUpperCase()}</span></div></header>
      <main id="overview"><div className="page-heading"><div><p className="eyebrow"><span className="live-dot"/>{isDoctor ? 'A THOUGHTFUL VIEW OF PATIENT CARE' : 'A LITTLE MORE CLARITY, EVERY DAY'}</p><h1>Hello, {greetingName}<span className="hello-dot">.</span><span className="greeting-wave" aria-hidden="true">✦</span></h1><p>{isDoctor ? 'Your patients’ stories, all in one place.' : 'A fresh moment to check in with yourself.'}</p></div><span className="private-badge"><ShieldCheck size={15}/>{isDoctor ? 'Read-only workspace' : 'Your private journal'}</span></div>
      {error && <p role="alert" className="error">{error}</p>}<AnimatePresence>{notice && <Motion.p initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="status" className="notice"><Check size={17}/>{notice}</Motion.p>}</AnimatePresence>
      <section className="hero"><div className="hero-grid" aria-hidden="true"/><div className="hero-copy"><span className="hero-kicker"><Sparkles size={14}/>{isDoctor ? 'CARE WITH PERSPECTIVE' : 'SMALL MOMENTS. MEANINGFUL PATTERNS.'}</span><h2>{isDoctor ? <>Clarity for you.<br/><em>Care for them.</em></> : <>Your health.<br/><em>Your daily rhythm.</em></>}</h2><p>{isDoctor ? 'Explore assigned patients’ readings with a clear, considered view.' : 'A little consistency today. A clearer picture tomorrow. Keep your glucose story in one calm space.'}</p>{!isDoctor ? <button className="primary hero-button" aria-label="Add reading" onClick={() => setModal({})}><Plus size={18}/>Add reading<ArrowUpRight size={17}/></button> : <span className="hero-readonly"><ShieldCheck size={16}/>Reports only · No editing permissions</span>}<span className="hero-footnote"><span className="live-dot"/>{isDoctor ? `${patients.length} assigned ${patients.length === 1 ? 'patient' : 'patients'}` : 'Your readings. Always yours.'}</span></div><HealthcareVisual/><div className="hero-progress"><ProgressRing count={loading ? 0 : daily?.count ?? 0}/><div><strong>{date === today() ? 'Today’s rhythm' : 'Selected day'}</strong><span>{loading ? 'Loading daily progress…' : daily ? `${daily.count} of 4 moments recorded` : 'Daily progress unavailable'}</span><small>{date === today() && daily?.count === 4 ? 'Every moment accounted for.' : formatDate(date)}</small></div></div></section>
      {isDoctor && <section className="doctor-strip"><span className="doctor-icon"><Stethoscope size={24}/></span><div><strong>Patient overview</strong><p>Assigned access. A considered perspective.</p></div><label className="patient-selector">Assigned patient<select value={patientId} onChange={event => { setReport(null); setChart(null); setDaily(null); setPatientId(event.target.value); }} disabled={patientLoading || !patients.length}>{!patients.length && <option value="">{patientLoading ? 'Loading patients…' : 'No patients assigned'}</option>}{patients.map(patient => <option key={patient.id} value={patient.id}>{patient.name}</option>)}</select></label>{patient && <span className="readonly-pill"><ShieldCheck size={14}/>Viewing {patient.name.split(' ')[0]} · Read only</span>}</section>}
      {!hasPatient && !patientLoading ? <div className="panel empty-table"><Stethoscope size={28}/><p>{error ? 'Assigned patients could not be loaded. Reload the page to try again.' : 'No patients are assigned to you yet. Your administrator can manage assignments.'}</p></div> : <>
        <div className="section-title"><div><p className="eyebrow">THE NUMBERS, WITH PERSPECTIVE</p><h2>{isDoctor ? 'Patient insights' : 'Your glucose overview'}</h2></div><span className="section-index">01 / INSIGHTS</span></div>
        <div className="report-controls"><div className="tabs" role="group" aria-label="Report period">{Object.entries(reportTypes).map(([key, label]) => <button key={key} aria-pressed={key === type} className={key === type ? 'selected' : ''} onClick={() => setType(key)}>{key === type && <Motion.span layoutId="report-tab" className="tab-active"/>}<span>{label}</span></button>)}</div><label className="date-filter"><CalendarDays size={15}/>Selected date<input aria-label="Report date" type="date" required value={date} onChange={event => { if (event.target.value) setDate(event.target.value); }}/></label></div>
        <p className="period-caption">{loading ? 'Loading your report…' : report ? `${reportTypes[type]} · ${formatDate(report.start)} – ${end}` : 'Report unavailable.'}</p>
        <Stats report={report} loading={loading}/>
        {!loading && report?.count === 0 && <p className="report-empty" role="status"><Heart size={18}/>No readings for this period. {isDoctor ? 'Choose another date to explore this patient’s reports.' : 'Add a reading or choose another date to begin.'}</p>}
        <DailyReadings report={daily} loading={loading} readOnly={isDoctor} selectedDate={date} onAdd={preset => setModal(preset)} onEdit={reading => setModal(reading)}/>
        <GlucoseChart report={chart} loading={loading}/>
      </>}
      {!isDoctor && <section className="panel journal" id="journal"><div className="panel-heading"><div><p className="eyebrow">EVERY ENTRY IS PART OF YOUR STORY</p><h2>Reading journal</h2><p>A little detail. A lasting record.</p></div><span className="count-badge"><BookOpen size={13}/>{total} readings</span></div>
        <div className="journal-filters"><span className="filter-label"><CalendarDays size={16}/>Filter by date</span><label>From<input type="date" value={range.from} onChange={event => { setPage(1); setRange({ ...range, from: event.target.value }); }}/></label><label>To<input type="date" value={range.to} min={range.from} onChange={event => { setPage(1); setRange({ ...range, to: event.target.value }); }}/></label>{(range.from || range.to) && <button className="text-button" onClick={() => { setRange({ from: '', to: '' }); setPage(1); }}>Clear filters</button>}</div>
        <p className="mobile-table-hint">Swipe the table to see all reading details and actions.</p><div className="table-wrap" tabIndex={0} role="region" aria-label="Reading history, scroll horizontally for all columns"><table><thead><tr><th>Date</th><th>Glucose</th><th>Time slot</th><th>Notes</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{readings.map((reading, i) => <Motion.tr key={reading.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i * .025, .2) }}>
          <td>{formatDate(reading.date)}</td><td><strong>{reading.value}</strong> <span className="muted">mg/dl</span></td><td><span className={`context-badge ${reading.slot}`}><i/>{slots[reading.slot]}</span></td><td className="notes-cell">{reading.notes || '—'}</td><td className="row-actions"><button aria-label={`Edit reading ${reading.value}`} title={`Edit reading ${reading.value}`} onClick={() => setModal(reading)}><Pencil size={15}/></button><button aria-label={`Delete reading ${reading.value}`} title={`Delete reading ${reading.value}`} onClick={() => { setDeleteError(''); setDeleting(reading); }}><Trash2 size={15}/></button></td>
        </Motion.tr>)}</tbody></table>{!readings.length && <div className="empty-table"><BookOpen size={28}/><p>{loading ? 'Loading readings…' : error ? 'Reading history could not be loaded.' : 'No readings here yet. Add your first one to begin.'}</p></div>}</div>
        <div className="pagination"><span>{total ? `${(page - 1) * 10 + 1}–${Math.min(page * 10, total)} of ${total}` : '0 readings'}</span><div><button className="secondary" disabled={page === 1 || loading} onClick={() => setPage(page - 1)}><ChevronLeft size={14}/>Previous</button><button className="secondary" disabled={page * 10 >= total || loading} onClick={() => setPage(page + 1)}>Next<ChevronRight size={14}/></button></div></div>
      </section>}
      <footer><Brand/><span>Your readings. Your rhythm.</span><span><ShieldCheck size={13}/>mg/dl · India time (IST)</span></footer>
    </main></div>
    {drawer && <Modal titleId="navigation-title" onClose={() => setDrawer(false)} className="mobile-drawer"><h2 id="navigation-title" className="sr-only">Navigation</h2>{navigationContent(true)}</Modal>}
    {modal && <ReadingForm reading={modal.id ? modal : null} preset={modal} onClose={() => setModal(null)} onSave={() => { setModal(null); setNotice('Reading saved.'); if (page !== 1) setPage(1); else load(); }}/>}
    {deleting && <DeleteDialog busy={busy} error={deleteError} onClose={() => setDeleting(null)} onDelete={remove}/>}
    {signingOut && <SignOutDialog onClose={() => setSigningOut(false)} onSignedOut={onLogout}/>}
  </div>;
}
function DeleteDialog({ busy, error, onClose, onDelete }) {
  return <Modal titleId="delete-title" onClose={onClose} busy={busy} className="confirmation-dialog">{close => <><div className="confirmation-icon delete-icon"><Trash2 size={26}/></div><p className="eyebrow">YOUR JOURNAL, YOUR CHOICE</p><h2 id="delete-title">Delete this reading?</h2><p>This will permanently remove it from your journal and reports.</p>{error && <p className="error" role="alert">{error}</p>}<div className="form-actions"><button className="secondary" onClick={close} disabled={busy}>Keep reading</button><button className="danger" onClick={onDelete} disabled={busy}>{busy ? 'Deleting…' : 'Delete reading'}</button></div></>}</Modal>;
}
