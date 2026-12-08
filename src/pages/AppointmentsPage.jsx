import { useCallback, useEffect, useState } from 'react';
import AppointmentCard from '../components/AppointmentCard';
import Button from '../components/Button';
import Card from '../components/Card';
import EmptyState from '../components/EmptyState';
import DashboardLayout from '../layouts/DashboardLayout';
import { appointmentsApi, dashboardApi, notesApi } from '../services/api';

function AppointmentsPage({
  user,
  onCancelAppointment,
  onUpdateProfile,
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const [actionError, setActionError] = useState('');
  const [statistics, setStatistics] = useState(null);
  const [statisticsLoading, setStatisticsLoading] = useState(true);
  const [statisticsError, setStatisticsError] = useState('');
  const [upcomingAppointments, setUpcomingAppointments] = useState([]);
  const [historyAppointments, setHistoryAppointments] = useState([]);
  const [upcomingPagination, setUpcomingPagination] = useState(null);
  const [historyPagination, setHistoryPagination] = useState(null);
  const [upcomingPage, setUpcomingPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [appointmentListLoading, setAppointmentListLoading] = useState(true);
  const [appointmentListError, setAppointmentListError] = useState('');
  const [appointmentSearch, setAppointmentSearch] = useState('');
  const [profileForm, setProfileForm] = useState({
    name: user.name || '',
    phone: user.phone || '',
    age: user.age ?? '',
    gender: user.gender || '',
    bloodGroup: user.bloodGroup || '',
    city: user.city || '',
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  const [records, setRecords] = useState([]);
  const [recordsPagination, setRecordsPagination] = useState(null);
  const [recordsPage, setRecordsPage] = useState(1);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [recordsError, setRecordsError] = useState('');

  const loadStatistics = useCallback(async () => {
    setStatisticsError('');
    setStatisticsLoading(true);
    try {
      const response = await dashboardApi.getPatient();
      setStatistics(response.statistics);
    } catch (requestError) {
      setStatisticsError(requestError.message);
    } finally {
      setStatisticsLoading(false);
    }
  }, []);

  const loadAppointmentLists = useCallback(async () => {
    setAppointmentListError('');
    setAppointmentListLoading(true);
    const fetchList = (view, page, limit) =>
      appointmentsApi.getMy({
        view,
        page,
        limit,
        search: appointmentSearch,
      });
    try {
      if (activeTab === 'overview') {
        const [upcomingResponse, historyResponse] = await Promise.all([
          fetchList('upcoming', 1, 5),
          fetchList('history', 1, 5),
        ]);
        setUpcomingAppointments(upcomingResponse.appointments || []);
        setHistoryAppointments(historyResponse.appointments || []);
        setUpcomingPagination(upcomingResponse.pagination);
        setHistoryPagination(historyResponse.pagination);
      } else if (activeTab === 'upcoming') {
        const response = await fetchList('upcoming', upcomingPage, 10);
        setUpcomingAppointments(response.appointments || []);
        setUpcomingPagination(response.pagination);
      } else if (activeTab === 'history') {
        const response = await fetchList('history', historyPage, 10);
        setHistoryAppointments(response.appointments || []);
        setHistoryPagination(response.pagination);
      }
    } catch (requestError) {
      setAppointmentListError(requestError.message);
    } finally {
      setAppointmentListLoading(false);
    }
  }, [activeTab, upcomingPage, historyPage, appointmentSearch]);

  useEffect(() => {
    loadStatistics();
  }, [loadStatistics]);

  useEffect(() => {
    loadAppointmentLists();
  }, [loadAppointmentLists]);

  useEffect(() => {
    setProfileForm({
      name: user.name || '',
      phone: user.phone || '',
      age: user.age ?? '',
      gender: user.gender || '',
      bloodGroup: user.bloodGroup || '',
      city: user.city || '',
    });
  }, [user]);

  useEffect(() => {
    if (activeTab !== 'records') return undefined;
    let active = true;
    setRecordsLoading(true);
    setRecordsError('');
    notesApi.getByPatient(user.id, { page: recordsPage, limit: 10 })
      .then((response) => {
        if (active) {
          setRecords(response.notes || []);
          setRecordsPagination(response.pagination);
        }
      })
      .catch((requestError) => {
        if (active) setRecordsError(requestError.message);
      })
      .finally(() => {
        if (active) setRecordsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, user.id, recordsPage]);
  const appointmentStats = statistics?.appointments;
  const upcomingCount = appointmentStats?.upcoming ?? 0;
  const historyCount = appointmentStats?.history ?? 0;
  const completedCount = appointmentStats?.completed ?? 0;

  const cancelAppointment = async (appointmentId) => {
    setActionError('');
    try {
      await onCancelAppointment(appointmentId);
      await Promise.all([loadStatistics(), loadAppointmentLists()]);
    } catch (requestError) {
      setActionError(requestError.message);
    }
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setActionError('');
    setProfileMessage('');
    setProfileSaving(true);
    try {
      await onUpdateProfile({
        ...profileForm,
        age: profileForm.age === '' ? '' : Number(profileForm.age),
      });
      setProfileMessage('Your profile has been updated.');
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setProfileSaving(false);
    }
  };

  const updateProfileField = (event) => {
    const { name, value } = event.target;
    setProfileForm((previous) => ({ ...previous, [name]: value }));
  };

  const initials = (user.name || 'Patient')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2);

  const navItems = [
    { id: 'overview', label: 'Overview' },
    {
      id: 'upcoming',
      label: 'Upcoming Appointments',
      badge: statisticsLoading ? '—' : upcomingCount,
    },
    {
      id: 'history',
      label: 'Appointment History',
      badge: statisticsLoading ? '—' : historyCount,
    },
    { id: 'records', label: 'Medical Records' },
    { id: 'profile', label: 'My Profile' },
  ];

  const sidebarHeader = (
    <div className="patient-sidebar-header">
      <div className="avatar" style={{ backgroundColor: '#176B52' }}>{initials}</div>
      <div>
        <span className="pill pill-primary">Patient</span>
        <h2 style={{ fontSize: '1.2rem', margin: '0.3rem 0 0' }}>{user.name}</h2>
        <span className="detail-label">{user.city || 'Patient Account'}</span>
      </div>
    </div>
  );

  const sidebarMeta = (
    <ul className="summary-list">
      <li className="summary-row">
        <span>Patient ID</span><strong>{user.id}</strong>
      </li>
      <li className="summary-row">
        <span>Phone</span><strong>{user.phone || 'Not provided'}</strong>
      </li>
      <li className="summary-row" style={{ borderBottom: 'none' }}>
        <span>Email</span>
        <strong style={{ wordBreak: 'break-all' }}>{user.email}</strong>
      </li>
    </ul>
  );

  const sidebarFooter = (
    <Button to="/book" variant="primary">+ Book New Appointment</Button>
  );

  const renderAppointmentSection = (
    type,
    list,
    pagination,
    currentPage,
    setCurrentPage,
    compact = false
  ) => {
    const isUpcomingList = type === 'upcoming';
    const count = isUpcomingList ? upcomingCount : historyCount;
    const title = isUpcomingList ? 'Upcoming Appointments' : 'Appointment History';
    return (
      <div className="dashboard-section">
        <div className="toolbar" style={{ marginBottom: '0.75rem' }}>
          <h2 style={{ margin: 0 }}>{title}</h2>
          <span className="pill">
            {statisticsLoading ? '—' : `${count} ${isUpcomingList ? 'upcoming' : 'past'}`}
          </span>
          {compact && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setActiveTab(type)}
            >
              View all
            </Button>
          )}
        </div>
        {appointmentListLoading ? (
          <p className="text-muted">Loading appointments…</p>
        ) : list.length > 0 ? (
          <>
            <div className="appointment-list">
              {list.map((appointment) => (
                <AppointmentCard
                  key={appointment._id || appointment.id}
                  appointment={appointment}
                  onCancel={cancelAppointment}
                />
              ))}
            </div>
            {!compact && pagination?.totalPages > 1 && (
              <div className="toolbar" aria-label={`${title} pages`}>
                <Button
                  type="button"
                  variant="outline"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((current) => current - 1)}
                >
                  Previous
                </Button>
                <span className="text-muted">
                  Page {pagination.page} of {pagination.totalPages} · {pagination.total} appointments
                </span>
                <Button
                  type="button"
                  variant="outline"
                  disabled={currentPage >= pagination.totalPages}
                  onClick={() => setCurrentPage((current) => current + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </>
        ) : (
          <EmptyState
            title={isUpcomingList ? 'No upcoming appointments' : 'No past appointments yet'}
            description={
              isUpcomingList
                ? 'You have no scheduled clinic visits right now.'
                : 'Completed or cancelled clinic visits will appear here.'
            }
            actionLabel={isUpcomingList ? 'Book an Appointment' : 'Browse Doctors'}
            actionTo={isUpcomingList ? '/book' : '/doctors'}
          />
        )}
      </div>
    );
  };

  return (
    <DashboardLayout
      sidebarHeader={sidebarHeader}
      sidebarMeta={sidebarMeta}
      navItems={navItems}
      activeNavId={activeTab}
      onSelectNav={setActiveTab}
      sidebarFooter={sidebarFooter}
    >
      {(actionError || statisticsError || appointmentListError) && (
        <div className="alert alert-error" role="alert">
          {actionError || statisticsError || appointmentListError}
        </div>
      )}
      <Card variant="sage" className="dashboard-welcome">
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <div>
            <span className="section-eyebrow">Patient Dashboard</span>
            <h1 className="section-title">Welcome back, {user.name}</h1>
            <p className="text-muted" style={{ margin: '0.35rem 0 0' }}>
              Manage your upcoming clinic visits, view past consultations,
              and keep your health schedule organized.
            </p>
          </div>
          <p className="text-muted" style={{ margin: 0 }}>
            Patient cancellations are available at least 24 hours before the appointment.
          </p>
          <Button to="/doctors" variant="outline">Find Doctors</Button>
        </div>

        <div className="hero-stats">
          <div className="stat-box">
            <span className="stat-value">
              {statisticsLoading ? '—' : upcomingCount}
            </span>
            <span className="stat-label">Upcoming Visits</span>
          </div>
          <div className="stat-box">
            <span className="stat-value">
              {statisticsLoading ? '—' : completedCount}
            </span>
            <span className="stat-label">Completed Visits</span>
          </div>
          <div className="stat-box">
            <span className="stat-value">
              {statisticsLoading ? '—' : appointmentStats?.total ?? 0}
            </span>
            <span className="stat-label">Total Bookings</span>
          </div>
        </div>
      </Card>
      {statisticsLoading && (
        <p className="text-muted">Loading your appointment statistics…</p>
      )}
      {statisticsError && (
        <Button type="button" variant="outline" onClick={loadStatistics}>
          Retry statistics
        </Button>
      )}
      {['overview', 'upcoming', 'history'].includes(activeTab) && (
        <div className="form-group dashboard-section">
          <label htmlFor="patientAppointmentSearch">Search by hospital or doctor</label>
          <input
            id="patientAppointmentSearch"
            className="form-control"
            value={appointmentSearch}
            onChange={(event) => {
              setUpcomingPage(1);
              setHistoryPage(1);
              setAppointmentSearch(event.target.value);
            }}
            placeholder="Hospital, doctor, or specialty"
          />
        </div>
      )}

      {activeTab === 'profile' && (
        <Card>
          <h2 style={{ margin: '0 0 0.4rem' }}>My Patient Profile</h2>
          <p className="text-muted">
            Update your basic contact and health profile details. Your sign-in email cannot be changed here.
          </p>
          {profileMessage && <div className="alert alert-success" role="status">{profileMessage}</div>}
          <form onSubmit={saveProfile}>
            <div className="form-grid">
              <div className="form-group">
                <label htmlFor="profileName">Full Name</label>
                <input
                  id="profileName"
                  name="name"
                  className="form-control"
                  value={profileForm.name}
                  onChange={updateProfileField}
                  maxLength={120}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="profilePhone">Phone</label>
                <input
                  id="profilePhone"
                  name="phone"
                  className="form-control"
                  value={profileForm.phone}
                  onChange={updateProfileField}
                  maxLength={32}
                />
              </div>
              <div className="form-group">
                <label htmlFor="profileEmail">Sign-in Email</label>
                <input id="profileEmail" className="form-control" value={user.email} readOnly />
              </div>
              <div className="form-group">
                <label htmlFor="profileCity">City</label>
                <input
                  id="profileCity"
                  name="city"
                  className="form-control"
                  value={profileForm.city}
                  onChange={updateProfileField}
                  maxLength={100}
                />
              </div>
              <div className="form-group">
                <label htmlFor="profileAge">Age</label>
                <input
                  id="profileAge"
                  name="age"
                  className="form-control"
                  type="number"
                  min="0"
                  max="130"
                  step="1"
                  value={profileForm.age}
                  onChange={updateProfileField}
                />
              </div>
              <div className="form-group">
                <label htmlFor="profileGender">Gender</label>
                <select
                  id="profileGender"
                  name="gender"
                  className="form-control"
                  value={profileForm.gender}
                  onChange={updateProfileField}
                >
                  <option value="">Prefer not to specify</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="profileBloodGroup">Blood Group</label>
                <input
                  id="profileBloodGroup"
                  name="bloodGroup"
                  className="form-control"
                  value={profileForm.bloodGroup}
                  onChange={updateProfileField}
                  maxLength={10}
                />
              </div>
            </div>
            <Button type="submit" variant="primary" disabled={profileSaving}>
              {profileSaving ? 'Saving…' : 'Save Profile'}
            </Button>
          </form>
        </Card>
      )}

      {activeTab === 'records' && (
        <div className="dashboard-section">
          <div className="toolbar">
            <div>
              <h2 style={{ margin: 0 }}>My Medical Records</h2>
              <p className="text-muted" style={{ margin: '0.25rem 0 0' }}>
                Private notes from your appointments.
              </p>
            </div>
          </div>
          {recordsError && <div className="alert alert-error" role="alert">{recordsError}</div>}
          {recordsLoading ? (
            <p className="text-muted">Loading your medical records…</p>
          ) : records.length > 0 ? (
            <>
              <div className="appointment-list">
                {records.map((record) => {
                const doctor =
                  typeof record.doctorId === 'object' ? record.doctorId : null;
                const hospital =
                  typeof record.hospitalId === 'object'
                    ? record.hospitalId
                    : record.appointmentId?.hospitalId;
                  return (
                    <Card key={record._id} as="article">
                      <div className="toolbar">
                        <div>
                          <h3 style={{ margin: 0 }}>
                            {doctor?.name || 'Clinical note'}
                          </h3>
                          <span className="text-muted">
                            {new Date(record.createdAt).toLocaleDateString()}
                            {hospital?.name ? ` · ${hospital.name}` : ''}
                          </span>
                        </div>
                        {doctor?.specialization && (
                          <span className="pill">{doctor.specialization}</span>
                        )}
                      </div>
                      <p style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>
                        {record.clinicalNotes}
                      </p>
                    </Card>
                  );
                })}
              </div>
              {recordsPagination?.totalPages > 1 && (
                <div className="toolbar" aria-label="Medical record pages">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={recordsPage <= 1}
                    onClick={() => setRecordsPage((current) => current - 1)}
                  >
                    Previous
                  </Button>
                  <span className="text-muted">
                    Page {recordsPagination.page} of {recordsPagination.totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={recordsPage >= recordsPagination.totalPages}
                    onClick={() => setRecordsPage((current) => current + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          ) : (
            <EmptyState
              title="No medical records yet"
              description="Notes created by your care team will appear here."
            />
          )}
        </div>
      )}

      {(activeTab === 'overview' || activeTab === 'upcoming') &&
        renderAppointmentSection(
          'upcoming',
          upcomingAppointments,
          upcomingPagination,
          upcomingPage,
          setUpcomingPage,
          activeTab === 'overview'
        )}

      {(activeTab === 'overview' || activeTab === 'history') &&
        renderAppointmentSection(
          'history',
          historyAppointments,
          historyPagination,
          historyPage,
          setHistoryPage,
          activeTab === 'overview'
        )}
    </DashboardLayout>
  );
}

export default AppointmentsPage;
