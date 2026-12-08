import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Button from '../components/Button';
import Card from '../components/Card';
import DoctorCard from '../components/DoctorCard';
import EmptyState from '../components/EmptyState';
import SectionHeader from '../components/SectionHeader';
import { doctorsApi } from '../services/api';

const FEE_RANGES = [
  { value: 'all', label: 'All Fees' },
  { value: 'under-600', label: 'Under ₹600' },
  { value: '600-800', label: '₹600 – ₹800' },
  { value: 'above-800', label: 'Above ₹800' },
];

function DoctorsPage() {
  const [searchParams] = useSearchParams();
  const initialSpecialty = searchParams.get('specialty') || 'All';
  const initialSearch = searchParams.get('search') || '';
  const initialCity = searchParams.get('location') || 'All';

  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [selectedSpecialty, setSelectedSpecialty] = useState(initialSpecialty);
  const [selectedCity, setSelectedCity] = useState(initialCity);
  const [selectedFeeRange, setSelectedFeeRange] = useState('all');
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    doctorsApi.getAll()
      .then((response) => {
        if (active) {
          setDoctors(response.doctors || []);
        }
      })
      .catch((requestError) => {
        if (active) {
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
  }, []);

  const specialtyOptions = [
    'All',
    ...new Set(doctors.map((doctor) => doctor.specialization).filter(Boolean)),
  ];
  const cityOptions = ['All', ...new Set(doctors.map((doctor) => doctor.city).filter(Boolean))];

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedSpecialty('All');
    setSelectedCity('All');
    setSelectedFeeRange('all');
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedSpecialty !== 'All' ||
    selectedCity !== 'All' ||
    selectedFeeRange !== 'all';

  const filteredDoctors = doctors.filter((doctor) => {
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      query === '' ||
      doctor.name.toLowerCase().includes(query) ||
      doctor.specialization.toLowerCase().includes(query) ||
      doctor.hospitalName.toLowerCase().includes(query);

    const matchesSpecialty =
      selectedSpecialty === 'All' || doctor.specialization === selectedSpecialty;

    const matchesCity =
      selectedCity === 'All' ||
      doctor.city.toLowerCase().includes(selectedCity.toLowerCase());

    const fee = doctor.consultationFee;
    const matchesFee =
      selectedFeeRange === 'all' ||
      (selectedFeeRange === 'under-600' && fee < 600) ||
      (selectedFeeRange === '600-800' && fee >= 600 && fee <= 800) ||
      (selectedFeeRange === 'above-800' && fee > 800);

    return matchesSearch && matchesSpecialty && matchesCity && matchesFee;
  });

  return (
    <section className="section">
      <div className="container">
        <SectionHeader
          eyebrow="Find Doctors"
          title="Consult Verified Indian Specialists"
          subtitle="Search by doctor name or specialization, and filter by city or consultation fee."
        />

        <Card variant="sage" className="doctors-filter-panel">
          <div className="doctors-filter-grid">
            <div className="form-group">
              <label htmlFor="doctor-search" className="form-label">
                Search Name or Specialization
              </label>
              <input
                id="doctor-search"
                type="search"
                className="form-control"
                placeholder="e.g. Dr. Ananya, Cardiologist..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="city-filter" className="form-label">
                City
              </label>
              <select
                id="city-filter"
                className="form-control"
                value={selectedCity}
                onChange={(event) => setSelectedCity(event.target.value)}
              >
                {cityOptions.map((city) => (
                  <option key={city} value={city}>
                    {city === 'All' ? 'All Cities' : city}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="fee-filter" className="form-label">
                Consultation Fee
              </label>
              <select
                id="fee-filter"
                className="form-control"
                value={selectedFeeRange}
                onChange={(event) => setSelectedFeeRange(event.target.value)}
              >
                {FEE_RANGES.map((range) => (
                  <option key={range.value} value={range.value}>
                    {range.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="doctors-filter-bottom">
            <div className="filter-pills" role="group" aria-label="Filter by specialization">
              {specialtyOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`filter-pill ${selectedSpecialty === option ? 'active' : ''}`}
                  onClick={() => setSelectedSpecialty(option)}
                >
                  {option}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span className="text-muted" style={{ fontSize: '0.88rem', fontWeight: 600 }}>
                Showing {filteredDoctors.length} of {doctors.length} doctors
              </span>
              {hasActiveFilters && (
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  Reset Filters
                </Button>
              )}
            </div>
          </div>
        </Card>

        {loading ? (
          <p className="text-muted">Loading doctors…</p>
        ) : error ? null : filteredDoctors.length > 0 ? (
          <div className="card-grid" style={{ marginTop: '1.5rem' }}>
            {filteredDoctors.map((doctor) => (
              <DoctorCard
                key={doctor.hospitalDoctorId || doctor._id || doctor.id}
                doctor={doctor}
              />
            ))}
          </div>
        ) : (
          <div style={{ marginTop: '1.5rem' }}>
            <EmptyState
              title={doctors.length === 0 ? 'No doctors are currently listed' : 'No doctors match your filters'}
              description={
                doctors.length === 0
                  ? 'Real doctor profiles will appear here when they are added to the clinic directory.'
                  : 'Try adjusting the city, consultation fee range, or search keyword.'
              }
              actionLabel="Book Any Available Slot"
              actionTo="/book"
            />
          </div>
        )}
        {error && <div className="alert alert-error" role="alert">{error}</div>}
      </div>
    </section>
  );
}

export default DoctorsPage;
