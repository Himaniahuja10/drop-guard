import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Alert } from '../components/ui.jsx';

const DEMO = [
  ['Admin', 'admin@demo.com', 'admin123'],
  ['Staff', 'staff1@demo.com', 'staff123'],
  ['Resident', 'aarav@demo.com', 'resident123'],
];

export default function Login() {
  const { user, login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '', unit: '', phone: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      if (mode === 'login') await login(f.email, f.password);
      else await register(f);
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <form className="card login" onSubmit={submit}>
        <h2>📦 Package Desk</h2>
        <div className="tabs">
          <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>Login</button>
          <button type="button" className={mode === 'register' ? 'on' : ''} onClick={() => setMode('register')}>Resident sign-up</button>
        </div>
        <Alert>{err}</Alert>
        {mode === 'register' && (
          <>
            <label>Full name<input required value={f.name} onChange={set('name')} /></label>
            <label>Flat / room / desk no.<input required value={f.unit} onChange={set('unit')} placeholder="A-101" /></label>
            <label>Phone<input value={f.phone} onChange={set('phone')} placeholder="For SMS alerts" /></label>
          </>
        )}
        <label>Email<input type="email" required value={f.email} onChange={set('email')} /></label>
        <label>Password<input type="password" required minLength={6} value={f.password} onChange={set('password')} /></label>
        <button className="btn primary" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Login' : 'Create account'}</button>
        {mode === 'login' && (
          <div className="demo">
            <small className="muted">Demo accounts:</small>
            {DEMO.map(([label, email, password]) => (
              <button type="button" key={label} className="btn small ghost" onClick={() => setF({ ...f, email, password })}>{label}</button>
            ))}
          </div>
        )}
      </form>
    </div>
  );
}
