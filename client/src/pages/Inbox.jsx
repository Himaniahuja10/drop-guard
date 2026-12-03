import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Alert, fmt } from '../components/ui.jsx';

const ICON = { EMAIL: '✉️', SMS: '💬', APP: '🔔' };

export default function Inbox() {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api('/notifications/mine').then((d) => setItems(d.notifications)).catch((e) => setErr(e.message)); }, []);

  return (
    <div className="narrow">
      <h2>Notifications</h2>
      <p className="muted">Emails and SMS sent to you about your packages. Pickup codes are hidden here; open “Show pickup QR” on My packages.</p>
      <Alert>{err}</Alert>
      {items?.map((n) => (
        <div className="card" key={n._id}>
          <div className="row">
            <strong>{ICON[n.channel]} {n.subject || `${n.type} SMS`}</strong>
            <small className="muted">{fmt(n.createdAt)}</small>
          </div>
          <div>{n.body}</div>
          <small className="muted">{n.channel} · {n.type} · {n.status}{n.previewUrl && <> · <a href={n.previewUrl} target="_blank" rel="noreferrer">open email</a></>}</small>
        </div>
      ))}
      {items && !items.length && <p className="muted">No notifications yet</p>}
    </div>
  );
}
