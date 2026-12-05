import { useEffect, useState } from 'react';
import { api } from '../api.js';
import PackageModal from '../components/PackageModal.jsx';
import { Alert, SeverityBadge, StatusBadge, fmt } from '../components/ui.jsx';

export default function Risk() {
  const [severity, setSeverity] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState(''); // debounced search sent to the server
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    const p = new URLSearchParams();
    if (severity) p.set('severity', severity);
    if (q) p.set('search', q);
    api(`/risk/flagged?${p}`)
      .then((d) => { setData(d); setErr(''); })
      .catch((e) => setErr(e.message));
  }, [severity, q]);

  return (
    <>
      <h2>Flagged & high-risk packages</h2>
      <Alert>{err}</Alert>
      <div className="filters">
        <input
          style={{ minWidth: 300 }}
          placeholder="Search name, flat, tracking ID or collector…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search && <button className="btn small ghost" onClick={() => setSearch('')}>✕ Clear</button>}
        <select value={severity} onChange={(e) => setSeverity(e.target.value)}>
          <option value="">All severities</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>
        {data && <span className="muted">{data.count} {q ? 'matching' : 'flagged'}</span>}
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
            {data && !data.packages.length && <tr><td colSpan="8" className="muted center">{q ? `No flagged package matches “${q}”` : 'No flagged packages'}</td></tr>}
          </tbody>
        </table>
      </div>
      {open && <PackageModal id={open} onClose={() => setOpen(null)} />}
    </>
  );
}
