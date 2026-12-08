import { useCallback, useEffect, useState } from 'react';
import {
  appointmentsApi,
  authApi,
  dashboardApi,
  getStoredToken,
  setStoredToken,
} from './services/api';
import AppRoutes from './routes/AppRoutes';

function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [appointmentCount, setAppointmentCount] = useState(0);
  const [appError, setAppError] = useState('');

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      if (!getStoredToken()) {
        setAuthLoading(false);
        return;
      }

      try {
        const response = await authApi.me();
        if (active) {
          setUser(response.user);
        }
      } catch (error) {
        setStoredToken(null);
        if (active) {
          setAppError(error.message);
        }
      } finally {
        if (active) {
          setAuthLoading(false);
        }
      }
    }

    restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const refreshAppointmentCount = useCallback(async () => {
    if (!user) {
      setAppointmentCount(0);
      return;
    }

    try {
      let response;
      if (user.role === 'patient') {
        response = await dashboardApi.getPatient();
      } else if (user.role === 'staff' || user.role === 'hospitalAdmin') {
        response = await dashboardApi.getHospital();
      } else if (user.role === 'doctor') {
        response = await dashboardApi.getDoctor();
      } else if (user.role === 'platformAdmin') {
        response = await dashboardApi.getPlatform();
      } else {
        setAppointmentCount(0);
        return;
      }
      const stats = response.statistics.appointments;
      setAppointmentCount(stats.upcoming ?? stats.total ?? 0);
      setAppError('');
    } catch (error) {
      setAppError(error.message);
    }
  }, [user]);

  useEffect(() => {
    refreshAppointmentCount();
  }, [refreshAppointmentCount]);

  const handleAuthenticate = useCallback(async (response) => {
    setStoredToken(response.token);
    try {
      const profile = await authApi.me();
      setUser(profile.user);
      setAppError('');
      return profile.user;
    } catch (error) {
      setStoredToken(null);
      setUser(null);
      throw error;
    }
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (error) {
      setAppError(error.message);
    } finally {
      setStoredToken(null);
      setUser(null);
      setAppointmentCount(0);
    }
  }, []);

  const handleBookAppointment = useCallback(async (payload) => {
    const response = await appointmentsApi.book(payload);
    await refreshAppointmentCount();
    return response.appointment;
  }, [refreshAppointmentCount]);

  const handleCancelAppointment = useCallback(async (appointmentId) => {
    await appointmentsApi.cancel(appointmentId);
    await refreshAppointmentCount();
  }, [refreshAppointmentCount]);

  const handleUpdateAppointmentStatus = useCallback(async (appointmentId, status) => {
    await appointmentsApi.updateStatus(appointmentId, status);
    await refreshAppointmentCount();
  }, [refreshAppointmentCount]);

  const handleUpdatePatientProfile = useCallback(async (payload) => {
    const response = await authApi.updateProfile(payload);
    setUser(response.user);
    return response.user;
  }, []);

  return (
    <AppRoutes
      user={user}
      authLoading={authLoading}
      appointmentCount={appointmentCount}
      appError={appError}
      onAuthenticate={handleAuthenticate}
      onLogout={handleLogout}
      onBookAppointment={handleBookAppointment}
      onCancelAppointment={handleCancelAppointment}
      onUpdateAppointmentStatus={handleUpdateAppointmentStatus}
      onUpdatePatientProfile={handleUpdatePatientProfile}
    />
  );
}

export default App;
