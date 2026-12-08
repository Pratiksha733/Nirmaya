import { useCallback, useEffect, useState } from 'react';
import Button from '../components/Button';
import Card from '../components/Card';
import SectionHeader from '../components/SectionHeader';
import { doctorsApi } from '../services/api';

const FIELDS = [
  { name: 'name', label: 'Doctor name', required: true },
  { name: 'specialization', label: 'Specialization', required: true },
  { name: 'qualification', label: 'Qualification', required: true },
  { name: 'experience', label: 'Years of experience', type: 'number', required: true },
  { name: 'consultationFee', label: 'Hospital consultation fee', type: 'number', required: true },
  { name: 'contactPhone', label: 'Contact phone', type: 'tel' },
  { name: 'contactEmail', label: 'Contact email', type: 'email' },
  { name: 'profileImage', label: 'Profile image URL' },
  { name: 'professionalRegistrationNumber', label: 'Professional registration number' },
  { name: 'registrationAuthority', label: 'Registration authority' },
  { name: 'bio', label: 'Professional bio' },
];

const EMPTY_FORM = Object.fromEntries(FIELDS.map(({ name }) => [name, '']));

function HospitalDoctorsPage({ user }) {
  const [associations, setAssociations] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);

  const loadAssociations = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const response = await doctorsApi.getHospitalDoctors(user.hospitalId, {
        page,
        limit: 10,
        search,
        status: statusFilter,
      });
      setAssociations(response.associations || []);
      setPagination(response.pagination);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [user.hospitalId, page, search, statusFilter]);

  useEffect(() => {
    loadAssociations();
  }, [loadAssociations]);

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId('');
  };

  const editAssociation = (association) => {
    setEditingId(association._id);
    setForm(
      Object.fromEntries(
        FIELDS.map(({ name }) => [name, String(
          name === 'consultationFee'
            ? association.consultationFee ?? ''
            : association.doctor[name] ?? ''
        )])
      )
    );
    setNotice('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    const payload = {
      ...form,
      experience: Number(form.experience),
      consultationFee: Number(form.consultationFee),
    };
    try {
      if (editingId) {
        const response = await doctorsApi.updateHospitalAssociation(
          user.hospitalId,
          editingId,
          payload
        );
        setAssociations((current) =>
          current.map((association) =>
            association._id === editingId ? response.association : association
          )
        );
        setNotice('Doctor information updated for this hospital.');
      } else {
        const response = await doctorsApi.addToHospital(user.hospitalId, payload);
        if (page === 1) {
          setAssociations((current) => [response.association, ...current].slice(0, 10));
          await loadAssociations();
        } else {
          setPage(1);
        }
        setNotice('Doctor added to this hospital.');
      }
      resetForm();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (association) => {
    const status = association.status === 'active' ? 'inactive' : 'active';
    setUpdatingId(association._id);
    setError('');
    setNotice('');
    try {
      const response = await doctorsApi.updateHospitalAssociationStatus(
        user.hospitalId,
        association._id,
        status
      );
      setAssociations((current) =>
        current.map((item) => item._id === association._id ? response.association : item)
      );
      await loadAssociations();
      setNotice(status === 'active' ? 'Doctor association activated.' : 'Doctor association deactivated.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setUpdatingId('');
    }
  };

  return (
    <section className="section">
      <div className="container">
        <SectionHeader
          eyebrow="Hospital Administration"
          title="Manage Doctors"
          subtitle="Add doctors to your hospital, edit your hospital-specific details, and manage their association status."
        />
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        {notice && <div className="alert alert-success" role="status">{notice}</div>}

        <Card elevated>
          <h2>{editingId ? 'Edit Doctor Association' : 'Add a Doctor'}</h2>
          <form onSubmit={handleSubmit}>
            <div className="form-grid" style={{ marginBottom: '1.25rem' }}>
              {FIELDS.map(({ name, label, type = 'text', required }) => (
                <div className="form-group" key={name}>
                  <label className="form-label" htmlFor={`doctor-${name}`}>{label}</label>
                  <input
                    id={`doctor-${name}`}
                    className="form-control"
                    type={type}
                    min={type === 'number' ? '0' : undefined}
                    step={type === 'number' ? 'any' : undefined}
                    required={required}
                    value={form[name]}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, [name]: event.target.value }))
                    }
                  />
                </div>
              ))}
            </div>
            <div className="nav-actions">
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Add Doctor'}
              </Button>
              {editingId && (
                <Button type="button" variant="secondary" onClick={resetForm}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </Card>

        <div style={{ marginTop: '2rem' }}>
          <SectionHeader eyebrow="Hospital Directory" title="Associated Doctors" />
          <div className="form-grid" style={{ marginBottom: '1rem' }}>
            <div className="form-group">
              <label htmlFor="associationSearch">Search doctors</label>
              <input
                id="associationSearch"
                className="form-control"
                value={search}
                onChange={(event) => {
                  setPage(1);
                  setSearch(event.target.value);
                }}
                placeholder="Name, specialty, qualification"
              />
            </div>
            <div className="form-group">
              <label htmlFor="associationStatus">Association status</label>
              <select
                id="associationStatus"
                className="form-control"
                value={statusFilter}
                onChange={(event) => {
                  setPage(1);
                  setStatusFilter(event.target.value);
                }}
              >
                <option>All</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
          {loading && <p className="text-muted">Loading doctor associations…</p>}
          {!loading && associations.length === 0 && (
            <Card><p className="text-muted">No doctors are associated with this hospital.</p></Card>
          )}
          <div className="form-grid">
            {associations.map((association) => (
              <Card key={association._id}>
                <div className="doctor-header">
                  {association.doctor.profileImage && (
                    <img
                      src={association.doctor.profileImage}
                      alt=""
                      className="doctor-photo"
                    />
                  )}
                  <div>
                    <h3>{association.doctor.name}</h3>
                    <p>{association.doctor.specialization} · {association.doctor.qualification}</p>
                  </div>
                </div>
                <p>
                  {association.doctor.experience} years · ₹{association.consultationFee} ·{' '}
                  <strong>{association.status}</strong>
                </p>
                <p className="text-muted">
                  {association.doctor.contactPhone || 'No phone'} ·{' '}
                  {association.doctor.contactEmail || 'No email'}
                </p>
                <div className="nav-actions">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => editAssociation(association)}
                  >
                    Edit
                  </Button>
                  <Button
                    to={`/hospital/doctors/${association.doctorId}/schedule`}
                    variant="outline"
                  >
                    Schedule
                  </Button>
                  <Button
                    type="button"
                    variant={association.status === 'active' ? 'danger' : 'secondary'}
                    disabled={Boolean(updatingId)}
                    onClick={() => updateStatus(association)}
                  >
                    {updatingId === association._id
                      ? 'Saving…'
                      : association.status === 'active'
                        ? 'Deactivate'
                        : 'Reactivate'}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
          {pagination?.totalPages > 1 && (
            <div className="toolbar" aria-label="Doctor association pages">
              <Button
                type="button"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                Previous
              </Button>
              <span className="text-muted">
                Page {pagination.page} of {pagination.totalPages} · {pagination.total} associations
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default HospitalDoctorsPage;
