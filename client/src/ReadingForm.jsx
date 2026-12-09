import { useEffect, useRef, useState } from 'react';
import { api, slots, today } from './api.js';
import { validateReading } from './validation.js';
export default function ReadingForm({ reading, onClose, onSave }) {
  const dialog = useRef(null);
  const [date, setDate] = useState(reading?.date ?? today());
  const [existing, setExisting] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current.showModal();
    return () => { if (previous?.isConnected) previous.focus(); };
  }, []);
  useEffect(() => {
    const controller = new AbortController(); setChecking(true); setExisting([]);
    if (!date || date > today()) { setChecking(false); return () => controller.abort(); }
    api(`/readings?from=${date}&to=${date}&limit=4`, { signal: controller.signal }).then(data => setExisting(data.readings))
      .catch(error => { if (error.name !== 'AbortError') setError('Could not check available slots. ' + error.message); })
      .finally(() => { if (!controller.signal.aborted) setChecking(false); });
    return () => controller.abort();
  }, [date]);
  async function submit(event) {
    event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget));
    const validation = validateReading(data, existing, reading?.id);
    if (validation) { setError(validation); return; }
    setError(''); setBusy(true);
    try {
      await api(reading ? `/readings/${reading.id}` : '/readings', { method: reading ? 'PUT' : 'POST', body: JSON.stringify({ ...data, value: Number(data.value) }) }); onSave();
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  return <dialog ref={dialog} onCancel={onClose} aria-labelledby="reading-title"><div className="modal-top"><p className="eyebrow">YOUR JOURNAL</p><button className="icon-button" aria-label="Close form" onClick={onClose}>×</button></div><h2 id="reading-title">{reading ? 'Edit reading' : 'Add a reading'}</h2><form onSubmit={submit} noValidate>
    <label>Glucose (mg/dl)<input name="value" type="text" inputMode="numeric" required defaultValue={reading?.value} autoFocus placeholder="Whole number, 40–600" aria-invalid={Boolean(error)} aria-describedby={error ? 'reading-error' : undefined}/></label>
    <label>Date<input name="date" type="date" required max={today()} value={date} onChange={event => { setDate(event.target.value); setError(''); }}/></label>
    <label>Time slot<select name="slot" defaultValue={reading?.slot ?? 'morning'}>{Object.entries(slots).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    <p className="slot-help">{checking ? 'Checking available slots…' : `${existing.filter(item => item.id !== reading?.id).length} of 4 slots already recorded for this date.`}</p>
    <label>Notes <span className="muted">(optional)</span><textarea name="notes" maxLength={500} rows={3} defaultValue={reading?.notes} placeholder="Anything you’d like to remember"/></label>
    {error && <p className="error" role="alert" id="reading-error">{error}</p>}<div className="form-actions"><button className="secondary" type="button" onClick={onClose}>Cancel</button><button className="primary" disabled={busy || checking}>{busy ? 'Saving…' : 'Save reading'}</button></div>
  </form></dialog>;
}
