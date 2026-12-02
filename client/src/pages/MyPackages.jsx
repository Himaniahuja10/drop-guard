import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import PackageModal from '../components/PackageModal.jsx';
import { Alert, Modal, StatusBadge, fmt } from '../components/ui.jsx';

export default function MyPackages() {
  const [packages, setPackages] = useState(null);
  const [tab, setTab] = useState('pending');
  const [qr, setQr] = useState(null);
  const [open, setOpen] = useState(null);
  const [err, setErr] = useState('');

  const load = useCallback(() => api('/packages?limit=100').then((d) => setPackages(d.packages)).catch((e) => setErr(e.message)), []);
  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  async function showQr(p) {
    setErr('');
    try { setQr(await api(`/packages/${p._id}/pickup-qr`, { method: 'POST' })); } catch (x) { setErr(x.message); }
  }

  const isPending = (p) => ['RECEIVED', 'NOTIFIED'].includes(p.status);
  const list = (packages || []).filter((p) => (tab === 'pending' ? isPending(p) : !isPending(p)));

  return (
    <>
      <h2>My packages</h2>
      <Alert>{err}</Alert>
      <div className="tabs">
        <button className={tab === 'pending' ? 'on' : ''} onClick={() => setTab('pending')}>Waiting for me ({(packages || []).filter(isPending).length})</button>
        <button className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>History</button>
      </div>

      <div className="cards">
        {list.map((p) => (
          <div className="card" key={p._id}>
            <div className="row"><strong>{p.trackingId}</strong><StatusBadge status={p.status} /></div>
            <div>{p.courier}{p.description ? ` · ${p.description}` : ''}</div>
            <small className="muted">Arrived {fmt(p.receivedAt)}{p.storageLocation ? ` · ${p.storageLocation}` : ''}</small>
            {p.collectedAt && <small className="muted"><br />Collected {fmt(p.collectedAt)} by {p.collectedByName}</small>}
            <div className="row actions">
              {isPending(p) && <button className="btn primary small" onClick={() => showQr(p)}>Show pickup QR</button>}
              <button className="btn ghost small" onClick={() => setOpen(p._id)}>Timeline</button>
            </div>
          </div>
        ))}
        {packages && !list.length && <p className="muted">{tab === 'pending' ? '🎉 No packages waiting for you' : 'No past packages yet'}</p>}
      </div>

      {qr && (
        <Modal title={`Pickup ${qr.trackingId}`} onClose={() => setQr(null)}>
          <div className="center">
            <img src={qr.qrDataUrl} alt="Pickup QR" width="240" />
            <div className="code">{qr.code}</div>
            <p className="muted"><small>Show this QR (or tell the code) at reception. Opening it again creates a new code and cancels this one.</small></p>
          </div>
        </Modal>
      )}
      {open && <PackageModal id={open} onClose={() => setOpen(null)} />}
    </>
  );
}
