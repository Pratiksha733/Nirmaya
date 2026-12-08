import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Button from '../components/Button';
import Card from '../components/Card';
import SectionHeader from '../components/SectionHeader';
import { doctorsApi, hospitalsApi } from '../services/api';

function BookAppointmentPage({ user, onBookAppointment }) {
  const [searchParams] = useSearchParams();
  const preselectedDoctorId = searchParams.get('doctorId');
  const preselectedHospitalId = searchParams.get('hospitalId');
  const preselectedSlot = searchParams.get('slot');
  const preselectedDate = searchParams.get('date');
  const [hospitals, setHospitals] = useState([]);
  const [hospitalSearch, setHospitalSearch] = useState('');
  const [selectedHospitalId, setSelectedHospitalId] = useState(
    preselectedHospitalId || ''
  );
  const [doctors, setDoctors] = useState([]);
  const [associationId, setAssociationId] = useState('');
  const [date, setDate] = useState(preselectedDate || '');
  const [today, setToday] = useState('');
  const [timezone, setTimezone] = useState('');
  const [time, setTime] = useState(preselectedSlot || '');
  const [availableSlots, setAvailableSlots] = useState([]);
  const [reasonForVisit, setReasonForVisit] = useState('');
  const [error, setError] = useState('');
  const [loadingHospitals, setLoadingHospitals] = useState(true);
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState(null);

  const selectedDoctor = doctors.find(
    (doctor) => doctor.hospitalDoctorId === associationId
  );
  const doctorId = selectedDoctor?._id || selectedDoctor?.id || '';
  const hospitalId = selectedDoctor?.hospitalId || selectedHospitalId;
  const matchingHospitals = hospitals.filter((hospital) =>
    [hospital.name, hospital.city, hospital.state]
      .filter(Boolean)
      .some((value) => value.toLowerCase().includes(hospitalSearch.trim().toLowerCase()))
  );

  useEffect(() => {
    let active = true;
    hospitalsApi.getPublic()
      .then((response) => {
        if (!active) {
          return;
        }
        const availableHospitals = response.hospitals || [];
        setHospitals(availableHospitals);
        const preferredHospital = availableHospitals.find(
          (hospital) => hospital._id === preselectedHospitalId
        ) || availableHospitals[0];
        setSelectedHospitalId(preferredHospital?._id || '');
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message);
        }
      })
      .finally(() => {
        if (active) {
          setLoadingHospitals(false);
        }
      });

    return () => {
      active = false;
    };
  }, [preselectedHospitalId]);

  useEffect(() => {
    let active = true;
    if (!selectedHospitalId) {
      setDoctors([]);
      setAssociationId('');
      setLoadingDoctors(false);
      return () => {
        active = false;
      };
    }

    setLoadingDoctors(true);
    setDoctors([]);
    setAssociationId('');
    doctorsApi.getAll({ hospitalId: selectedHospitalId })
      .then((response) => {
        if (!active) return;
        const hospitalDoctors = response.doctors || [];
        setDoctors(hospitalDoctors);
        const defaultDoctor = hospitalDoctors.find(
          (doctor) => (doctor._id || doctor.id) === preselectedDoctorId
        ) || hospitalDoctors[0];
        setAssociationId(defaultDoctor?.hospitalDoctorId || '');
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoadingDoctors(false);
      });

    return () => {
      active = false;
    };
  }, [preselectedDoctorId, selectedHospitalId]);

  useEffect(() => {
    let active = true;
    if (!doctorId || !hospitalId) {
      setAvailableSlots([]);
      setLoadingSlots(false);
      return () => {
        active = false;
      };
    }

    setLoadingSlots(true);
    doctorsApi.getAvailableSlots(doctorId, date, hospitalId)
      .then((response) => {
        if (active) {
          const slots = response.availableSlots || [];
          setDate((current) => current || response.date);
          setToday(response.today);
          setTimezone(response.timezone);
          setAvailableSlots(slots);
          setTime((current) => slots.includes(current) ? current : (slots[0] || ''));
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message);
          setAvailableSlots([]);
          setTime('');
        }
      })
      .finally(() => {
        if (active) {
          setLoadingSlots(false);
        }
      });

    return () => {
      active = false;
    };
  }, [doctorId, hospitalId, date]);

  const handleDoctorChange = (event) => {
    setAssociationId(event.target.value);
    setDate('');
    setToday('');
    setTimezone('');
    setTime('');
    setAvailableSlots([]);
    setConfirmedBooking(null);
    setError('');
  };

  const handleHospitalChange = (event) => {
    setSelectedHospitalId(event.target.value);
    setAssociationId('');
    setDoctors([]);
    setLoadingDoctors(true);
    setDate('');
    setToday('');
    setTimezone('');
    setTime('');
    setAvailableSlots([]);
    setConfirmedBooking(null);
    setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!doctorId || !hospitalId || !date || !time) {
      setError('Please choose a doctor, appointment date, and available time slot.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const appointment = await onBookAppointment({
        doctorId,
        hospitalId,
        date,
        time,
        reasonForVisit: reasonForVisit.trim(),
      });
      setConfirmedBooking({
        ...appointment,
        doctorName: selectedDoctor?.name || 'Doctor',
        hospitalName: selectedDoctor?.hospitalName || '',
      });
      setAvailableSlots((slots) => slots.filter((slot) => slot !== time));
      setTime('');
      setReasonForVisit('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="section">
      <div className="container">
        <SectionHeader
          eyebrow="Appointment Booking"
          title="Book Your Hospital Visit"
          subtitle="Search approved hospitals, choose an associated doctor, and book an available local-time slot."
        />

        <div className="booking-layout">
          <form className="card" onSubmit={handleSubmit} noValidate>
            {error && <div className="alert alert-error" role="alert">{error}</div>}
            {!loadingHospitals && hospitals.length === 0 && !error && (
              <div className="alert alert-error" role="alert">
                No approved hospitals are currently listed, so an appointment cannot be booked.
              </div>
            )}
            {selectedHospitalId && !loadingDoctors && doctors.length === 0 && !error && (
              <div className="alert alert-error" role="alert">
                No active doctors are currently listed at this hospital.
              </div>
            )}

            {confirmedBooking && (
              <div className="alert alert-success" role="status">
                <strong style={{ display: 'block', marginBottom: '0.35rem' }}>
                  Appointment Confirmed (
                  {confirmedBooking.appointmentReference ||
                    confirmedBooking._id ||
                    confirmedBooking.id}
                  )
                </strong>
                <div><strong>Doctor:</strong> {confirmedBooking.doctorName}</div>
                <div><strong>Hospital:</strong> {confirmedBooking.hospitalName}</div>
                <div><strong>Appointment Date:</strong> {confirmedBooking.date}</div>
                <div><strong>Appointment Time:</strong> {confirmedBooking.time}</div>
                <div>
                  <strong>Consultation Fee:</strong> ₹{confirmedBooking.consultationFee}
                </div>
                <div><strong>Timezone:</strong> {confirmedBooking.timezone || timezone}</div>
                <div style={{ marginTop: '0.85rem' }}>
                  <Button to="/appointments" variant="primary" size="sm">
                    View My Appointments
                  </Button>
                </div>
              </div>
            )}

            <div className="form-grid">
              <div className="form-group full">
                <label htmlFor="hospital-search" className="form-label">
                  Search approved hospitals
                </label>
                <input
                  id="hospital-search"
                  type="search"
                  className="form-control"
                  placeholder="Search by hospital, city, or state"
                  value={hospitalSearch}
                  onChange={(event) => {
                    setHospitalSearch(event.target.value);
                    setSelectedHospitalId('');
                    setAssociationId('');
                    setDate('');
                    setToday('');
                    setTimezone('');
                    setTime('');
                    setAvailableSlots([]);
                    setConfirmedBooking(null);
                    setError('');
                  }}
                  disabled={loadingHospitals || hospitals.length === 0}
                />
                <label htmlFor="hospital" className="form-label">
                  Select Hospital
                </label>
                <select
                  id="hospital"
                  className="form-control"
                  value={selectedHospitalId}
                  onChange={handleHospitalChange}
                  disabled={loadingHospitals || matchingHospitals.length === 0}
                >
                  <option value="">
                    {loadingHospitals
                      ? 'Loading hospitals…'
                      : hospitals.length === 0
                        ? 'No approved hospitals available'
                        : matchingHospitals.length === 0
                          ? 'No matching hospitals'
                          : 'Choose a hospital'}
                  </option>
                  {matchingHospitals.map((hospital) => (
                    <option key={hospital._id} value={hospital._id}>
                      {hospital.name} — {hospital.city}, {hospital.state}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group full">
                <label htmlFor="doctor" className="form-label">Select Doctor</label>
                <select
                  id="doctor"
                  className="form-control"
                  value={associationId}
                  onChange={handleDoctorChange}
                  disabled={!selectedHospitalId || loadingDoctors || doctors.length === 0}
                >
                  {doctors.length === 0 && (
                    <option value="">
                      {loadingDoctors ? 'Loading doctors…' : 'No doctors available'}
                    </option>
                  )}
                  {doctors.map((doctor) => {
                    const id = doctor._id || doctor.id;
                    return (
                      <option
                        key={doctor.hospitalDoctorId || id}
                        value={doctor.hospitalDoctorId || id}
                      >
                        {doctor.name} — {doctor.specialization} ({doctor.hospitalName}, {doctor.city}) • ₹{doctor.consultationFee}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="patientName" className="form-label">Patient Name</label>
                <input id="patientName" className="form-control" value={user.name} readOnly />
              </div>

              <div className="form-group">
                <label htmlFor="patientEmail" className="form-label">Patient Email</label>
                <input id="patientEmail" className="form-control" value={user.email} readOnly />
              </div>

              <div className="form-group">
                <label htmlFor="patientPhone" className="form-label">Patient Phone Number</label>
                <input
                  id="patientPhone"
                  className="form-control"
                  value={user.phone || 'Not provided'}
                  readOnly
                />
              </div>

              <div className="form-group">
                <label htmlFor="date" className="form-label">Appointment Date</label>
                <input
                  id="date"
                  type="date"
                  min={today || undefined}
                  className="form-control"
                  value={date}
                  onChange={(event) => {
                    setDate(event.target.value);
                    setTime('');
                    setConfirmedBooking(null);
                    setError('');
                  }}
                />
              </div>

              <div className="form-group full">
                <span className="form-label">
                  Available Time Slots{selectedDoctor ? ` (${selectedDoctor.name})` : ''}
                </span>
                {timezone && (
                  <span className="form-hint">Hospital local time: {timezone}</span>
                )}
                {loadingSlots ? (
                  <p className="text-muted">Checking available slots…</p>
                ) : availableSlots.length > 0 ? (
                  <div className="slot-grid">
                    {availableSlots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        className={`slot-button ${time === slot ? 'selected' : ''}`}
                        onClick={() => {
                          setTime(slot);
                          setConfirmedBooking(null);
                        }}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted">No time slots are available for this date.</p>
                )}
              </div>

              <div className="form-group full">
                <label htmlFor="reasonForVisit" className="form-label">Reason for Visit</label>
                <textarea
                  id="reasonForVisit"
                  rows="3"
                  className="form-control"
                  placeholder="Briefly describe your symptoms or purpose of consultation..."
                  value={reasonForVisit}
                  onChange={(event) => setReasonForVisit(event.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={submitting || loadingSlots || !selectedDoctor || !time}
              >
                {submitting ? 'Booking…' : 'Confirm Appointment'}
              </Button>
            </div>
          </form>

          {selectedDoctor && (
            <Card variant="sage" as="aside">
              <div className="doctor-header">
                {selectedDoctor.profileImage && (
                  <img
                    src={selectedDoctor.profileImage}
                    alt={selectedDoctor.name}
                    className="doctor-photo"
                  />
                )}
                <div>
                  <span className="pill pill-primary">{selectedDoctor.specialization}</span>
                  <h3 className="doctor-name" style={{ marginTop: '0.35rem' }}>
                    {selectedDoctor.name}
                  </h3>
                  <p className="doctor-qualification">{selectedDoctor.qualification}</p>
                </div>
              </div>

              <ul className="summary-list">
                <li className="summary-row">
                  <span>Hospital Name</span><strong>{selectedDoctor.hospitalName}</strong>
                </li>
                <li className="summary-row">
                  <span>City</span><strong>{selectedDoctor.city}</strong>
                </li>
                <li className="summary-row">
                  <span>Timezone</span>
                  <strong>{timezone || 'Loading…'}</strong>
                </li>
                <li className="summary-row">
                  <span>Selected Date</span><strong>{date || 'Not selected'}</strong>
                </li>
                <li className="summary-row">
                  <span>Selected Time</span><strong>{time || 'Not selected'}</strong>
                </li>
                <li className="summary-row" style={{ borderBottom: 'none' }}>
                  <span>Consultation Fee</span><strong>₹{selectedDoctor.consultationFee}</strong>
                </li>
              </ul>
            </Card>
          )}
        </div>
      </div>
    </section>
  );
}

export default BookAppointmentPage;
