import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute, { roleHomePath } from './routes/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';
import { LoadingState } from './components/common/StateViews';

import LoginPage from './pages/auth/LoginPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import ProfilePage from './pages/shared/ProfilePage';
import NotificationsPage from './pages/shared/NotificationsPage';

import AdminDashboard from './pages/dashboards/AdminDashboard';
import SupervisorDashboard from './pages/dashboards/SupervisorDashboard';
import InternDashboard from './pages/dashboards/InternDashboard';

import UsersPage from './pages/modules/UsersPage';
import InternshipsPage from './pages/modules/InternshipsPage';
import ProjectsPage from './pages/modules/ProjectsPage';
import TasksPage from './pages/modules/TasksPage';
import WorklogsPage from './pages/modules/WorklogsPage';
import FeedbackPage from './pages/modules/FeedbackPage';
import ReviewsPage from './pages/modules/ReviewsPage';
import AttendancePage from './pages/modules/AttendancePage';
import LeavePage from './pages/modules/LeavePage';
import ReportsPage from './pages/modules/ReportsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20000,
      retry: 1,
    },
  },
});

function RootRedirect() {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#101110]">
        <LoadingState label="Starting Worklog..." />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={roleHomePath(user.role)} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />

      {/* Admin routes */}
      <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
        <Route element={<AppLayout />}>
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/admin/users" element={<UsersPage />} />
          <Route path="/admin/internships" element={<InternshipsPage />} />
          <Route path="/admin/projects" element={<ProjectsPage />} />
          <Route path="/admin/tasks" element={<TasksPage />} />
          <Route path="/admin/attendance" element={<AttendancePage />} />
          <Route path="/admin/leave" element={<LeavePage />} />
          <Route path="/admin/reports" element={<ReportsPage />} />
          <Route path="/admin/settings" element={<ProfilePage />} />
        </Route>
      </Route>

      {/* Supervisor routes */}
      <Route element={<ProtectedRoute allowedRoles={['supervisor']} />}>
        <Route element={<AppLayout />}>
          <Route path="/supervisor/dashboard" element={<SupervisorDashboard />} />
          <Route path="/supervisor/interns" element={<UsersPage />} />
          <Route path="/supervisor/projects" element={<ProjectsPage />} />
          <Route path="/supervisor/tasks" element={<TasksPage />} />
          <Route path="/supervisor/reviews" element={<ReviewsPage />} />
          <Route path="/supervisor/attendance" element={<AttendancePage />} />
          <Route path="/supervisor/leave" element={<LeavePage />} />
          <Route path="/supervisor/reports" element={<ReportsPage />} />
        </Route>
      </Route>

      {/* Intern routes */}
      <Route element={<ProtectedRoute allowedRoles={['intern']} />}>
        <Route element={<AppLayout />}>
          <Route path="/intern/dashboard" element={<InternDashboard />} />
          <Route path="/intern/projects" element={<ProjectsPage />} />
          <Route path="/intern/tasks" element={<TasksPage />} />
          <Route path="/intern/worklogs" element={<WorklogsPage />} />
          <Route path="/intern/worklogs/create" element={<WorklogsPage defaultOpenCreate />} />
          <Route path="/intern/attendance" element={<AttendancePage />} />
          <Route path="/intern/leave" element={<LeavePage />} />
          <Route path="/intern/reports" element={<ReportsPage />} />
          <Route path="/intern/feedback" element={<FeedbackPage />} />
        </Route>
      </Route>

      {/* Shared authenticated routes */}
      <Route element={<ProtectedRoute allowedRoles={['admin', 'supervisor', 'intern']} />}>
        <Route element={<AppLayout />}>
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<RootRedirect />} />
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
