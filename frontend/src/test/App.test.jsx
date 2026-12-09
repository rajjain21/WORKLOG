import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import LoginPage from '../pages/auth/LoginPage';
import ProtectedRoute from '../routes/ProtectedRoute';
import StatusBadge from '../components/common/StatusBadge';
import StatCard from '../components/dashboard/StatCard';
import AuthTransitionOverlay from '../components/common/AuthTransitionOverlay';

const mockLogin = vi.fn();
let mockAuthValue = {
  user: null,
  isLoading: false,
  login: mockLogin,
  logout: vi.fn(),
  refreshUser: vi.fn(),
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuthValue,
}));

function renderWithProviders(ui, initialEntries = ['/login']) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Worklog Frontend Core Tests', () => {
  beforeEach(() => {
    mockLogin.mockReset();
    mockAuthValue = {
      user: null,
      isLoading: false,
      login: mockLogin,
      logout: vi.fn(),
      refreshUser: vi.fn(),
    };
  });

  it('validates empty login form and displays Zod errors', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />);

    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText(/enter a valid email address/i)).toBeInTheDocument();
    expect(await screen.findByText(/password is required/i)).toBeInTheDocument();
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('fills demo credentials and submits login', async () => {
    const user = userEvent.setup();
    mockLogin.mockResolvedValueOnce({ id: '1', role: 'intern', full_name: 'Raj Patel' });

    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/intern/dashboard" element={<div>Intern Home</div>} />
      </Routes>
    );

    await user.click(screen.getByRole('button', { name: /intern \(raj\)/i }));
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('raj@worklog.io', 'Intern@123!');
    });
    expect(await screen.findByText('Intern Home')).toBeInTheDocument();
  });

  it('redirects unauthenticated users from protected routes to /login', () => {
    renderWithProviders(
      <Routes>
        <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
          <Route path="/admin/dashboard" element={<div>Admin Secret</div>} />
        </Route>
        <Route path="/login" element={<div>Login Screen</div>} />
      </Routes>,
      ['/admin/dashboard']
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
    expect(screen.queryByText('Admin Secret')).not.toBeInTheDocument();
  });

  it('blocks intern from accessing admin protected route', () => {
    mockAuthValue.user = { id: '2', role: 'intern', full_name: 'Raj Patel' };
    renderWithProviders(
      <Routes>
        <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
          <Route path="/admin/dashboard" element={<div>Admin Secret</div>} />
        </Route>
        <Route path="/intern/dashboard" element={<div>Intern Dashboard</div>} />
      </Routes>,
      ['/admin/dashboard']
    );

    expect(screen.getByText('Intern Dashboard')).toBeInTheDocument();
    expect(screen.queryByText('Admin Secret')).not.toBeInTheDocument();
  });

  it('renders StatusBadge and StatCard accurately', () => {
    render(
      <div>
        <StatusBadge value="changes_requested" />
        <StatCard title="Logged Hours" value="42.5h" subtitle="This month" />
      </div>
    );

    expect(screen.getByText('Changes Requested')).toBeInTheDocument();
    expect(screen.getByText('Logged Hours')).toBeInTheDocument();
    expect(screen.getByText('42.5h')).toBeInTheDocument();
  });

  it('renders diagonal parallax overlay for both login and logout transitions', () => {
    const { rerender } = render(
      <AuthTransitionOverlay transition={{ mode: 'login', userName: 'Raj Patel', role: 'intern' }} />
    );
    expect(screen.getByLabelText('Entering workspace')).toBeInTheDocument();
    expect(screen.getByText('Welcome, Raj Patel')).toBeInTheDocument();
    expect(
      screen.getByText('Intern Portal • Manage Work • Track Progress')
    ).toBeInTheDocument();

    rerender(<AuthTransitionOverlay transition={{ mode: 'logout' }} />);
    expect(screen.getByLabelText('Signing out')).toBeInTheDocument();
    expect(screen.getByText('Session Closed Safely')).toBeInTheDocument();
  });
});
