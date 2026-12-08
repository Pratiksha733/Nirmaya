import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import Button from '../components/Button';
import Card from '../components/Card';
import SectionHeader from '../components/SectionHeader';
import { schedulesApi } from '../services/api';

const DAYS = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
];

const DEFAULT_SCHEDULE = {
  workingDays: [1, 2, 3, 4, 5],
  startTime: '09:00',
  endTime: '17:00',
  consultationDurationMinutes: 30,
  breakStartTime: '',
  breakEndTime: '',
};

function DoctorSchedulePage({ user }) {
  const { doctorId } = useParams();
  const [schedule, setSchedule] = useState(null);
  const [form, setForm] = useState(DEFAULT_SCHEDULE);
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [today, setToday] = useState('');
  const [blockedDate, setBlockedDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadSchedule = useCallback(async () => {
    setError('');
    try {
      const response = await schedulesApi.get(user.hospitalId, doctorId);
      setSchedule(response.schedule);
      setTimezone(response.timezone);
      setToday(response.today);
      if (response.schedule) {
        setForm({
          workingDays: response.schedule.workingDays,
          startTime: response.schedule.startTime,
          endTime: response.schedule.endTime,
          consultationDurationMinutes: response.schedule.consultationDurationMinutes,
          breakStartTime: response.schedule.breakStartTime || '',
          breakEndTime: response.schedule.breakEndTime || '',
        });
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [doctorId, user.hospitalId]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  const handleSave = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await schedulesApi.save(user.hospitalId, doctorId, {
        ...form,
        consultationDurationMinutes: Number(form.consultationDurationMinutes),
      });
      setSchedule(response.schedule);
      setNotice('Schedule saved.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const changeWorkingDay = (day, checked) => {
    setForm((current) => ({
      ...current,
      workingDays: checked
        ? [...current.workingDays, day].sort((left, right) => left - right)
        : current.workingDays.filter((value) => value !== day),
    }));
  };

  const setDateAvailability = async (date, blocked) => {
    setError('');
    setNotice('');
    try {
      const response = await schedulesApi.updateUnavailableDate(
        user.hospitalId,
        doctorId,
        date,
        blocked
      );
      setSchedule(response.schedule);
      setBlockedDate('');
      setNotice(blocked ? 'Date marked unavailable.' : 'Date made available again.');
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  return (
    <section className="section">
      <div className="container">
        <SectionHeader
          eyebrow="Hospital Administration"
          title="Doctor Schedule"
          subtitle={`Manage recurring availability and blocked dates in ${timezone}.`}
        />
        {loading && <p className="text-muted">Loading schedule…</p>}
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        {notice && <div className="alert alert-success" role="status">{notice}</div>}

        <Card elevated>
          <h2>Weekly working hours</h2>
          <p className="text-muted">Times and dates are stored in the hospital’s local timezone: {timezone}.</p>
          <form onSubmit={handleSave}>
            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <span className="form-label">Working days</span>
              <div className="filter-pills" role="group" aria-label="Working days">
                {DAYS.map((day) => (
                  <label className="filter-pill" key={day.value}>
                    <input
                      type="checkbox"
                      checked={form.workingDays.includes(day.value)}
                      onChange={(event) => changeWorkingDay(day.value, event.target.checked)}
                    />{' '}
                    {day.label}
                  </label>
                ))}
              </div>
            </div>

            <div className="form-grid" style={{ marginBottom: '1.25rem' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="schedule-start">Start time</label>
                <input
                  id="schedule-start"
                  className="form-control"
                  type="time"
                  required
                  value={form.startTime}
                  onChange={(event) => setForm((current) => ({ ...current, startTime: event.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="schedule-end">End time</label>
                <input
                  id="schedule-end"
                  className="form-control"
                  type="time"
                  required
                  value={form.endTime}
                  onChange={(event) => setForm((current) => ({ ...current, endTime: event.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="schedule-duration">Consultation duration (minutes)</label>
                <input
                  id="schedule-duration"
                  className="form-control"
                  type="number"
                  min="5"
                  max="240"
                  step="1"
                  required
                  value={form.consultationDurationMinutes}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      consultationDurationMinutes: event.target.value,
                    }))
                  }
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="schedule-break-start">Break starts (optional)</label>
                <input
                  id="schedule-break-start"
                  className="form-control"
                  type="time"
                  value={form.breakStartTime}
                  onChange={(event) => setForm((current) => ({ ...current, breakStartTime: event.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="schedule-break-end">Break ends (optional)</label>
                <input
                  id="schedule-break-end"
                  className="form-control"
                  type="time"
                  value={form.breakEndTime}
                  onChange={(event) => setForm((current) => ({ ...current, breakEndTime: event.target.value }))}
                />
              </div>
            </div>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving…' : schedule ? 'Update Schedule' : 'Create Schedule'}
            </Button>
          </form>
        </Card>

        <Card style={{ marginTop: '1.5rem' }}>
          <h2>Unavailable dates</h2>
          <p className="text-muted">Block a hospital-local date when this doctor is not available.</p>
          <div className="nav-actions">
            <input
              aria-label="Date to block"
              className="form-control"
              type="date"
              min={today || undefined}
              value={blockedDate}
              onChange={(event) => setBlockedDate(event.target.value)}
            />
            <Button
              type="button"
              variant="primary"
              disabled={!schedule || !blockedDate}
              onClick={() => setDateAvailability(blockedDate, true)}
            >
              Block date
            </Button>
          </div>
          {schedule?.unavailableDates?.length > 0 ? (
            <ul>
              {schedule.unavailableDates.map((date) => (
                <li key={date}>
                  {date}{' '}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDateAvailability(date, false)}
                  >
                    Unblock
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">No dates are blocked.</p>
          )}
        </Card>
      </div>
    </section>
  );
}

export default DoctorSchedulePage;
