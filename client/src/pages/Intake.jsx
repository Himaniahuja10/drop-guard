import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Alert } from '../components/ui.jsx';

const COURIERS = ['Amazon', 'Flipkart', 'Myntra', 'Delhivery', 'Blue Dart', 'Swiggy / Zomato', 'India Post'];

export default function Intake() {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ courier: 'Amazon', description: '', storageLocation: '', isHighValue: false });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => {
      api(`/users/residents?search=${encodeURIComponent(q)}`).then((d) => setResults(d.residents)).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function submit(e) {
    e.preventDefault();
    if (!selected) return setErr('Select a resident first');
    setErr('');
    setBusy(true);
    try {
      const d = await api('/packages', { method: 'POST', body: { ...form, recipientId: selected._id } });
      setDone(d);
      setSelected(null);
      setQ('');
      setForm({ courier: 'Amazon', description: '', storageLocation: '', isHighValue: false });
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid-2col">
      <form className="card" onSubmit={submit}>
        <h2>Record incoming package</h2>
        <Alert>{err}</Alert>

        <label>Find resident (name, flat or email)
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" />
        </label>
        {selected ? (
          <div className="picked">
            <span>✅ <strong>{selected.name}</strong> · {selected.unit}</span>
            <button type="button" className="btn small ghost" onClick={() => setSelected(null)}>Change</button>
          </div>
        ) : (
          <ul className="picklist">
            {results.map((r) => (
              <li key={r._id} onClick={() => setSelected(r)}>
                <strong>{r.name}</strong> <span className="muted">· {r.unit} · {r.email}</span>
              </li>
            ))}
            {!results.length && <li className="muted">No residents found</li>}
          </ul>
        )}

        <label>Courier
          <input list="couriers" required value={form.courier} onChange={set('courier')} />
          <datalist id="couriers">{COURIERS.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
        <label>Description (optional)<input value={form.description} onChange={set('description')} placeholder="Brown box, medium" /></label>
        <label>Storage location<input value={form.storageLocation} onChange={set('storageLocation')} placeholder="Shelf A2" /></label>
        <label className="check"><input type="checkbox" checked={form.isHighValue} onChange={set('isHighValue')} /> High-value package (extra risk monitoring)</label>
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Record & notify resident'}</button>
      </form>

      {done && (
        <div className="card">
          <h3>✅ Recorded: {done.package.trackingId}</h3>
          <p>Status: <strong>{done.package.status}</strong> · {done.remindersScheduled} reminders scheduled</p>
          <h4>Notifications</h4>
          <p className="muted"><small>In-app is instant. Email and SMS are sent in the background (the email link appears on the resident Notifications page).</small></p>
          <ul>
            {done.notifications.map((n) => (
              <li key={n.channel}>
                {n.channel}: <strong>{n.status}</strong>
                {n.previewUrl && <> · <a href={n.previewUrl} target="_blank" rel="noreferrer">open email preview</a></>}
              </li>
            ))}
          </ul>
          {done.devOnly && (
            <div className="dev">
              <small className="muted">Dev mode only (hidden in production):</small>
              <div className="code">{done.devOnly.code}</div>
              <img src={done.devOnly.qrDataUrl} alt="Pickup QR" width="180" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
