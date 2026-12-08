import { useEffect, useState } from 'react';
import Button from '../components/Button';
import Card from '../components/Card';
import EmptyState from '../components/EmptyState';
import DashboardLayout from '../layouts/DashboardLayout';
import { appointmentsApi, dashboardApi, notesApi } from '../services/api';

const QUEUE_STATUSES = [
  'Booked',
  'Scheduled',
  'Confirmed',
  'Checked In',
  'In Progress',
  'In Consultation',
  'Completed',
  'Cancelled',
  'No Show',
];

function localDateAtHospital(timezone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function StaffDashboardPage({ user, onUpdateStatus }) {
  const [activeTab, setActiveTab] = useState('today');
  const [statusFilter, setStatusFilter] = useState('All');
  const [actionError, setActionError] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState('');
  const [dashboardRefresh, setDashboardRefresh] = useState(0);
  const [queueAppointments, setQueueAppointments] = useState([]);
  const [queuePagination, setQueuePagination] = useState(null);
  const [queueLoading, setQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState('');
  const [queueRefresh, setQueueRefresh] = useState(0);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [noteEditorId, setNoteEditorId] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteError, setNoteError] = useState('');
  const [noteSavedId, setNoteSavedId] = useState('');
  const isDoctor = user?.role === 'doctor';

  useEffect(() => {
    let active = true;
    setDashboardLoading(true);
    setDashboardError('');
    const request = isDoctor ? dashboardApi.getDoctor() : dashboardApi.getHospital();
    request
      .then((response) => {
        if (active) setDashboard(response);
      })
      .catch((requestError) => {
        if (active) setDashboardError(requestError.message);
      })
      .finally(() => {
        if (active) setDashboardLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isDoctor, dashboardRefresh]);

  useEffect(() => {
    let active = true;
    setQueueLoading(true);
    setQueueError('');
    const view = activeTab === 'all' ? 'all' : activeTab === 'upcoming' ? 'upcoming' : 'today';
    appointmentsApi.getQueue({
      page,
      limit: 10,
      view,
      status: statusFilter,
      search,
    })
      .then((response) => {
        if (active) {
          setQueueAppointments(response.appointments || []);
          setQueuePagination(response.pagination);
        }
      })
      .catch((requestError) => {
        if (active) setQueueError(requestError.message);
      })
      .finally(() => {
        if (active) setQueueLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, page, statusFilter, search, queueRefresh]);

  const changeStatus = async (appointmentId, status) => {
    setActionError('');
    try {
      await onUpdateStatus(appointmentId, status);
      setQueueRefresh((current) => current + 1);
      setDashboardRefresh((current) => current + 1);
    } catch (requestError) {
      setActionError(requestError.message);
    }
  };

  const saveClinicalNote = async (event, appointmentId) => {
    event.preventDefault();
    setNoteError('');
    setNoteSavedId('');
    setNoteSaving(true);
    try {
      await notesApi.add({ appointmentId, clinicalNotes: noteDraft });
      setNoteDraft('');
      setNoteEditorId('');
      setNoteSavedId(appointmentId);
    } catch (requestError) {
      setNoteError(requestError.message);
    } finally {
      setNoteSaving(false);
    }
  };

  const appointmentStatistics = dashboard?.statistics?.appointments;
  const todayStatusCounts = appointmentStatistics?.todayStatusCounts || {};
  const waitingCount = ['Booked', 'Scheduled', 'Confirmed', 'Checked In'].reduce(
    (total, status) => total + (todayStatusCounts[status] || 0),
    0
  );
  const completedCount = appointmentStatistics?.completed ?? 0;
  const cancelledCount = appointmentStatistics?.cancelled ?? 0;
  const hospitalTimezone = isDoctor
    ? dashboard?.schedules?.[0]?.hospital?.timezone
    : dashboard?.hospital?.timezone;
  const today = hospitalTimezone ? localDateAtHospital(hospitalTimezone) : '—';
  const sidebarName = isDoctor
    ? dashboard?.doctor?.name || user?.name || 'Doctor'
    : user?.name || 'Clinic Staff';
  const initials = sidebarName.split(' ').map((part) => part[0]).join('').slice(0, 2);

  const navItems = [
    { id: 'today', label: "Today's Appointments", badge: appointmentStatistics?.today ?? '—' },
    { id: 'upcoming', label: 'Upcoming Appointments', badge: appointmentStatistics?.upcoming ?? '—' },
    { id: 'all', label: 'All Appointments', badge: appointmentStatistics?.total ?? '—' },
  ];

  const sidebarHeader = (
    <div className="patient-sidebar-header">
      <div className="avatar" style={{ backgroundColor: '#C76B4A' }}>
        {initials}
      </div>
      <div>
        <span className="pill pill-terracotta">
          {user?.role === 'hospitalAdmin' ? 'Hospital Admin' : 'Clinic Staff'}
        </span>
        <h2 style={{ fontSize: '1.15rem', margin: '0.3rem 0 0' }}>
          {isDoctor ? sidebarName : 'Appointment Portal'}
        </h2>
        <span className="detail-label">
          {user?.role === 'hospitalAdmin' ? 'Hospital Appointments' : 'Assigned Appointments'}
        </span>
      </div>
    </div>
  );

  const sidebarMeta = (
    <ul className="summary-list">
      <li className="summary-row">
        <span>Today&apos;s Date</span>
        <strong>{today}</strong>
      </li>
      <li className="summary-row">
        <span>In Queue</span>
        <strong>
          {dashboardLoading || dashboardError ? '—' : `${waitingCount} waiting`}
        </strong>
      </li>
      <li className="summary-row" style={{ borderBottom: 'none' }}>
        <span>Desk Status</span>
        <strong className="text-forest">Active</strong>
      </li>
    </ul>
  );

  const sidebarFooter = (
    <Button to="/book" variant="primary">
      + Walk-In / New Booking
    </Button>
  );

  return (
    <DashboardLayout
      sidebarHeader={sidebarHeader}
      sidebarMeta={sidebarMeta}
      navItems={navItems}
      activeNavId={activeTab}
      onSelectNav={(id) => {
        setActiveTab(id);
        setStatusFilter('All');
      }}
      sidebarFooter={sidebarFooter}
    >
      {(dashboardError || queueError || actionError) && (
        <div className="alert alert-error" role="alert">
          {actionError || queueError || dashboardError}
        </div>
      )}
      <Card variant="sage">
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <div>
            <span className="section-eyebrow">
              {isDoctor
                ? 'Doctor Dashboard'
                : user?.role === 'hospitalAdmin'
                  ? 'Hospital Dashboard'
                  : 'Clinic Staff Dashboard'}
            </span>
            <h1 className="section-title">{isDoctor ? 'Your Clinic Schedule' : "Today's Appointment Overview"}</h1>
            <p className="text-muted" style={{ margin: '0.35rem 0 0' }}>
              Review real appointment activity and manage the appointments assigned to you.
            </p>
          </div>
          <Button to="/doctors" variant="outline">
            View Doctors
          </Button>
        </div>

        <div className="staff-stats-grid">
          <div className="stat-box">
              <span className="stat-value">
                {dashboardLoading || dashboardError ? '—' : appointmentStatistics?.today ?? 0}
              </span>
            <span className="stat-label">Total Appointments Today</span>
          </div>
          <div className="stat-box">
              <span className="stat-value">
                {dashboardLoading || dashboardError ? '—' : waitingCount}
              </span>
            <span className="stat-label">Waiting Patients</span>
          </div>
          <div className="stat-box">
              <span className="stat-value">
                {dashboardLoading || dashboardError ? '—' : completedCount}
              </span>
            <span className="stat-label">Completed Appointments</span>
          </div>
          <div className="stat-box">
            <span className="stat-value text-terracotta">
                {dashboardLoading || dashboardError ? '—' : cancelledCount}
            </span>
            <span className="stat-label">Cancelled Appointments</span>
          </div>
        </div>
      </Card>
      {dashboardError && (
        <Button
          type="button"
          variant="outline"
          disabled={dashboardLoading}
          onClick={() => setDashboardRefresh((current) => current + 1)}
        >
          Retry dashboard
        </Button>
      )}
      {dashboard && (
        <Card className="dashboard-section">
          <h2>Appointment Status Totals</h2>
          <div className="filter-pills" aria-label="Appointments by status">
            {Object.entries(appointmentStatistics.statusCounts).map(([status, count]) => (
              <span className="filter-pill" key={status}>{status}: {count}</span>
            ))}
          </div>
        </Card>
      )}

      {isDoctor && dashboard && (
        <div className="form-grid dashboard-section">
          {dashboard.schedules.length === 0 ? (
            <Card>
              <h2>Schedule and Availability</h2>
              <p className="text-muted">No active hospital schedule associations were found.</p>
            </Card>
          ) : dashboard.schedules.map((entry) => (
            <Card key={entry.hospital._id}>
              <h2>{entry.hospital.name}</h2>
              <p className="text-muted">
                {entry.hospital.city} · {entry.hospital.timezone}
              </p>
              {entry.schedule ? (
                <>
                  <p>
                    Days: {entry.schedule.workingDays
                      .map((day) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day])
                      .join(', ')}
                  </p>
                  <p>
                    {entry.schedule.startTime}–{entry.schedule.endTime} ·{' '}
                    {entry.schedule.consultationDurationMinutes} minutes per consultation
                  </p>
                  {entry.schedule.breakStartTime && (
                    <p>Break: {entry.schedule.breakStartTime}–{entry.schedule.breakEndTime}</p>
                  )}
                  {entry.availability?.isUnavailable ? (
                    <p className="text-muted">Unavailable today ({entry.availability.date}).</p>
                  ) : (
                    <p>
                      Available slots today:{' '}
                      {entry.availability?.availableSlots.length
                        ? entry.availability.availableSlots.join(', ')
                        : 'None'}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-muted">No schedule is configured for this hospital.</p>
              )}
            </Card>
          ))}
        </div>
      )}

      <div className="dashboard-section">
        <div className="toolbar" style={{ marginBottom: '0.5rem' }}>
          <div>
            <h2 style={{ margin: 0 }}>
              {activeTab === 'all'
                ? 'All Appointments'
                : activeTab === 'upcoming'
                  ? 'Upcoming Appointments'
                  : "Today's Patient Queue"}
            </h2>
            <p className="text-muted" style={{ margin: '0.2rem 0 0', fontSize: '0.9rem' }}>
              Click any status button below to update the patient&apos;s live status.
            </p>
          </div>

          <div className="form-group">
            <label htmlFor="appointmentSearch">Search appointments</label>
            <input
              id="appointmentSearch"
              className="form-control"
              value={search}
              onChange={(event) => {
                setPage(1);
                setSearch(event.target.value);
              }}
              placeholder="Patient, doctor, or hospital"
            />
          </div>
          <div className="filter-pills" role="group" aria-label="Filter queue by status">
            {['All', ...QUEUE_STATUSES].map((status) => (
              <button
                key={status}
                type="button"
                className={`filter-pill ${statusFilter === status ? 'active' : ''}`}
                onClick={() => {
                  setPage(1);
                  setStatusFilter(status);
                }}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {queueLoading ? (
          <p className="text-muted">Loading appointments…</p>
        ) : queueAppointments.length > 0 ? (
          <div className="appointment-list">
            {queueAppointments.map((appointment, index) => {
              const doctor =
                typeof appointment.doctorId === 'object' ? appointment.doctorId : null;
              const hospital =
                typeof appointment.hospitalId === 'object' ? appointment.hospitalId : null;
              const appointmentId = appointment._id || appointment.id;
              const statusSlug = appointment.status.toLowerCase().replace(/\s+/g, '-');
              const queuePosition = `#${((queuePagination?.page || 1) - 1) * (queuePagination?.limit || 10) + index + 1}`;

              return (
                <Card key={appointmentId} as="article">
                  <div className="queue-card-header">
                    <div className="queue-patient-meta">
                      <span className="queue-position-badge" title="Queue Position">
                        {queuePosition}
                      </span>
                      <div>
                        <span className="detail-label">
                          Queue Position {queuePosition} •{' '}
                          {appointment.appointmentReference || appointmentId}
                        </span>
                        <h3 style={{ margin: '0.15rem 0 0' }}>
                          {appointment.patientId?.name || appointment.patientName || 'Patient'}
                        </h3>
                      </div>
                    </div>

                    <span className={`pill pill-${statusSlug}`}>
                      {appointment.status}
                    </span>
                  </div>

                  <div className="appointment-details">
                    <div>
                      <span className="detail-label">Appointment Time</span>
                      <span className="detail-value">
                        {appointment.date} • {appointment.time}
                        {appointment.timezone ? ` (${appointment.timezone})` : ''}
                      </span>
                    </div>
                    <div>
                      <span className="detail-label">Doctor Name</span>
                      <span className="detail-value">
                        {doctor ? doctor.name : 'Clinic Doctor'}
                      </span>
                    </div>
                    <div>
                      <span className="detail-label">Hospital</span>
                      <span className="detail-value">
                        {hospital
                          ? `${hospital.name}, ${hospital.city}`
                          : doctor
                            ? `${doctor.hospitalName}, ${doctor.city}`
                            : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="detail-label">Reason for Visit</span>
                      <span className="detail-value">
                        {appointment.reasonForVisit || 'General consultation'}
                      </span>
                    </div>
                  </div>

                  <div className="status-btn-group" role="group" aria-label="Update appointment status">
                    {QUEUE_STATUSES.map((statusOption) => {
                      const isActive = appointment.status === statusOption;
                      const activeClass = isActive
                        ? statusOption === 'Cancelled'
                          ? 'active-cancel'
                          : 'active'
                        : '';

                      return (
                        <button
                          key={statusOption}
                          type="button"
                          className={`status-action-btn ${activeClass}`.trim()}
                          onClick={() => changeStatus(appointmentId, statusOption)}
                        >
                          {statusOption}
                        </button>
                      );
                    })}
                  </div>
                  {noteSavedId === appointmentId && (
                    <p className="text-forest" role="status">Medical record saved.</p>
                  )}
                  {noteError && noteEditorId === appointmentId && (
                    <div className="alert alert-error" role="alert">{noteError}</div>
                  )}
                  {noteEditorId === appointmentId ? (
                    <form onSubmit={(event) => saveClinicalNote(event, appointmentId)}>
                      <div className="form-group">
                        <label htmlFor={`clinical-note-${appointmentId}`}>Clinical note</label>
                        <textarea
                          id={`clinical-note-${appointmentId}`}
                          className="form-control"
                          rows="4"
                          value={noteDraft}
                          onChange={(event) => setNoteDraft(event.target.value)}
                          maxLength={20000}
                          required
                        />
                      </div>
                      <div className="toolbar">
                        <Button type="submit" variant="primary" disabled={noteSaving}>
                          {noteSaving ? 'Saving…' : 'Save Medical Record'}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setNoteEditorId('');
                            setNoteDraft('');
                            setNoteError('');
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setNoteEditorId(appointmentId);
                        setNoteDraft('');
                        setNoteError('');
                      }}
                    >
                      Add Medical Record
                    </Button>
                  )}
                </Card>
              );
            })}
          </div>
        ) : (
          <EmptyState
            title="No appointments in this view"
            description="No appointments match the selected status filter."
          />
        )}
        {queueError && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setQueueRefresh((current) => current + 1)}
          >
            Retry appointments
          </Button>
        )}
        {queuePagination?.totalPages > 1 && (
          <div className="toolbar" aria-label="Appointment pages">
            <Button
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </Button>
            <span className="text-muted">
              Page {queuePagination.page} of {queuePagination.totalPages} ·{' '}
              {queuePagination.total} appointments
            </span>
            <Button
              variant="outline"
              disabled={page >= queuePagination.totalPages}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export default StaffDashboardPage;
