import { Navigate, Route, Routes } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import AppointmentsPage from '../pages/AppointmentsPage';
import BookAppointmentPage from '../pages/BookAppointmentPage';
import DoctorDetailsPage from '../pages/DoctorDetailsPage';
import DoctorsPage from '../pages/DoctorsPage';
import HospitalAdminPage from '../pages/HospitalAdminPage';
import HospitalDoctorsPage from '../pages/HospitalDoctorsPage';
import HospitalRegisterPage from '../pages/HospitalRegisterPage';
import HospitalsPage from '../pages/HospitalsPage';
import HomePage from '../pages/HomePage';
import LoginPage from '../pages/LoginPage';
import NotFoundPage from '../pages/NotFoundPage';
import PlatformHospitalsPage from '../pages/PlatformHospitalsPage';
import PlatformDoctorsPage from '../pages/PlatformDoctorsPage';
import DoctorSchedulePage from '../pages/DoctorSchedulePage';
import RegisterPage from '../pages/RegisterPage';
import StaffDashboardPage from '../pages/StaffDashboardPage';

function AppRoutes({
  user,
  authLoading,
  appointmentCount,
  appError,
  onAuthenticate,
  onLogout,
  onBookAppointment,
  onCancelAppointment,
  onUpdateAppointmentStatus,
  onUpdatePatientProfile,
}) {
  const protectedPage = (roles, page) => {
    if (authLoading) {
      return <p className="container text-muted">Checking your session…</p>;
    }
    if (!user) {
      return <Navigate to="/login" replace />;
    }
    if (!roles.includes(user.role)) {
      const destination =
        user.role === 'patient'
          ? '/appointments'
          : user.role === 'hospitalAdmin'
            ? '/hospital'
            : user.role === 'platformAdmin'
              ? '/platform/hospitals'
              : '/staff';
      return <Navigate to={destination} replace />;
    }
    return page;
  };

  return (
    <Routes>
      <Route
        element={
          <MainLayout
            appointmentCount={appointmentCount}
            user={user}
            onLogout={onLogout}
            appError={appError}
          />
        }
      >
        <Route path="/" element={<HomePage />} />
        <Route path="/hospitals" element={<HospitalsPage />} />
        <Route path="/hospitals/register" element={<HospitalRegisterPage />} />
        <Route path="/doctors" element={<DoctorsPage />} />
        <Route path="/doctors/:doctorId" element={<DoctorDetailsPage />} />
        <Route
          path="/book"
          element={protectedPage(
            ['patient'],
            <BookAppointmentPage
              user={user}
              onBookAppointment={onBookAppointment}
            />
          )}
        />
        <Route
          path="/appointments"
          element={protectedPage(
            ['patient'],
            <AppointmentsPage
              user={user}
              onCancelAppointment={onCancelAppointment}
              onUpdateProfile={onUpdatePatientProfile}
            />
          )}
        />
        <Route
          path="/staff"
          element={protectedPage(
            ['staff', 'doctor'],
            <StaffDashboardPage
              user={user}
              onUpdateStatus={onUpdateAppointmentStatus}
            />
          )}
        />
        <Route
          path="/hospital"
          element={protectedPage(
            ['hospitalAdmin'],
            <HospitalAdminPage user={user} />
          )}
        />
        <Route
          path="/hospital/appointments"
          element={protectedPage(
            ['hospitalAdmin'],
            <StaffDashboardPage
              user={user}
              onUpdateStatus={onUpdateAppointmentStatus}
            />
          )}
        />
        <Route
          path="/hospital/doctors"
          element={protectedPage(['hospitalAdmin'], <HospitalDoctorsPage user={user} />)}
        />
        <Route
          path="/hospital/doctors/:doctorId/schedule"
          element={protectedPage(['hospitalAdmin'], <DoctorSchedulePage user={user} />)}
        />
        <Route
          path="/platform/hospitals"
          element={protectedPage(['platformAdmin'], <PlatformHospitalsPage />)}
        />
        <Route
          path="/platform/doctors"
          element={protectedPage(['platformAdmin'], <PlatformDoctorsPage />)}
        />
        <Route
          path="/login"
          element={<LoginPage onAuthenticate={onAuthenticate} onLogout={onLogout} />}
        />
        <Route
          path="/register"
          element={<RegisterPage onAuthenticate={onAuthenticate} />}
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default AppRoutes;
