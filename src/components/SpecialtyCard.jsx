import { Link } from 'react-router-dom';

function SpecialtyCard({ specialty }) {
  return (
    <Link
      to={`/doctors?specialty=${encodeURIComponent(specialty.name)}`}
      className="card specialty-card"
    >
      <div className="specialty-top">
        <span className="specialty-badge">{specialty.badge}</span>
        <span className="pill">{specialty.duration}</span>
      </div>
      <div>
        <h3 style={{ margin: '0 0 0.35rem', fontSize: '1.08rem' }}>{specialty.name}</h3>
        <p className="text-muted" style={{ margin: 0, fontSize: '0.92rem' }}>
          {specialty.description}
        </p>
      </div>
      <span className="text-forest" style={{ fontWeight: 600, fontSize: '0.9rem' }}>
        View specialists →
      </span>
    </Link>
  );
}

export default SpecialtyCard;
