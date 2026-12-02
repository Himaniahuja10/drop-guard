import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import PackageModal from '../components/PackageModal.jsx';
import { Alert, Flags, Stat, StatusBadge, ageText } from '../components/ui.jsx';

export default function Pending() {
  const [data, setData] = useState(null);
  const [courier, setCourier] = useState('');
  const [minAge, setMinAge] = useState('');
  const [open, setOpen] = useState(null);
  const [err, setErr] = useState('');

  const load = useCallback(() => {
    const p = new URLSearchParams();
    if (courier) p.set('courier', courier);
    if (minAge) p.set('minAgeHours', minAge);
    api(`/packages/pending?${p}`).then(setData).catch((e) => setErr(e.message));
  }, [courier, minAge]);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000); // live refresh
    return () => clearInterval(t);
  }, [load]);

  return (
    <>
      <h2>Pending pickups</h2>
      <Alert>{err}</Alert>
      {data && (
        <div className="stats">
          <Stat label="Waiting at desk" value={data.summary.total} />
          <Stat label="High value" value={data.summary.highValue} />
          <Stat label="Flagged" value={data.summary.flagged} />
          {Object.entries(data.summary.buckets).map(([k, v]) => <Stat key={k} label={k} value={v} />)}
        </div>
      )}
      <div className="filters">
        <input placeholder="Filter by courier" value={courier} onChange={(e) => setCourier(e.target.value)} />
        <select value={minAge} onChange={(e) => setMinAge(e.target.value)}>
          <option value="">Any age</option>
          <option value="24">Older than 1 day</option>
          <option value="72">Older than 3 days</option>
          <option value="168">Older than 7 days</option>
        </select>
        <button className="btn small ghost" onClick={load}>Refresh</button>
      </div>
      <div className="card scroll">
        <table>
          <thead><tr><th>Tracking ID</th><th>Resident</th><th>Courier</th><th>Waiting</th><th>Status</th><th>Location</th><th>Flags</th><th></th></tr></thead>
          <tbody>
            {data?.packages.map((p) => (
              <tr key={p._id}>
                <td><strong>{p.trackingId}</strong></td>
                <td>{p.recipient.name} <span className="muted">· {p.recipient.unit}</span></td>
                <td>{p.courier}</td>
                <td>{ageText(p.ageHours)} <small className="muted">({p.ageBucket})</small></td>
                <td><StatusBadge status={p.status} /></td>
                <td>{p.storageLocation || '—'}</td>
                <td><Flags flags={p.flags} /></td>
                <td><button className="btn small ghost" onClick={() => setOpen(p._id)}>Details</button></td>
              </tr>
            ))}
            {data && !data.packages.length && <tr><td colSpan="8" className="muted center">🎉 Nothing pending</td></tr>}
          </tbody>
        </table>
      </div>
      {open && <PackageModal id={open} onClose={() => setOpen(null)} />}
    </>
  );
}
