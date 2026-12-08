import { useState } from 'react';
import Button from './Button';
import Card from './Card';

function getLocalDateTime(timezone, date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`,
  };
}

function AppointmentCard({ appointment, onCancel }) {
  const [showDetails, setShowDetails] = useState(false);

  const doctor = typeof appointment.doctorId === 'object' ? appointment.doctorId : null;
  const hospital =
    typeof appointment.hospitalId === 'object' ? appointment.hospitalId : null;
  const appointmentId = appointment._id || appointment.id;
  const doctorId = doctor?._id || doctor?.id;
  const appointmentHospitalId = hospital?._id || appointment.hospitalId;
  const doctorProfileUrl = `/doctors/${doctorId}${
    appointmentHospitalId ? `?hospitalId=${appointmentHospitalId}` : ''
  }`;
  const statusSlug = appointment.status.toLowerCase().replace(/\s+/g, '-');
  const statusClass = `pill pill-${statusSlug}`;
  const timezone = appointment.timezone || hospital?.timezone;
  const nowInstant = new Date();
  const utcNow = nowInstant.toISOString();
  const localNow = timezone
    ? getLocalDateTime(timezone, nowInstant)
    : {
        date: utcNow.slice(0, 10),
        time: utcNow.slice(11, 16),
      };
  const isUpcoming =
    `${appointment.date}T${appointment.time || appointment.timeSlot || ''}` >
      `${localNow.date}T${localNow.time}` &&
    [
      'Booked',
      'Scheduled',
      'Confirmed',
      'Checked In',
      'In Progress',
      'In Consultation',
    ].includes(appointment.status);
  const doctorName = doctor ? doctor.name : 'Clinic Doctor';
  const specialization = doctor ? doctor.specialization : 'Consultation';
  const hospitalName = hospital?.name || doctor?.hospitalName || 'AarogyaCare Clinic';
  const city = hospital?.city || doctor?.city || '';
  const appointmentTime = appointment.time || appointment.timeSlot;
  const consultationFee = appointment.consultationFee ?? doctor?.consultationFee;
  const reasonText = appointment.reasonForVisit ?? appointment.reason;

  return (
    <Card as="article">
      <div className="appointment-top">
        <div className="doctor-header">
          {doctor?.profileImage ? (
            <img
              src={doctor.profileImage}
              alt={doctorName}
              className="appointment-doctor-photo"
            />
          ) : (
            <div className="avatar" style={{ backgroundColor: '#176B52' }}>
              DR
            </div>
          )}

          <div>
            <span className="detail-label">
              Booking ID: {appointment.appointmentReference || appointmentId}
            </span>
            <h3 style={{ margin: '0.15rem 0 0' }}>{doctorName}</h3>
            <p className="text-muted" style={{ margin: '0.1rem 0 0', fontSize: '0.9rem' }}>
              {specialization}
            </p>
          </div>
        </div>

        <span className={statusClass}>{appointment.status}</span>
      </div>

      <div className="appointment-details">
        <div>
          <span className="detail-label">Hospital Name</span>
          <span className="detail-value">
            {hospitalName}
            {city ? `, ${city}` : ''}
          </span>
        </div>
        <div>
          <span className="detail-label">Date</span>
          <span className="detail-value">{appointment.date}</span>
        </div>
        <div>
          <span className="detail-label">Time</span>
          <span className="detail-value">
            {appointmentTime}{timezone ? ` (${timezone})` : ''}
          </span>
        </div>
        <div>
          <span className="detail-label">Status</span>
          <span className="detail-value">{appointment.status}</span>
        </div>
      </div>

      {showDetails && (
        <div className="appointment-expanded">
          <div>
            <span className="detail-label">Patient</span>
            <strong>
              {appointment.patientId?.name || appointment.patientName || 'Patient'}
            </strong>
          </div>
          {doctor && (
            <div>
              <span className="detail-label">Qualification & Fee</span>
              <strong>
                {doctor.qualification} • ₹{consultationFee}
              </strong>
            </div>
          )}
          {reasonText && (
            <div>
              <span className="detail-label">Reason for Visit</span>
              <strong>{reasonText}</strong>
            </div>
          )}
          {appointment.statusHistory?.length > 0 && (
            <div>
              <span className="detail-label">Status History</span>
              <ul>
                {appointment.statusHistory.map((entry, index) => (
                  <li key={`${entry.status}-${entry.changedAt}-${index}`}>
                    {entry.status}
                    {entry.changedAt
                      ? ` — ${new Date(entry.changedAt).toLocaleString()}`
                      : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {doctor && (
            <div style={{ marginTop: '0.25rem' }}>
              <Button to={doctorProfileUrl} variant="outline" size="sm">
                Open Doctor Profile →
              </Button>
            </div>
          )}
        </div>
      )}

      <div className="appointment-actions">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setShowDetails((prev) => !prev)}
        >
          {showDetails ? 'Hide Details' : 'View Details'}
        </Button>

        {isUpcoming && (
          <Button
            variant="danger"
            size="sm"
            onClick={() => onCancel(appointmentId)}
          >
            Cancel Appointment
          </Button>
        )}
      </div>
    </Card>
  );
}

export default AppointmentCard;
