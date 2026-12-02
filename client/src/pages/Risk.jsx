import { useEffect, useState } from 'react';
import { api } from '../api.js';
import PackageModal from '../components/PackageModal.jsx';
import { Alert, SeverityBadge, StatusBadge, fmt } from '../components/ui.jsx';

export default function Risk() {
  const [severity, setSeverity] = useState('');
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    api(`/risk/flagged${severity ? `?severity=${severity}` : ''}`).then(setData).catch((e) => setErr(e.message));
  }, [severity]);

  return (
    <>
      <h2>Flagged & high-risk packages</h2>
      <Alert>{err}</Alert>
      <div className="filters">
        <select value={severity} onChange={(e) => setSeverity(e.target.value)}>
          <option value="">All severities</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>
        {data && <span className="muted">{data.count} flagged</span>}
      </div>
      <div className="card scroll">
        <table>
          <thead><tr><th>Severity</th><th>Tracking ID</th><th>Resident</th><th>Status</th><th>Why flagged</th><th>Handled by</th><th>Updated</th><th></th></tr></thead>
          <tbody>
            {data?.packages.map((p) => (
              <tr key={p._id}>
                <td><SeverityBadge level={p.severity} /> <small className="muted">{p.riskScore}</small></td>
                <td><strong>{p.trackingId}</strong></td>
                <td>{p.recipient?.name} <span className="muted">· {p.recipient?.unit}</span></td>
                <td><StatusBadge status={p.status} /></td>
                <td><ul className="reasons">{p.reasons.map((r) => <li key={r.flag}>{r.label}</li>)}</ul></td>
                <td>{p.handedOverBy?.name || '—'}</td>
                <td>{fmt(p.updatedAt)}</td>
                <td><button className="btn small ghost" onClick={() => setOpen(p._id)}>Investigate</button></td>
              </tr>
            ))}
            {data && !data.packages.length && <tr><td colSpan="8" className="muted center">No flagged packages</td></tr>}
          </tbody>
        </table>
      </div>
      {open && <PackageModal id={open} onClose={() => setOpen(null)} />}
    </>
  );
}
