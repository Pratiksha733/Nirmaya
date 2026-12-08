import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Button from '../components/Button';
import Card from '../components/Card';
import SectionHeader from '../components/SectionHeader';
import { authApi } from '../services/api';

function RegisterPage({ onAuthenticate }) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();
    const phoneDigits = trimmedPhone.replace(/\D/g, '');

    if (!trimmedName || !trimmedEmail || !trimmedPhone || !password || !confirmPassword) {
      setError('Please complete all required registration fields.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (phoneDigits.length < 10) {
      setError('Please enter a valid 10-digit phone number.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const response = await authApi.register({
        name: trimmedName,
        email: trimmedEmail,
        phone: trimmedPhone,
        password,
      });
      const user = await onAuthenticate(response);
      navigate(user.role === 'patient' ? '/appointments' : '/staff');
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
            eyebrow="Create Patient Account"
            title="Register with AarogyaCare"
            subtitle="Create your patient account to manage appointments and your profile."
          />

          <form onSubmit={handleSubmit} noValidate>
            {error && (
              <div className="alert alert-error" style={{ marginBottom: '1rem' }} role="alert">
                {error}
              </div>
            )}

            <div className="form-grid" style={{ marginBottom: '1.25rem' }}>
              <div className="form-group full">
                <label htmlFor="register-name" className="form-label">
                  Full Name
                </label>
                <input
                  id="register-name"
                  type="text"
                  className="form-control"
                  placeholder="Enter your full name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>

              <div className="form-group">
                <label htmlFor="register-email" className="form-label">
                  Email Address
                </label>
                <input
                  id="register-email"
                  type="email"
                  className="form-control"
                  placeholder="Enter your email address"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>

              <div className="form-group">
                <label htmlFor="register-phone" className="form-label">
                  Phone Number
                </label>
                <input
                  id="register-phone"
                  type="tel"
                  className="form-control"
                  placeholder="Enter your phone number"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                />
              </div>

              <div className="form-group">
                <label htmlFor="register-password" className="form-label">
                  Password
                </label>
                <input
                  id="register-password"
                  type="password"
                  className="form-control"
                  placeholder="Minimum 6 characters"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>

              <div className="form-group">
                <label htmlFor="register-confirm-password" className="form-label">
                  Confirm Password
                </label>
                <input
                  id="register-confirm-password"
                  type="password"
                  className="form-control"
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              style={{ width: '100%' }}
              disabled={submitting}
            >
              {submitting ? 'Creating Account…' : 'Create Account'}
            </Button>
          </form>

          <p className="text-muted auth-footer-text">
            Already registered?{' '}
            <Link to="/login" className="text-forest" style={{ fontWeight: 700 }}>
              Sign in here
            </Link>
          </p>
        </Card>
      </div>
    </section>
  );
}

export default RegisterPage;
