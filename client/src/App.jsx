import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import PropTypes from 'prop-types';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import StudentDashboard from './pages/StudentDashboard';
import AdminDashboard from './pages/AdminDashboard';
import AdminLoginPage from './pages/AdminLoginPage';
import TermsPage from './pages/TermsPage';
import HistoryPage from './pages/HistoryPage';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './context/useAuth';

const PrivateRoute = ({ role }) => {
  const token = localStorage.getItem('token');
  const userStr = localStorage.getItem('user');

  if (!token || !userStr) {
    return <Navigate to={role === 'admin' ? '/admin/login' : '/login'} replace />;
  }

  let user = null;
  try {
    user = JSON.parse(userStr);
  } catch {
    return <Navigate to="/login" replace />;
  }

  if (role && user?.role !== role) return <Navigate to="/" replace />;

  return <Outlet />;
};

const GoogleProtectedRoute = () => {
  const { firebaseUser, authLoading } = useAuth();
  if (authLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-4">
        <span className="x8-ld-gift"><i className="x8-ld-gift__lid" /><i className="x8-ld-gift__box" /></span>
        <span className="x8-h4">Loading session...</span>
      </div>
    );
  }
  if (!firebaseUser) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
};

function App() {
  return (
    <AuthProvider>
      <Router>
        {/* Global Pixel Winter Night Backdrop */}
        <div className="fixed inset-0 -z-10 pointer-events-none overflow-hidden x8-bg-sky" aria-hidden="true">
          <div className="x8-bg-stars" />
          <div className="x8-bg-snow x8-bg-snow--slow" />
          <div className="x8-bg-vignette" />
        </div>

        <div className="min-h-screen relative overflow-x-hidden">
          <Routes>
            {/* Public Routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/admin/login" element={<AdminLoginPage />} />

            {/* Authenticated Registration Route */}
            <Route element={<GoogleProtectedRoute />}>
              <Route path="/register" element={<RegisterPage />} />
            </Route>

            {/* Legacy registration paths redirect cleanly */}
            <Route path="/complete-profile" element={<Navigate to="/register" replace />} />
            <Route path="/verify" element={<Navigate to="/login" replace />} />
            <Route path="/verify-email" element={<Navigate to="/login" replace />} />

            {/* Protected Student Routes */}
            <Route element={<PrivateRoute role="student" />}>
              <Route path="/student/dashboard" element={<StudentDashboard />} />
            </Route>

            {/* Protected Admin Routes */}
            <Route element={<PrivateRoute role="admin" />}>
              <Route path="/admin/dashboard" element={<AdminDashboard />} />
            </Route>

            {/* Default Redirect */}
            <Route path="/" element={<Navigate to="/login" replace />} />
          </Routes>
        </div>
      </Router>
    </AuthProvider>
  );
}

PrivateRoute.propTypes = {
  role: PropTypes.string,
};

export default App;
