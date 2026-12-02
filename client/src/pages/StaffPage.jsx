import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Alert, fmt } from '../components/ui.jsx';

export default function StaffPage() {
  const { user } = useAuth();
  const [staff, setStaff] = useState([]);
  const [f, setF] = useState({ name: '', email: '', password: '', phone: '', role: 'staff' });
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

  const load = useCallback(() => api('/users/staff').then((d) => setStaff(d.staff)).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function create(e) {
    e.preventDefault();
    setErr(''); setOk('');
    try {
      await api('/auth/staff', { method: 'POST', body: f });
      setOk(`Account created for ${f.name}`);
      setF({ name: '', email: '', password: '', phone: '', role: 'staff' });
      load();
    } catch (x) { setErr(x.message); }
  }

  async function toggle(u) {
    setErr('');
    try {
      await api(`/users/${u._id}/active`, { method: 'PATCH', body: { isActive: !u.isActive } });
      load();
    } catch (x) { setErr(x.message); }
  }

  return (
    <div className="grid-2col">
      <form className="card" onSubmit={create}>
        <h2>Add reception staff</h2>
        <Alert>{err}</Alert>
        <Alert type="success">{ok}</Alert>
        <label>Name<input required value={f.name} onChange={set('name')} /></label>
        <label>Email<input type="email" required value={f.email} onChange={set('email')} /></label>
        <label>Phone<input value={f.phone} onChange={set('phone')} /></label>
        <label>Temporary password<input type="password" required minLength={6} value={f.password} onChange={set('password')} /></label>
        <label>Role
          <select value={f.role} onChange={set('role')}><option value="staff">Staff (reception)</option><option value="admin">Admin</option></select>
        </label>
        <button className="btn primary">Create account</button>
      </form>
      <div className="card scroll">
        <h3>Team</h3>
        <table>
          <thead><tr><th>Name</th><th>Role</th><th>Joined</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {staff.map((u) => (
              <tr key={u._id}>
                <td>{u.name}<br /><small className="muted">{u.email}</small></td>
                <td>{u.role}</td>
                <td>{fmt(u.createdAt)}</td>
                <td>{u.isActive ? '🟢 Active' : '⚪ Disabled'}</td>
                <td>{u._id !== user._id && <button className="btn small ghost" onClick={() => toggle(u)}>{u.isActive ? 'Disable' : 'Enable'}</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
