import { useEffect, useState } from 'react';
import Button from '../components/Button';
import Card from '../components/Card';
import SectionHeader from '../components/SectionHeader';
import { dashboardApi } from '../services/api';

function HospitalAdminPage({ user }) {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    dashboardApi.getHospital()
      .then((response) => {
        if (active) setDashboard(response);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user.hospitalId, refresh]);

  const hospital = dashboard?.hospital;
  const statistics = dashboard?.statistics;

  return (
    <section className="section">
      <div className="container">
        <SectionHeader
          eyebrow="Hospital Administration"
          title="Your Hospital"
          subtitle="View the registration status for the hospital associated with your account."
        />
        {loading && <p className="text-muted">Loading hospital details…</p>}
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        {error && (
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => setRefresh((current) => current + 1)}
          >
            Retry dashboard
          </Button>
        )}
        {hospital && (
          <>
            <Card variant="sage">
              <span className="pill pill-primary">Hospital-specific dashboard</span>
              <h2>{hospital.name}</h2>
              <p>{hospital.city}, {hospital.state} · {hospital.timezone}</p>
              <p>
                Approval status: <strong>{hospital.approvalStatus}</strong>
                {hospital.isActive ? ' · Active' : ' · Inactive'}
              </p>
            </Card>
            <div className="hero-stats">
              <div className="stat-box">
                <span className="stat-value">{statistics?.doctors.total ?? '—'}</span>
                <span className="stat-label">Associated Doctors</span>
              </div>
              <div className="stat-box">
                <span className="stat-value">{statistics?.doctors.active ?? '—'}</span>
                <span className="stat-label">Active Associations</span>
              </div>
              <div className="stat-box">
                <span className="stat-value">{statistics?.appointments.today ?? '—'}</span>
                <span className="stat-label">Today&apos;s Appointments</span>
              </div>
              <div className="stat-box">
                <span className="stat-value">{statistics?.appointments.upcoming ?? '—'}</span>
                <span className="stat-label">Upcoming Appointments</span>
              </div>
              <div className="stat-box">
                <span className="stat-value">{statistics?.appointments.completed ?? '—'}</span>
                <span className="stat-label">Completed</span>
              </div>
              <div className="stat-box">
                <span className="stat-value">{statistics?.appointments.cancelled ?? '—'}</span>
                <span className="stat-label">Cancelled</span>
              </div>
            </div>
            {statistics && (
              <Card className="dashboard-section">
                <h2>Appointment Status</h2>
                <div className="filter-pills" aria-label="Hospital appointment totals by status">
                  {Object.entries(statistics.appointments.statusCounts).map(([label, count]) => (
                    <span className="filter-pill" key={label}>{label}: {count}</span>
                  ))}
                </div>
              </Card>
            )}
            {hospital.approvalStatus === 'pending' && (
              <p className="text-muted">Public listing and hospital operations unlock after approval.</p>
            )}
            {hospital.approvalStatus === 'approved' && hospital.isActive && (
              <div className="nav-actions">
                <Button to="/hospital/doctors" variant="outline">
                  Manage Hospital Doctors
                </Button>
                <Button to="/hospital/appointments" variant="primary">
                  Manage Appointments
                </Button>
              </div>
            )}
            <div className="form-grid dashboard-section">
              <Card>
                <div className="toolbar">
                  <h2>Doctors at {hospital.name}</h2>
                  {hospital.approvalStatus === 'approved' && hospital.isActive && (
                    <Button to="/hospital/doctors" variant="outline">View all</Button>
                  )}
                </div>
                {dashboard.doctorAssociations.length === 0 ? (
                  <p className="text-muted">No doctor associations found.</p>
                ) : dashboard.doctorAssociations.map((association) => (
                  <div className="card-footer" key={association._id}>
                    <span>
                      {association.doctorId?.name || 'Doctor'} ·{' '}
                      {association.doctorId?.specialization || 'Specialty unavailable'} ·{' '}
                      {association.status}
                    </span>
                    <strong>₹{association.consultationFee}</strong>
                  </div>
                ))}
              </Card>
              <Card>
                <div className="toolbar">
                  <h2>Today&apos;s Appointments</h2>
                  {hospital.approvalStatus === 'approved' && hospital.isActive && (
                    <Button to="/hospital/appointments" variant="outline">View queue</Button>
                  )}
                </div>
                {dashboard.todayAppointments.length === 0 ? (
                  <p className="text-muted">No appointments scheduled today.</p>
                ) : dashboard.todayAppointments.map((appointment) => (
                  <div className="card-footer" key={appointment._id}>
                    <span>
                      {appointment.time} · {appointment.patientId?.name || 'Patient'} ·{' '}
                      {appointment.doctorId?.name || 'Doctor'}
                    </span>
                    <strong>{appointment.status}</strong>
                  </div>
                ))}
              </Card>
              <Card>
                <div className="toolbar">
                  <h2>Upcoming Appointments</h2>
                  {hospital.approvalStatus === 'approved' && hospital.isActive && (
                    <Button to="/hospital/appointments" variant="outline">View queue</Button>
                  )}
                </div>
                {dashboard.upcomingAppointments.length === 0 ? (
                  <p className="text-muted">No upcoming appointments.</p>
                ) : dashboard.upcomingAppointments.map((appointment) => (
                  <div className="card-footer" key={appointment._id}>
                    <span>
                      {appointment.date} {appointment.time} ·{' '}
                      {appointment.patientId?.name || 'Patient'} ·{' '}
                      {appointment.doctorId?.name || 'Doctor'}
                    </span>
                    <strong>{appointment.status}</strong>
                  </div>
                ))}
              </Card>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export default HospitalAdminPage;
