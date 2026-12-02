import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Alert, fmt } from '../components/ui.jsx';

export default function AuditLogs() {
  const [actions, setActions] = useState([]);
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => { api('/audit-logs/actions').then((d) => setActions(d.actions)).catch(() => {}); }, []);
  useEffect(() => {
    const p = new URLSearchParams({ page, limit: 25 });
    if (action) p.set('action', action);
    api(`/audit-logs?${p}`).then(setData).catch((e) => setErr(e.message));
  }, [action, page]);

  return (
    <>
      <h2>Audit log</h2>
      <p className="muted">Append-only record of every action: who, what, when and from which IP.</p>
      <Alert>{err}</Alert>
      <div className="filters">
        <select value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}>
          <option value="">All actions</option>
          {actions.map((a) => <option key={a}>{a}</option>)}
        </select>
        {data && <span className="muted">{data.total} entries</span>}
      </div>
      <div className="card scroll">
        <table>
          <thead><tr><th>Time</th><th>Action</th><th>Actor</th><th>Entity</th><th>IP</th><th>Details</th></tr></thead>
          <tbody>
            {data?.logs.map((l) => (
              <tr key={l._id}>
                <td>{fmt(l.createdAt)}</td>
                <td><strong>{l.action}</strong></td>
                <td>{l.actor ? `${l.actor.name} (${l.actorRole})` : 'system / anonymous'}</td>
                <td>{l.entityType ? `${l.entityType} …${String(l.entityId).slice(-6)}` : '—'}</td>
                <td>{l.ip || '—'}</td>
                <td><code className="meta">{l.meta ? JSON.stringify(l.meta) : ''}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data && data.pages > 1 && (
        <div className="filters">
          <button className="btn small ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Prev</button>
          <span>Page {data.page} of {data.pages}</span>
          <button className="btn small ghost" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next →</button>
        </div>
      )}
    </>
  );
}
