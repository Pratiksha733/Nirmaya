import { useEffect, useState } from 'react';
import Card from '../components/Card';
import SectionHeader from '../components/SectionHeader';
import { hospitalsApi } from '../services/api';

function HospitalsPage() {
  const [hospitals, setHospitals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    hospitalsApi
      .getPublic()
      .then((response) => {
        if (active) setHospitals(response.hospitals || []);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="section">
      <div className="container">
        <SectionHeader
          eyebrow="Care Network"
          title="Find a Hospital"
          subtitle="Browse hospitals approved to join the AarogyaCare network."
        />
        {loading && <p className="text-muted">Loading hospitals…</p>}
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        {!loading && !error && hospitals.length === 0 && (
          <Card><p className="text-muted">No hospitals are currently listed.</p></Card>
        )}
        {!loading && hospitals.length > 0 && (
          <div className="form-grid">
            {hospitals.map((hospital) => (
              <Card key={hospital._id}>
                <h3>{hospital.name}</h3>
                <p>{hospital.address}, {hospital.city}, {hospital.state}</p>
                <p className="text-muted">Local timezone: {hospital.timezone}</p>
                <p className="text-muted">
                  {hospital.contactPhone} · {hospital.contactEmail}
                </p>
              </Card>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default HospitalsPage;
