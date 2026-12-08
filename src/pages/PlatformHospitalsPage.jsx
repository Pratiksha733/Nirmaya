import { useCallback, useEffect, useState } from 'react';
import Button from '../components/Button';
import Card from '../components/Card';
import SectionHeader from '../components/SectionHeader';
import { dashboardApi, hospitalsApi } from '../services/api';

function PlatformHospitalsPage() {
  const [hospitals, setHospitals] = useState([]);
  const [statistics, setStatistics] = useState(null);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statisticsLoading, setStatisticsLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState('');
  const [error, setError] = useState('');
  const [statisticsError, setStatisticsError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');
  const [active, setActive] = useState('All');
  const [page, setPage] = useState(1);

  const loadHospitals = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const response = await hospitalsApi.getAllAdmin({
        page,
        limit: 8,
        search,
        status,
        active,
      });
      setHospitals(response.hospitals || []);
      setPagination(response.pagination);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [page, search, status, active]);

  useEffect(() => {
    loadHospitals();
  }, [loadHospitals]);

  const loadStatistics = useCallback(async () => {
    setStatisticsError('');
    setStatisticsLoading(true);
    try {
      const response = await dashboardApi.getPlatform();
      setStatistics(response.statistics);
    } catch (requestError) {
      setStatisticsError(requestError.message);
    } finally {
      setStatisticsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatistics();
  }, [loadStatistics]);

  const review = async (hospitalId, action) => {
    setUpdatingId(hospitalId);
    setError('');
    try {
      if (action === 'approve') {
        await hospitalsApi.approve(hospitalId);
        setHospitals((current) =>
          current.map((hospital) =>
            hospital._id === hospitalId
              ? { ...hospital, approvalStatus: 'approved', isActive: true }
              : hospital
          )
        );
      } else {
        await hospitalsApi.reject(hospitalId);
        setHospitals((current) =>
          current.map((hospital) =>
            hospital._id === hospitalId
              ? { ...hospital, approvalStatus: 'rejected', isActive: false }
              : hospital
          )
        );
      }
      await Promise.all([loadHospitals(), loadStatistics()]);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setUpdatingId('');
    }
  };
  const statisticValue = (value) =>
    statisticsLoading || statisticsError ? '—' : value ?? 0;

  return (
    <section className="section">
      <div className="container">
        <SectionHeader
          eyebrow="Platform Administration"
          title="Hospital Registry"
          subtitle="Platform-wide hospital, doctor, patient, and appointment totals, with searchable hospital registration records."
        />
        {statisticsError && (
          <div className="alert alert-error" role="alert">{statisticsError}</div>
        )}
        {statisticsError && (
          <Button
            type="button"
            variant="outline"
            disabled={statisticsLoading}
            onClick={loadStatistics}
          >
            Retry statistics
          </Button>
        )}
        <div className="hero-stats">
          <div className="stat-box">
            <span className="stat-value">{statisticValue(statistics?.hospitals.total)}</span>
            <span className="stat-label">Total Hospitals</span>
          </div>
          <div className="stat-box">
            <span className="stat-value">{statisticValue(statistics?.hospitals.approved)}</span>
            <span className="stat-label">Approved Hospitals</span>
          </div>
          <div className="stat-box">
            <span className="stat-value">{statisticValue(statistics?.hospitals.pending)}</span>
            <span className="stat-label">Pending Hospitals</span>
          </div>
          <div className="stat-box">
            <span className="stat-value">{statisticValue(statistics?.hospitals.active)}</span>
            <span className="stat-label">Active Hospitals</span>
          </div>
          <div className="stat-box">
            <span className="stat-value">{statisticValue(statistics?.hospitals.inactive)}</span>
            <span className="stat-label">Inactive Hospitals</span>
          </div>
          <div className="stat-box">
            <span className="stat-value">{statisticValue(statistics?.doctors.total)}</span>
            <span className="stat-label">Registered Doctors</span>
          </div>
          <div className="stat-box">
            <span className="stat-value">{statisticValue(statistics?.patients.total)}</span>
            <span className="stat-label">Registered Patients</span>
          </div>
          <div className="stat-box">
            <span className="stat-value">{statisticValue(statistics?.appointments.total)}</span>
            <span className="stat-label">Appointments</span>
          </div>
        </div>
        {statistics && (
          <Card className="dashboard-section">
            <h2>Appointment Status</h2>
            <div className="filter-pills" aria-label="Appointment totals by status">
              {Object.entries(statistics.appointments.statusCounts).map(([label, count]) => (
                <span className="filter-pill" key={label}>{label}: {count}</span>
              ))}
            </div>
          </Card>
        )}
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <div className="form-grid" style={{ marginBottom: '1.25rem' }}>
          <div className="form-group">
            <label htmlFor="hospitalSearch">Search hospitals</label>
            <input
              id="hospitalSearch"
              className="form-control"
              value={search}
              onChange={(event) => {
                setPage(1);
                setSearch(event.target.value);
              }}
              placeholder="Name, city, state, email, registration"
            />
          </div>
          <div className="form-group">
            <label htmlFor="approvalFilter">Approval</label>
            <select
              id="approvalFilter"
              className="form-control"
              value={status}
              onChange={(event) => {
                setPage(1);
                setStatus(event.target.value);
              }}
            >
              <option>All</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="activeFilter">Activity</label>
            <select
              id="activeFilter"
              className="form-control"
              value={active}
              onChange={(event) => {
                setPage(1);
                setActive(event.target.value);
              }}
            >
              <option>All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>
        {loading && <p className="text-muted">Loading hospitals…</p>}
        {!loading && hospitals.length === 0 && !error && (
          <Card><p className="text-muted">No hospitals match these filters.</p></Card>
        )}
        <div className="form-grid">
          {hospitals.map((hospital) => (
            <Card key={hospital._id}>
              <h3>{hospital.name}</h3>
              <p>{hospital.address}, {hospital.city}, {hospital.state}</p>
              <p>
                {hospital.contactPhone} · {hospital.contactEmail}
              </p>
              <p className="text-muted">
                {hospital.registrationType}: {hospital.registrationNumber}
              </p>
              <p>
                Approval: <strong>{hospital.approvalStatus}</strong> ·{' '}
                {hospital.isActive ? 'Active' : 'Inactive'}
              </p>
              {hospital.approvalStatus === 'pending' && (
                <div className="nav-actions">
                  <Button
                    type="button"
                    variant="primary"
                    disabled={Boolean(updatingId)}
                    onClick={() => review(hospital._id, 'approve')}
                  >
                    {updatingId === hospital._id ? 'Saving…' : 'Approve'}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    disabled={Boolean(updatingId)}
                    onClick={() => review(hospital._id, 'reject')}
                  >
                    Reject
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
        {pagination?.totalPages > 1 && (
          <div className="toolbar" aria-label="Hospital pages">
            <Button
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </Button>
            <span className="text-muted">
              Page {pagination.page} of {pagination.totalPages} · {pagination.total} hospitals
            </span>
            <Button
              variant="outline"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

export default PlatformHospitalsPage;
