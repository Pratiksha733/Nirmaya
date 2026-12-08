import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import Button from '../components/Button';
import Card from '../components/Card';
import EmptyState from '../components/EmptyState';
import { doctorsApi } from '../services/api';

function DoctorDetailsPage() {
  const { doctorId } = useParams();
  const [searchParams] = useSearchParams();
  const hospitalId = searchParams.get('hospitalId');
  const [doctor, setDoctor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [date, setDate] = useState('');
  const [today, setToday] = useState('');
  const [timezone, setTimezone] = useState('');
  const [scheduleExists, setScheduleExists] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [availableSlots, setAvailableSlots] = useState([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');
  const [selectedSlot, setSelectedSlot] = useState('');
  const activeHospitalId = hospitalId || doctor?.hospitalId;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    doctorsApi.getById(doctorId, hospitalId)
      .then((response) => {
        if (active) {
          setDoctor(response.doctor);
          setDate('');
          setSelectedSlot('');
        }
      })
      .catch((requestError) => {
        if (active) {
          setDoctor(null);
          setError(requestError.message);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [doctorId, hospitalId]);

  useEffect(() => {
    if (!activeHospitalId) return undefined;
    let active = true;
    setAvailabilityLoading(true);
    setAvailabilityError('');
    doctorsApi.getAvailableSlots(doctorId, date, activeHospitalId)
      .then((response) => {
        if (!active) return;
        setDate((current) => current || response.date);
        setToday(response.today);
        setTimezone(response.timezone);
        setScheduleExists(response.scheduleExists);
        setUnavailable(response.isUnavailable);
        setAvailableSlots(response.availableSlots || []);
        setSelectedSlot((current) =>
          response.availableSlots.includes(current)
            ? current
            : response.availableSlots[0] || ''
        );
      })
      .catch((requestError) => {
        if (active) {
          setAvailabilityError(requestError.message);
          setAvailableSlots([]);
          setSelectedSlot('');
        }
      })
      .finally(() => {
        if (active) setAvailabilityLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeHospitalId, date, doctorId]);

  const activeSlot =
    doctor && availableSlots.includes(selectedSlot)
      ? selectedSlot
      : availableSlots[0] || '';

  if (loading) {
    return <section className="section"><div className="container text-muted">Loading doctor profile…</div></section>;
  }

  if (!doctor) {
    return (
      <section className="section">
        <div className="container">
          <EmptyState
            title="Doctor Not Found"
            description={error || 'No doctor profile was found. Please select a doctor from the directory.'}
            actionLabel="Browse All Doctors"
            actionTo="/doctors"
          />
        </div>
      </section>
    );
  }

  const resolvedDoctorId = doctor._id || doctor.id;
  const bookingUrl = activeSlot
    ? `/book?doctorId=${resolvedDoctorId}&hospitalId=${doctor.hospitalId}&date=${date}&slot=${encodeURIComponent(activeSlot)}`
    : `/book?doctorId=${resolvedDoctorId}&hospitalId=${doctor.hospitalId}&date=${date}`;

  return (
    <section className="section">
      <div className="container">
        <div style={{ marginBottom: '1.25rem' }}>
          <Button to="/doctors" variant="secondary" size="sm">
            ← Back to Find Doctors
          </Button>
        </div>

        <div className="booking-layout">
          <Card elevated>
            <div className="doctor-profile-top">
              <img
                src={doctor.profileImage}
                alt={doctor.name}
                className="doctor-profile-photo"
              />
              <div>
                <span className="pill pill-primary">{doctor.specialization}</span>
                <h1 className="section-title" style={{ marginTop: '0.5rem' }}>
                  {doctor.name}
                </h1>
                <p className="text-muted" style={{ margin: '0.25rem 0 0.75rem' }}>
                  {doctor.qualification}
                </p>
                <div className="doctor-meta">
                  <span className="pill">{doctor.experience} years experience</span>
                  <span className="pill pill-terracotta">★ {doctor.rating} rating</span>
                  <span className="pill pill-primary">₹{doctor.consultationFee} fee</span>
                </div>
              </div>
            </div>

            <div className="doctor-hospital">
              <strong>{doctor.hospitalName}</strong>
              <span className="text-muted"> • {doctor.city}</span>
            </div>

            {doctor.bio && (
              <div>
                <h2 style={{ fontSize: '1.2rem', marginBottom: '0.4rem' }}>
                  About {doctor.name}
                </h2>
                <p className="text-muted" style={{ margin: 0 }}>
                  {doctor.bio}
                </p>
              </div>
            )}

            <div>
              <h3 style={{ marginBottom: '0.6rem' }}>Hospital-local availability</h3>
              <p className="text-muted">
                Times are shown in {timezone || 'the hospital local timezone'}.
              </p>
              <label className="form-label" htmlFor="availability-date">Date</label>
              <input
                id="availability-date"
                className="form-control"
                type="date"
                min={today || undefined}
                value={date}
                onChange={(event) => {
                  setDate(event.target.value);
                  setSelectedSlot('');
                }}
              />
              {availabilityError && (
                <div className="alert alert-error" role="alert">{availabilityError}</div>
              )}
              {availabilityLoading && <p className="text-muted">Checking availability…</p>}
              {!availabilityLoading && !scheduleExists && (
                <p className="text-muted">No schedule has been published for this hospital yet.</p>
              )}
              {!availabilityLoading && unavailable && (
                <p className="text-muted">This doctor is unavailable on the selected date.</p>
              )}
              <div className="slot-grid">
                {availableSlots.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    className={`slot-button ${activeSlot === slot ? 'selected' : ''}`}
                    onClick={() => setSelectedSlot(slot)}
                  >
                    {slot}
                  </button>
                ))}
              </div>
              {scheduleExists && !unavailable && !availabilityLoading && availableSlots.length === 0 && (
                <p className="text-muted">No future slots are available on this date.</p>
              )}
            </div>
          </Card>

          <Card variant="sage" as="aside">
            <h3 style={{ margin: 0 }}>Consultation Details</h3>
            <p className="text-muted" style={{ margin: 0, fontSize: '0.92rem' }}>
              Review clinic details and proceed to book with {doctor.name}.
            </p>

            <ul className="summary-list">
              <li className="summary-row">
                <span>Doctor</span>
                <strong>{doctor.name}</strong>
              </li>
              <li className="summary-row">
                <span>Specialization</span>
                <strong>{doctor.specialization}</strong>
              </li>
              <li className="summary-row">
                <span>Qualification</span>
                <strong>{doctor.qualification}</strong>
              </li>
              <li className="summary-row">
                <span>Hospital Name</span>
                <strong>{doctor.hospitalName}</strong>
              </li>
              <li className="summary-row">
                <span>Hospital Location</span>
                <strong>{doctor.city}</strong>
              </li>
              <li className="summary-row">
                <span>Rating</span>
                <strong>★ {doctor.rating}</strong>
              </li>
              <li className="summary-row">
                <span>Selected Time Slot</span>
                <strong>{activeSlot}</strong>
              </li>
              <li className="summary-row" style={{ borderBottom: 'none' }}>
                <span>Consultation Fee</span>
                <strong>₹{doctor.consultationFee}</strong>
              </li>
            </ul>

            <Button to={bookingUrl} variant="primary" size="lg">
              Book Appointment
            </Button>
          </Card>
        </div>
      </div>
    </section>
  );
}

export default DoctorDetailsPage;
