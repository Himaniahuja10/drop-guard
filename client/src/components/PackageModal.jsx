import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Modal, StatusBadge, Flags, Alert, fmt, ageText } from './ui.jsx';

// Package detail + status timeline (+ full audit trail for staff/admin)
export default function PackageModal({ id, onClose }) {
  const [pkg, setPkg] = useState(null);
  const [hist, setHist] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    Promise.all([api(`/packages/${id}`), api(`/packages/${id}/history`)])
      .then(([a, b]) => {
        setPkg(a);
        setHist(b);
      })
      .catch((e) => setErr(e.message));
  }, [id]);

  return (
    <Modal title={pkg ? pkg.package.trackingId : 'Package'} onClose={onClose}>
      <Alert>{err}</Alert>
      {!pkg && !err && <p className="muted">Loading…</p>}
      {pkg && hist && (
        <>
          <div className="grid2">
            <div><span className="muted">Status</span><br /><StatusBadge status={pkg.package.status} /></div>
            <div><span className="muted">Courier</span><br />{pkg.package.courier}</div>
            <div><span className="muted">Recipient</span><br />{pkg.package.recipient.name} ({pkg.package.recipient.unit})</div>
            <div><span className="muted">Location</span><br />{pkg.package.storageLocation || '—'}</div>
            <div><span className="muted">{pkg.package.status === 'COLLECTED' ? 'Time to pickup' : 'Waiting for'}</span><br />{ageText(pkg.ageHours)}</div>
            <div><span className="muted">Flags</span><br /><Flags flags={pkg.package.flags} /></div>
          </div>
          {pkg.package.description && <p className="muted">“{pkg.package.description}”</p>}

          <h4>Timeline</h4>
          <ul className="timeline">
            {hist.timeline.map((t, i) => (
              <li key={i}>
                <StatusBadge status={t.status} /> <span>{t.note}</span>
                <small className="muted"> · {fmt(t.at)}{t.by ? ` · ${t.by.name}` : ''}</small>
              </li>
            ))}
          </ul>

          {hist.auditTrail && (
            <>
              <h4>Audit trail</h4>
              <div className="scroll">
                <table>
                  <thead><tr><th>Time</th><th>Action</th><th>By</th><th>IP</th></tr></thead>
                  <tbody>
                    {hist.auditTrail.map((a) => (
                      <tr key={a._id}>
                        <td>{fmt(a.createdAt)}</td>
                        <td>{a.action}</td>
                        <td>{a.actor ? a.actor.name : 'system'}</td>
                        <td>{a.ip || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </Modal>
  );
}
