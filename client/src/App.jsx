import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import PropTypes from 'prop-types';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import StudentDashboard from './pages/StudentDashboard';
import AdminDashboard from './pages/AdminDashboard';
import AdminLoginPage from './pages/AdminLoginPage';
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
      <div className="min-h-screen flex items-center justify-center bg-christmas-white text-gray-600">
        Loading authentication...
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
        <div className="min-h-screen bg-christmas-white font-sans text-gray-900 relative">
          <Routes>
            {/* Public Routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/admin/login" element={<AdminLoginPage />} />

            {/* Google-Authenticated Registration Route */}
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
          <footer className="text-center text-xs text-gray-400 py-3">
            Secret Santa CEK • v2.2.0
          </footer>
        </div>
      </Router>
    </AuthProvider>
  );
}

PrivateRoute.propTypes = {
  role: PropTypes.string,
};

export default App;
