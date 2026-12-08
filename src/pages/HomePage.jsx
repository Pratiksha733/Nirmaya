import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import heroDoctorPhoto from '../assets/doctors/hero-indian-doctor.jpg';
import Button from '../components/Button';
import Card from '../components/Card';
import DoctorCard from '../components/DoctorCard';
import EmptyState from '../components/EmptyState';
import SectionHeader from '../components/SectionHeader';
import SpecialtyCard from '../components/SpecialtyCard';
import {
  howItWorksSteps,
  specialties,
  whyChooseUsItems,
} from '../data/clinicData';
import { doctorsApi } from '../services/api';

function HomePage() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [locationQuery, setLocationQuery] = useState('');
  const [featuredDoctors, setFeaturedDoctors] = useState([]);
  const [doctorsError, setDoctorsError] = useState('');

  useEffect(() => {
    let active = true;
    doctorsApi.getAll({ featured: true })
      .then((response) => {
        if (active) {
          setFeaturedDoctors(response.doctors || []);
        }
      })
      .catch((error) => {
        if (active) {
          setDoctorsError(error.message);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const handleHeroSearch = (event) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) {
      params.set('search', searchQuery.trim());
    }
    if (locationQuery.trim()) {
      params.set('location', locationQuery.trim());
    }
    const queryString = params.toString();
    navigate(queryString ? `/doctors?${queryString}` : '/doctors');
  };

  return (
    <>
      {/* 1. Hero Section */}
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <span className="section-eyebrow">AarogyaCare • Trusted Indian Clinics</span>
            <h1 className="hero-title">Your Health, Our Priority</h1>
            <p className="hero-description">
              Discover qualified Indian doctors near you, compare transparent
              consultation fees, and book same-day clinic appointments with zero
              waiting-room hassle.
            </p>

            <form className="hero-search-card" onSubmit={handleHeroSearch}>
              <div className="hero-search-grid">
                <div className="form-group">
                  <label htmlFor="hero-search" className="form-label">
                    Doctor or Specialty
                  </label>
                  <input
                    id="hero-search"
                    type="text"
                    className="form-control"
                    placeholder="e.g. Cardiologist, Dr. Ananya..."
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="hero-location" className="form-label">
                    City / Location
                  </label>
                  <input
                    id="hero-location"
                    type="text"
                    className="form-control"
                    placeholder="e.g. Bengaluru, Pune, Mumbai"
                    value={locationQuery}
                    onChange={(event) => setLocationQuery(event.target.value)}
                  />
                </div>

                <Button type="submit" variant="primary" size="lg">
                  Find Doctors
                </Button>
              </div>
            </form>

            <div className="hero-actions">
              <Button to="/book" variant="primary" size="lg">
                Book Appointment
              </Button>
              <Button to="/doctors" variant="outline" size="lg">
                View All Specialists
              </Button>
            </div>

          </div>

          <div className="hero-visual">
            <img
              src={heroDoctorPhoto}
              alt="Smiling Indian physician in a white coat at an AarogyaCare clinic"
              className="hero-photo"
            />
            <div className="hero-floating-badge">
              <div>
                <strong style={{ display: 'block', fontSize: '0.95rem' }}>
                  Verified Indian Specialists
                </strong>
                <span className="detail-label">
                  In-clinic consultations across Bengaluru, Mumbai, Pune & Delhi
                </span>
              </div>
              <span className="pill pill-terracotta">Open Today</span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Popular Specialties */}
      <section className="section section-sage">
        <div className="container">
          <div className="toolbar">
            <SectionHeader
              eyebrow="Popular Specialties"
              title="Find Care by Medical Department"
              subtitle="Select a specialty to explore experienced doctors and available clinic timings."
            />
            <Button to="/doctors" variant="outline">
              Explore All →
            </Button>
          </div>

          <div className="card-grid">
            {specialties.map((specialty) => (
              <SpecialtyCard key={specialty.id} specialty={specialty} />
            ))}
          </div>
        </div>
      </section>

      {/* 3. Featured Doctors */}
      <section className="section section-white">
        <div className="container">
          <div className="toolbar">
            <SectionHeader
              eyebrow="Featured Doctors"
              title="Consult Experienced Indian Doctors"
              subtitle="Verified specialists with transparent consultation fees and instant slot booking."
            />
            <Button to="/doctors" variant="outline">
              Find Doctors →
            </Button>
          </div>

          {featuredDoctors.length > 0 ? (
            <div className="featured-grid">
              {featuredDoctors.map((doctor) => (
                <DoctorCard
                  key={doctor.hospitalDoctorId || doctor._id || doctor.id}
                  doctor={doctor}
                />
              ))}
            </div>
          ) : !doctorsError ? (
            <p className="text-muted">No featured doctors are currently listed.</p>
          ) : null}
          {doctorsError && (
            <div className="alert alert-error" role="alert">{doctorsError}</div>
          )}
        </div>
      </section>

      {/* 4. How It Works */}
      <section className="section section-beige">
        <div className="container">
          <SectionHeader
            eyebrow="How It Works"
            title="Book Your Clinic Visit in 3 Simple Steps"
            subtitle="Designed to get you from searching for a doctor to a confirmed appointment in under a minute."
            align="center"
          />

          <div className="steps-grid">
            {howItWorksSteps.map((item) => (
              <Card key={item.step} elevated>
                <span className="step-number">{item.step}</span>
                <h3 style={{ margin: 0 }}>{item.title}</h3>
                <p className="text-muted" style={{ margin: 0 }}>
                  {item.description}
                </p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Why Choose Us */}
      <section className="section section-sage">
        <div className="container">
          <SectionHeader
            eyebrow="Why Choose Us"
            title="Healthcare Built Around Patient Comfort"
            subtitle="Warm, reliable clinic experiences powered by clear scheduling and trusted doctors."
          />

          <div className="steps-grid">
            {whyChooseUsItems.map((item) => (
              <Card key={item.badge}>
                <span className="why-badge">{item.badge}</span>
                <h3 style={{ margin: 0 }}>{item.title}</h3>
                <p className="text-muted" style={{ margin: 0 }}>
                  {item.description}
                </p>
              </Card>
            ))}
          </div>

          <div
            className="card card-beige"
            style={{
              marginTop: '2rem',
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <h3 style={{ margin: '0 0 0.25rem' }}>
                Ready to schedule your clinic visit?
              </h3>
              <p className="text-muted" style={{ margin: 0 }}>
                Choose your preferred doctor and time slot online in seconds.
              </p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
              <Button to="/doctors" variant="outline">
                Find Doctors
              </Button>
              <Button to="/book" variant="primary">
                Book Appointment
              </Button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export default HomePage;
