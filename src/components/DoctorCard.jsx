import Button from './Button';
import Card from './Card';

function DoctorCard({ doctor }) {
  const doctorId = doctor._id || doctor.id;
  const initials = doctor.name
    .replace('Dr. ', '')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2);

  return (
    <Card as="article" className="doctor-card">
      <div className="doctor-header">
        {doctor.profileImage ? (
          <img
            src={doctor.profileImage}
            alt={doctor.name}
            className="doctor-photo"
          />
        ) : (
          <div className="avatar" style={{ backgroundColor: '#176B52' }}>
            {initials}
          </div>
        )}

        <div>
          <h3 className="doctor-name">{doctor.name}</h3>
          <p className="doctor-qualification">{doctor.qualification}</p>
          <span className="pill pill-primary" style={{ marginTop: '0.35rem' }}>
            {doctor.specialization}
          </span>
        </div>
      </div>

      <div className="doctor-hospital">
        <strong>{doctor.hospitalName}</strong>
        <span className="text-muted"> • {doctor.city}</span>
      </div>

      <div className="doctor-meta">
        <span className="pill">{doctor.experience} yrs exp</span>
        <span className="pill pill-terracotta">★ {doctor.rating}</span>
        <span className="pill">₹{doctor.consultationFee} fee</span>
      </div>

      {doctor.bio && <p className="doctor-bio">{doctor.bio}</p>}

      <div className="card-footer doctor-card-actions">
        <Button
          to={`/doctors/${doctorId}${doctor.hospitalId ? `?hospitalId=${doctor.hospitalId}` : ''}`}
          variant="outline"
          size="sm"
        >
          View Profile
        </Button>
        <Button
          to={`/book?doctorId=${doctorId}&hospitalId=${doctor.hospitalId}`}
          variant="primary"
          size="sm"
        >
          Book Appointment
        </Button>
      </div>
    </Card>
  );
}

export default DoctorCard;
