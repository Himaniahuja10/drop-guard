import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Intake from './pages/Intake.jsx';
import Pending from './pages/Pending.jsx';
import Pickup from './pages/Pickup.jsx';
import Risk from './pages/Risk.jsx';
import Analytics from './pages/Analytics.jsx';
import AuditLogs from './pages/AuditLogs.jsx';
import StaffPage from './pages/StaffPage.jsx';
import MyPackages from './pages/MyPackages.jsx';
import Inbox from './pages/Inbox.jsx';

function Protected({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="center muted">Loading…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function Home() {
  const { user } = useAuth();
  return <Navigate to={user.role === 'resident' ? '/my-packages' : '/pending'} replace />;
}

const STAFF = ['staff', 'admin'];
const guard = (roles, el) => <Protected roles={roles}>{el}</Protected>;

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Home />} />
        <Route path="pending" element={guard(STAFF, <Pending />)} />
        <Route path="intake" element={guard(STAFF, <Intake />)} />
        <Route path="pickup" element={guard(STAFF, <Pickup />)} />
        <Route path="flagged" element={guard(STAFF, <Risk />)} />
        <Route path="analytics" element={guard(STAFF, <Analytics />)} />
        <Route path="audit" element={guard(['admin'], <AuditLogs />)} />
        <Route path="staff" element={guard(['admin'], <StaffPage />)} />
        <Route path="my-packages" element={guard(['resident'], <MyPackages />)} />
        <Route path="inbox" element={guard(['resident'], <Inbox />)} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
