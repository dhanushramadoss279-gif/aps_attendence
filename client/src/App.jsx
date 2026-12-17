import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import AppLayout from './layouts/AppLayout';
import { Spinner } from './components/ui';
import Login from './pages/Login';
import Setup from './pages/Setup';
import { ForgotPassword, ForceChangePassword } from './pages/PasswordPages';
import Dashboard from './pages/Dashboard';
import UsersPage from './pages/UsersPage';
import ProjectsPage from './pages/ProjectsPage';
import MarkAttendance from './pages/MarkAttendance';
import AttendanceRecords from './pages/AttendanceRecords';
import MonthlyHistory from './pages/MonthlyHistory';
import MyAttendance from './pages/MyAttendance';
import WorkerDetail from './pages/WorkerDetail';
import EngineerMonitoring, { EngineerDetail } from './pages/EngineerMonitoring';
import Reports from './pages/Reports';
import SettingsPage from './pages/SettingsPage';
import Profile from './pages/Profile';
import NotFound from './pages/NotFound';

function Protected({ roles, children }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner label="Loading your workspace…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (user.mustChangePassword && loc.pathname !== '/change-password') return <Navigate to="/change-password" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

const M = ['owner', 'admin'];

export default function App() {
  const { loading, setupRequired, user } = useAuth();
  if (loading) return <Spinner label="Loading…" />;
  return (
    <Routes>
      <Route path="/login" element={setupRequired ? <Navigate to="/setup" replace /> : user ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/setup" element={setupRequired ? <Setup /> : <Navigate to="/login" replace />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<Navigate to="/forgot-password" replace />} />
      <Route path="/change-password" element={<Protected><ForceChangePassword /></Protected>} />
      <Route element={<Protected><AppLayout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="admins" element={<Protected roles={['owner']}><UsersPage role="admin" /></Protected>} />
        <Route path="engineers" element={<Protected roles={M}><UsersPage role="engineer" /></Protected>} />
        <Route path="workers" element={<Protected roles={M}><UsersPage role="worker" /></Protected>} />
        <Route path="workers/:id" element={<Protected roles={[...M, 'engineer']}><WorkerDetail /></Protected>} />
        <Route path="my-workers" element={<Protected roles={['engineer']}><UsersPage role="worker" readOnly /></Protected>} />
        <Route path="projects" element={<Protected roles={M}><ProjectsPage /></Protected>} />
        <Route path="attendance" element={<Protected roles={M}><AttendanceRecords /></Protected>} />
        <Route path="mark" element={<Protected roles={[...M, 'engineer']}><MarkAttendance /></Protected>} />
        <Route path="history" element={<Protected roles={['engineer']}><AttendanceRecords /></Protected>} />
        <Route path="monitoring" element={<Protected roles={M}><EngineerMonitoring /></Protected>} />
        <Route path="monitoring/:id" element={<Protected roles={M}><EngineerDetail /></Protected>} />
        <Route path="reports" element={<Protected roles={[...M, 'engineer']}><Reports /></Protected>} />
        <Route path="monthly" element={<MonthlyHistory />} />
        <Route path="my-attendance" element={<Protected roles={['worker']}><MyAttendance /></Protected>} />
        <Route path="settings" element={<Protected roles={M}><SettingsPage /></Protected>} />
        <Route path="profile" element={<Profile />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
