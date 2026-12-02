export const fmt = (d) => (d ? new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—');

export const ageText = (h) => (h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${h.toFixed(1)} h` : `${(h / 24).toFixed(1)} days`);

export const StatusBadge = ({ status }) => <span className={`badge b-${status.toLowerCase()}`}>{status}</span>;
export const SeverityBadge = ({ level }) => <span className={`badge sev-${level}`}>{level}</span>;

export const Flags = ({ flags = [] }) =>
  flags.length ? (
    <span className="flags">
      {flags.map((f) => (
        <span key={f} className="flag">{f.replaceAll('_', ' ').toLowerCase()}</span>
      ))}
    </span>
  ) : (
    <span className="muted">—</span>
  );

export const Alert = ({ type = 'error', children }) => (children ? <div className={`alert ${type}`}>{children}</div> : null);

export function Modal({ title, onClose, children }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="btn small ghost" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const Stat = ({ label, value, hint }) => (
  <div className="card stat">
    <div className="muted">{label}</div>
    <div className="big">{value}</div>
    {hint && <small className="muted">{hint}</small>}
  </div>
);
