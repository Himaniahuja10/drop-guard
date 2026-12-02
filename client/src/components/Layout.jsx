import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

const LINKS = {
  staff: [['/pending', 'Pending'], ['/intake', 'Record package'], ['/pickup', 'Pickup'], ['/flagged', 'Flagged'], ['/analytics', 'Analytics']],
  admin: [['/pending', 'Pending'], ['/intake', 'Record package'], ['/pickup', 'Pickup'], ['/flagged', 'Flagged'], ['/analytics', 'Analytics'], ['/audit', 'Audit log'], ['/staff', 'Staff']],
  resident: [['/my-packages', 'My packages'], ['/inbox', 'Notifications']],
};

export default function Layout() {
  const { user, logout } = useAuth();
  return (
    <>
      <header className="topbar">
        <strong className="brand">📦 Package Desk</strong>
        <nav>
          {LINKS[user.role].map(([to, label]) => (
            <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'active' : '')}>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="who">
          <span>
            {user.name} <small className="muted">({user.role})</small>
          </span>
          <button className="btn small ghost" onClick={logout}>Logout</button>
        </div>
      </header>
      <main className="container">
        <Outlet />
      </main>
    </>
  );
}
