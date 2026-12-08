import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import logo from '../assets/aarogyacare-logo.svg';
import Button from './Button';

function Navbar({ appointmentCount = 0, user, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand" onClick={closeMenu}>
          <img src={logo} alt="AarogyaCare logo" />
          <div>
            <span>AarogyaCare</span>
            <span className="brand-subtitle">Clinic & Appointments</span>
          </div>
        </Link>

        <button
          type="button"
          className="nav-toggle"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-controls="primary-navigation"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
        >
          {menuOpen ? (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M6 6L18 18M18 6L6 18"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M4 7H20M4 12H20M4 17H20"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          )}
        </button>

        <nav
          id="primary-navigation"
          className={`nav-menu ${menuOpen ? 'open' : ''}`}
          aria-label="Main navigation"
        >
          <div className="nav-links">
            <NavLink
              to="/"
              end
              onClick={closeMenu}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              Home
            </NavLink>
            <NavLink
              to="/doctors"
              onClick={closeMenu}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              Find Doctors
            </NavLink>
            <NavLink
              to="/hospitals"
              onClick={closeMenu}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              Hospitals
            </NavLink>
            {user?.role === 'patient' && (
              <NavLink
                to="/appointments"
                onClick={closeMenu}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                My Appointments
                {appointmentCount > 0 && <span className="nav-badge">{appointmentCount}</span>}
              </NavLink>
            )}
            {(user?.role === 'staff' || user?.role === 'doctor') && (
              <NavLink
                to="/staff"
                onClick={closeMenu}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                Staff Desk
              </NavLink>
            )}
            {user?.role === 'hospitalAdmin' && (
              <>
                <NavLink to="/hospital" onClick={closeMenu} className="nav-link">
                  My Hospital
                </NavLink>
                <NavLink to="/hospital/doctors" onClick={closeMenu} className="nav-link">
                  Manage Doctors
                </NavLink>
              </>
            )}
            {user?.role === 'platformAdmin' && (
              <>
                <NavLink to="/platform/hospitals" onClick={closeMenu} className="nav-link">
                  Hospital Reviews
                </NavLink>
                <NavLink to="/platform/doctors" onClick={closeMenu} className="nav-link">
                  Doctor Directory
                </NavLink>
              </>
            )}
          </div>

          <div className="nav-actions">
            {user ? (
              <>
                <span className="nav-link">{user.name}</span>
                <button type="button" className="nav-link nav-logout" onClick={onLogout}>
                  Logout
                </button>
                {user.role === 'patient' && (
                  <Button
                    to="/book"
                    variant="primary"
                    className="nav-cta"
                    onClick={closeMenu}
                  >
                    Book Appointment
                  </Button>
                )}
              </>
            ) : (
              <>
                <NavLink
                  to="/login"
                  onClick={closeMenu}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                  Login
                </NavLink>
                <NavLink
                  to="/register"
                  onClick={closeMenu}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                  Register
                </NavLink>
                <NavLink
                  to="/hospitals/register"
                  onClick={closeMenu}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                  Register Hospital
                </NavLink>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}

export default Navbar;
