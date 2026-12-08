import { Outlet } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

function MainLayout({ appointmentCount, user, onLogout, appError }) {
  return (
    <div className="app-shell">
      <Navbar appointmentCount={appointmentCount} user={user} onLogout={onLogout} />
      <main className="main-content">
        {appError && (
          <div className="container alert alert-error" role="alert">
            {appError}
          </div>
        )}
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

export default MainLayout;
