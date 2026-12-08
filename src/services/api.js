const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const TOKEN_STORAGE_KEY = 'niramaya_token';

function queryString(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== 'All') {
      query.set(key, String(value));
    }
  });
  const value = query.toString();
  return value ? `?${value}` : '';
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function request(endpoint, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || `Request failed with status ${response.status}`);
  }

  return data;
}

export const authApi = {
  register: (payload) =>
    request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  me: () => request('/auth/me'),
  updateProfile: (payload) =>
    request('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  logout: () =>
    request('/auth/logout', {
      method: 'POST',
    }),
};

export const hospitalsApi = {
    register: (payload) =>
      request('/hospitals/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    getPublic: () => request('/hospitals'),
    getAllAdmin: (params = {}) => request(`/hospitals/admin${queryString(params)}`),
    getPending: () => request('/hospitals/admin/pending'),
    getAdminView: (hospitalId) => request(`/hospitals/${hospitalId}/admin`),
    approve: (hospitalId) =>
      request(`/hospitals/${hospitalId}/approve`, { method: 'POST' }),
    reject: (hospitalId, reason = '') =>
      request(`/hospitals/${hospitalId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
};

export const doctorsApi = {
  getAll: (params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '' && value !== 'All') {
        query.set(key, String(value));
      }
    });
    const qs = query.toString();
    return request(`/doctors${qs ? `?${qs}` : ''}`);
  },
  getById: (id, hospitalId) =>
    request(`/doctors/${id}${hospitalId ? `?hospitalId=${encodeURIComponent(hospitalId)}` : ''}`),
  getAvailableSlots: (id, date, hospitalId) => {
    const query = new URLSearchParams();
    if (date) query.set('date', date);
    if (hospitalId) query.set('hospitalId', hospitalId);
    const qs = query.toString();
    return request(`/doctors/${id}/slots${qs ? `?${qs}` : ''}`);
  },
  getHospitalDoctors: (hospitalId, params = {}) =>
    request(`/doctors/hospitals/${hospitalId}${queryString(params)}`),
  getPlatformDoctors: (params = {}) =>
    request(`/doctors/platform${queryString(params)}`),
  addToHospital: (hospitalId, payload) =>
    request(`/doctors/hospitals/${hospitalId}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateHospitalAssociation: (hospitalId, associationId, payload) =>
    request(`/doctors/hospitals/${hospitalId}/${associationId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  updateHospitalAssociationStatus: (hospitalId, associationId, status) =>
    request(`/doctors/hospitals/${hospitalId}/${associationId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};

export const schedulesApi = {
  get: (hospitalId, doctorId) =>
    request(`/doctor-schedules/hospitals/${hospitalId}/doctors/${doctorId}`),
  save: (hospitalId, doctorId, payload) =>
    request(`/doctor-schedules/hospitals/${hospitalId}/doctors/${doctorId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  updateUnavailableDate: (hospitalId, doctorId, date, blocked) =>
    request(`/doctor-schedules/hospitals/${hospitalId}/doctors/${doctorId}/unavailable-dates`, {
      method: 'PATCH',
      body: JSON.stringify({ date, blocked }),
    }),
};

export const appointmentsApi = {
  book: (payload) =>
    request('/appointments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMy: (params = {}) => request(`/appointments/my${queryString(params)}`),
  getQueue: (params = {}) => {
    return request(`/appointments/queue${queryString(params)}`);
  },
  getById: (id) => request(`/appointments/${id}`),
  cancel: (id) =>
    request(`/appointments/${id}/cancel`, {
      method: 'PATCH',
    }),
  updateStatus: (id, status) =>
    request(`/appointments/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};

export const dashboardApi = {
  getPlatform: () => request('/dashboard/platform'),
  getHospital: () => request('/dashboard/hospital'),
  getDoctor: () => request('/dashboard/doctor'),
  getPatient: () => request('/dashboard/patient'),
};

export const notesApi = {
  add: (payload) =>
    request('/patient-notes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getByAppointment: (appointmentId) =>
    request(`/patient-notes/appointment/${appointmentId}`),
  getByPatient: (patientId, params = {}) =>
    request(`/patient-notes/patient/${patientId}${queryString(params)}`),
};
