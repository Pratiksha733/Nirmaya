import { useEffect, useState } from 'react';
import Card from '../components/Card';
import SectionHeader from '../components/SectionHeader';
import { doctorsApi } from '../services/api';

function PlatformDoctorsPage() {
  const [doctors, setDoctors] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [activityFilter, setActivityFilter] = useState('All');
  const [page, setPage] = useState(1);

  useEffect(() => {
    let isCurrent = true;
    setLoading(true);
    setError('');
    doctorsApi.getPlatformDoctors({
      page,
      limit: 12,
      search,
      active: activityFilter,
    })
      .then((response) => {
        if (isCurrent) {
          setDoctors(response.doctors || []);
          setPagination(response.pagination);
        }
      })
      .catch((requestError) => {
        if (isCurrent) setError(requestError.message);
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [page, search, activityFilter]);

  return (
    <section className="section">
      <div className="container">
        <SectionHeader
          eyebrow="Platform Administration"
          title="Platform Doctor Directory"
          subtitle="Search and review registered doctor profiles and their hospital associations."
        />
        {loading && <p className="text-muted">Loading doctors…</p>}
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        {!loading && !error && doctors.length === 0 && (
          <Card><p className="text-muted">No doctor profiles match these filters.</p></Card>
        )}
        <div className="form-grid" style={{ marginBottom: '1.25rem' }}>
          <div className="form-group">
            <label htmlFor="doctorSearch">Search doctors</label>
            <input
              id="doctorSearch"
              className="form-control"
              value={search}
              onChange={(event) => {
                setPage(1);
                setSearch(event.target.value);
              }}
              placeholder="Name, specialization, qualification, email"
            />
          </div>
          <div className="form-group">
            <label htmlFor="doctorActiveFilter">Profile status</label>
            <select
              id="doctorActiveFilter"
              className="form-control"
              value={activityFilter}
              onChange={(event) => {
                setPage(1);
                setActivityFilter(event.target.value);
              }}
            >
              <option>All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>
        {pagination && (
          <p className="text-muted">
            {pagination.total} registered doctors
          </p>
        )}
        <div className="form-grid">
          {doctors.map((doctor) => (
            <Card key={doctor._id}>
              <h3>{doctor.name}</h3>
              <p>{doctor.specialization} · {doctor.qualification}</p>
              <p>{doctor.experience} years experience</p>
              <p className="text-muted">
                {doctor.contactPhone || 'No phone'} · {doctor.contactEmail || 'No email'}
              </p>
              {doctor.professionalRegistrationNumber && (
                <p className="text-muted">
                  {doctor.registrationAuthority}: {doctor.professionalRegistrationNumber}
                </p>
              )}
              <h4>Hospital associations ({doctor.associations.length})</h4>
              {doctor.associations.length === 0 && (
                <p className="text-muted">No hospital associations.</p>
              )}
              {doctor.associations.map((association) => (
                <div key={association._id} className="card-footer">
                  <span>
                    {association.hospital?.name || 'Unknown hospital'} · {association.status}
                    {association.hospital?.approvalStatus !== 'approved' && ' · Not approved'}
                    {!association.hospital?.isActive && ' · Inactive hospital'}
                  </span>
                  <strong>₹{association.consultationFee}</strong>
                </div>
              ))}
            </Card>
          ))}
        </div>
        {pagination?.totalPages > 1 && (
          <div className="toolbar" aria-label="Doctor pages">
            <button
              type="button"
              className="btn btn-outline"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </button>
            <span className="text-muted">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
              type="button"
              className="btn btn-outline"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

export default PlatformDoctorsPage;
