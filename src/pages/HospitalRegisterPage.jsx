import { useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../components/Button';
import Card from '../components/Card';
import SectionHeader from '../components/SectionHeader';
import { hospitalsApi } from '../services/api';

const FIELDS = [
  { name: 'name', label: 'Hospital name' },
  { name: 'address', label: 'Street address' },
  { name: 'city', label: 'City' },
  { name: 'state', label: 'State' },
  { name: 'timezone', label: 'IANA timezone (e.g. Asia/Kolkata)' },
  { name: 'contactPhone', label: 'Hospital contact phone', type: 'tel' },
  { name: 'contactEmail', label: 'Hospital contact email', type: 'email' },
  { name: 'registrationNumber', label: 'Registration number' },
  { name: 'registrationType', label: 'Registration authority or type' },
  { name: 'adminName', label: 'Hospital administrator name' },
  { name: 'adminEmail', label: 'Hospital administrator email', type: 'email' },
  { name: 'adminPassword', label: 'Hospital administrator password', type: 'password' },
];

const EMPTY_FORM = {
  ...Object.fromEntries(FIELDS.map(({ name }) => [name, ''])),
  timezone: 'Asia/Kolkata',
};

function HospitalRegisterPage() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await hospitalsApi.register(form);
      setSubmitted(true);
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
            eyebrow="Join the Care Network"
            title="Register Your Hospital"
            subtitle="Submit your hospital and registration details for platform review."
          />
          {submitted ? (
            <div role="status">
              <div className="alert alert-success">
                Registration submitted. Your hospital is pending platform administrator approval.
              </div>
              <p className="text-muted">
                The hospital administrator can sign in to check the application status. Hospital operations and public listing unlock after approval.{' '}
                <Link to="/login" className="text-forest">Go to login</Link>
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              {error && <div className="alert alert-error" role="alert">{error}</div>}
              <div className="form-grid" style={{ marginBottom: '1.25rem' }}>
                {FIELDS.map(({ name, label, type = 'text' }) => (
                  <div className="form-group" key={name}>
                    <label className="form-label" htmlFor={`hospital-${name}`}>{label}</label>
                    <input
                      id={`hospital-${name}`}
                      className="form-control"
                      type={type}
                      minLength={type === 'password' ? 6 : undefined}
                      required
                      value={form[name]}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, [name]: event.target.value }))
                      }
                    />
                  </div>
                ))}
              </div>
              <Button type="submit" variant="primary" size="lg" disabled={submitting}>
                {submitting ? 'Submitting…' : 'Submit for Approval'}
              </Button>
            </form>
          )}
        </Card>
      </div>
    </section>
  );
}

export default HospitalRegisterPage;
