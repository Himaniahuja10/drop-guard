import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Alert, Stat, ageText } from '../components/ui.jsx';

function Bars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="bars">
      {rows.map((r) => (
        <div key={r.label} className="barrow">
          <span className="barlabel">{r.label}</span>
          <div className="bartrack"><div className="barfill" style={{ width: `${(r.value / max) * 100}%` }} /></div>
          <strong>{r.value}</strong>
        </div>
      ))}
    </div>
  );
}

function Trend({ daily }) {
  const max = Math.max(1, ...daily.flatMap((d) => [d.received, d.collected]));
  return (
    <div className="trend">
      {daily.map((d) => (
        <div key={d.date} className="tcol" title={`${d.date}: ${d.received} received, ${d.collected} collected`}>
          <div className="tbars">
            <i className="r" style={{ height: `${(d.received / max) * 100}%` }} />
            <i className="c" style={{ height: `${(d.collected / max) * 100}%` }} />
          </div>
          <small>{d.date.slice(8)}</small>
        </div>
      ))}
    </div>
  );
}

export default function Analytics() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api('/analytics/overview').then(setD).catch((e) => setErr(e.message)); }, []);

  if (err) return <Alert>{err}</Alert>;
  if (!d) return <p className="muted">Loading…</p>;

  return (
    <>
      <h2>Analytics</h2>
      <div className="stats">
        <Stat label="Total packages" value={d.totals.all} />
        <Stat label="Pending" value={d.totals.pending} />
        <Stat label="Collected" value={d.totals.collected} />
        <Stat label="Avg time to pickup" value={d.pickupTime.avgHours == null ? '—' : ageText(d.pickupTime.avgHours)} hint={d.pickupTime.sample ? `${d.pickupTime.sample} collected` : ''} />
      </div>

      <div className="grid-2col">
        <div className="card">
          <h3>Package aging (pending)</h3>
          <Bars rows={Object.entries(d.pendingAging).map(([label, value]) => ({ label, value }))} />
        </div>
        <div className="card">
          <h3>Risk flags raised</h3>
          {d.flags.length ? <Bars rows={d.flags.map((f) => ({ label: f.flag.replaceAll('_', ' ').toLowerCase(), value: f.count }))} /> : <p className="muted">No flags yet</p>}
        </div>
      </div>

      <div className="card">
        <h3>Last 14 days <small className="muted"><span className="dot r" /> received <span className="dot c" /> collected</small></h3>
        <Trend daily={d.daily} />
      </div>

      <div className="grid-2col">
        <div className="card scroll">
          <h3>By courier</h3>
          <table>
            <thead><tr><th>Courier</th><th>Total</th><th>Pending</th><th>Avg pickup</th></tr></thead>
            <tbody>
              {d.byCourier.map((c) => (
                <tr key={c.courier}><td>{c.courier}</td><td>{c.total}</td><td>{c.pending}</td><td>{c.avgPickupHours == null ? '—' : ageText(c.avgPickupHours)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        {d.byStaff && (
          <div className="card scroll">
            <h3>By reception staff</h3>
            <table>
              <thead><tr><th>Staff</th><th>Received</th><th>Handed over</th><th>Third-party</th></tr></thead>
              <tbody>
                {d.byStaff.map((s) => (
                  <tr key={s.staffId}><td>{s.name}</td><td>{s.received}</td><td>{s.handedOver}</td><td>{s.thirdPartyPickups}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
