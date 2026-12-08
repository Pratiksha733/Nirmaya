import { Link } from 'react-router-dom';
import logo from '../assets/aarogyacare-logo.svg';
import { clinicInfo } from '../data/clinicData';

function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <Link to="/" className="footer-logo">
              <img src={logo} alt="AarogyaCare logo" />
              <span>{clinicInfo.name}</span>
            </Link>
            <p className="footer-description">{clinicInfo.tagline}</p>
            <span className="pill pill-terracotta">Trusted Indian Clinic Network</span>
          </div>

          <div>
            <h4>Quick Links</h4>
            <ul className="footer-links">
              <li>
                <Link to="/">Home</Link>
              </li>
              <li>
                <Link to="/doctors">Find Doctors</Link>
              </li>
              <li>
                <Link to="/book">Book Appointment</Link>
              </li>
              <li>
                <Link to="/appointments">My Appointments</Link>
              </li>
              <li>
                <Link to="/staff">Staff Desk</Link>
              </li>
              <li>
                <Link to="/login">Login</Link>
              </li>
              <li>
                <Link to="/register">Register</Link>
              </li>
            </ul>
          </div>

        </div>

        <div className="footer-bottom">
          <span>© {currentYear} {clinicInfo.name}. All rights reserved.</span>
          <span>Built with React & Vite</span>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
