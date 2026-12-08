import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Button from '../components/Button';
import Card from '../components/Card';
import SectionHeader from '../components/SectionHeader';
import { authApi } from '../services/api';

const ROLES = [
  { value: 'patient', label: 'Patient' },
  { value: 'staff', label: 'Clinic Staff' },
  { value: 'hospitalAdmin', label: 'Hospital Admin' },
  { value: 'platformAdmin', label: 'Platform Admin' },
];

function LoginPage({ onAuthenticate, onLogout }) {
  const navigate = useNavigate();
  const [role, setRole] = useState('patient');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const response = await authApi.login({
        email: trimmedEmail,
        password,
      });
      const user = await onAuthenticate(response);
      const selectedRoleMatches =
        role === 'staff'
          ? user.role === 'staff' || user.role === 'doctor'
          : user.role === role;

      if (!selectedRoleMatches) {
        await onLogout();
        setError('This account does not have access to the selected portal.');
        return;
      }

      const destination =
        user.role === 'patient'
          ? '/appointments'
          : user.role === 'hospitalAdmin'
            ? '/hospital'
            : user.role === 'platformAdmin'
              ? '/platform/hospitals'
              : '/staff';
      navigate(destination);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="section">
      <div className="container auth-shell">
        <Card elevated className="auth-card">
          <SectionHeader
            eyebrow="Secure Portal Access"
            title="Sign In to AarogyaCare"
            subtitle="Sign in with your registered account to access your portal."
          />

          <form onSubmit={handleSubmit} noValidate>
            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <span className="form-label">Select Portal</span>
              <div className="role-selector" role="group" aria-label="Select portal">
                {ROLES.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`role-option-btn ${role === option.value ? 'active' : ''}`}
                    onClick={() => setRole(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
                {error}
              </div>
            )}

            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label htmlFor="login-email" className="form-label">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                className="form-control"
                placeholder="Enter your email address"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>

            <div className="form-group" style={{ marginBottom: '1.25rem' }}>
              <label htmlFor="login-password" className="form-label">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                className="form-control"
                placeholder="Enter your password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              style={{ width: '100%' }}
              disabled={submitting}
            >
              {submitting
                ? 'Signing In…'
                : `Login as ${ROLES.find((option) => option.value === role).label}`}
            </Button>
          </form>

          <p className="text-muted auth-footer-text">
            Don&apos;t have an account?{' '}
            <Link to="/register" className="text-forest" style={{ fontWeight: 700 }}>
              Register here
            </Link>
          </p>
          <p className="text-muted auth-footer-text">
            Registering a hospital?{' '}
            <Link to="/hospitals/register" className="text-forest" style={{ fontWeight: 700 }}>
              Submit a hospital application
            </Link>
          </p>
        </Card>
      </div>
    </section>
  );
}

export default LoginPage;
