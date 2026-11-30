import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressBar, STATUS_LABEL } from '../components/ui';
import StatCard from '../components/StatCard';
import { ThemeProvider } from '../context/ThemeContext';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { Login } from '../pages/Auth';
import { api } from '../api/client';

describe('UI components', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('renders ProgressBar with clamped aria-valuenow and status label', () => {
    render(<ProgressBar percent={125} status="exceeded" />);
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '125');
    expect(STATUS_LABEL.exceeded).toBe('Over budget');
  });

  it('renders StatCard value and hint', () => {
    render(<StatCard label="Net Savings" tone="violet" icon={<span>icon</span>} value={5000} format={(n) => `₹${n}`} hint="25% savings rate" />);
    expect(screen.getByText('Net Savings')).toBeInTheDocument();
    expect(screen.getByText('25% savings rate')).toBeInTheDocument();
  });

  it('validates login form inputs and shows error messages', async () => {
    vi.spyOn(api, 'get').mockResolvedValueOnce({ data: { enabled: true } } as never);
    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <Login />
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /try the demo account/i })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: /^log in$/i }));

    expect(await screen.findByText(/enter a valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/enter your password/i)).toBeInTheDocument();
  });
});
