import assert from 'node:assert/strict';
import test from 'node:test';
import Appointment from '../src/models/Appointment.js';
import Doctor from '../src/models/Doctor.js';
import Hospital from '../src/models/Hospital.js';
import HospitalDoctor from '../src/models/HospitalDoctor.js';
import User from '../src/models/User.js';
import {
  getDoctorDashboard,
  getHospitalDashboard,
  getPatientDashboard,
  getPlatformDashboard,
} from '../src/controllers/dashboardController.js';

const HOSPITAL_ID = '507f1f77bcf86cd799439011';
const DOCTOR_ID = '507f1f77bcf86cd799439012';
const PATIENT_ID = '507f1f77bcf86cd799439013';

function createMockRes() {
  return {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function createListQuery(result) {
  return {
    populate() {
      return this;
    },
    sort() {
      return this;
    },
    limit() {
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    },
  };
}

test('platform dashboard statistics come from model counts and grouped appointments', async () => {
  const originals = {
    hospitalCount: Hospital.countDocuments,
    doctorCount: Doctor.countDocuments,
    userCount: User.countDocuments,
    appointmentAggregate: Appointment.aggregate,
  };
  const filters = [];
  Hospital.countDocuments = async (filter) => {
    filters.push(['hospital', filter]);
    if (filter.approvalStatus === 'approved') return 3;
    if (filter.approvalStatus === 'pending') return 2;
    if (filter.isActive === true) return 3;
    if (filter.isActive && filter.isActive.$ne === true) return 2;
    return 5;
  };
  Doctor.countDocuments = async (filter) => filter.isActive ? 4 : 7;
  User.countDocuments = async (filter) =>
    filter.role === 'patient' ? 19 : 0;
  Appointment.aggregate = async () => [
    { _id: 'Booked', count: 6 },
    { _id: 'Completed', count: 4 },
  ];

  try {
    const res = createMockRes();
    let capturedError = null;
    await getPlatformDashboard({}, res, (error) => {
      capturedError = error;
    });

    assert.equal(capturedError, null);
    assert.deepEqual(res.body.statistics.hospitals, {
      total: 5,
      approved: 3,
      pending: 2,
      active: 3,
      inactive: 2,
    });
    assert.deepEqual(res.body.statistics.doctors, { total: 7, active: 4 });
    assert.deepEqual(res.body.statistics.patients, { total: 19 });
    assert.equal(res.body.statistics.appointments.total, 10);
    assert.equal(res.body.statistics.appointments.statusCounts.Booked, 6);
  } finally {
    Hospital.countDocuments = originals.hospitalCount;
    Doctor.countDocuments = originals.doctorCount;
    User.countDocuments = originals.userCount;
    Appointment.aggregate = originals.appointmentAggregate;
  }
});

test('hospital dashboard metrics and lists stay scoped to the authenticated hospital', async () => {
  const originals = {
    hospitalFindById: Hospital.findById,
    hospitalDoctorCount: HospitalDoctor.countDocuments,
    hospitalDoctorFind: HospitalDoctor.find,
    appointmentCount: Appointment.countDocuments,
    appointmentAggregate: Appointment.aggregate,
    appointmentFind: Appointment.find,
  };
  const hospitalFilters = [];
  const appointmentFilters = [];
  Hospital.findById = () => ({
    select: async () => ({
      _id: HOSPITAL_ID,
      name: 'Fictional Clinic',
      city: 'Pune',
      state: 'Maharashtra',
      timezone: 'UTC',
      approvalStatus: 'approved',
      isActive: true,
    }),
  });
  HospitalDoctor.countDocuments = async (filter) => {
    hospitalFilters.push(filter);
    return filter.status === 'active' ? 2 : filter.status === 'inactive' ? 1 : 3;
  };
  HospitalDoctor.find = (filter) => {
    hospitalFilters.push(filter);
    return createListQuery([]);
  };
  Appointment.countDocuments = async (filter) => {
    appointmentFilters.push(filter);
    return 0;
  };
  Appointment.aggregate = async ([matchStage]) => {
    appointmentFilters.push(matchStage.$match);
    return [];
  };
  Appointment.find = (filter) => {
    appointmentFilters.push(filter);
    return createListQuery([]);
  };

  try {
    const res = createMockRes();
    let capturedError = null;
    await getHospitalDashboard(
      { user: { role: 'hospitalAdmin', hospitalId: HOSPITAL_ID } },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(capturedError, null);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.statistics.doctors.total, 3);
    assert.ok(hospitalFilters.every((filter) => String(filter.hospitalId) === HOSPITAL_ID));
    assert.ok(appointmentFilters.every((filter) => String(filter.hospitalId) === HOSPITAL_ID));
  } finally {
    Hospital.findById = originals.hospitalFindById;
    HospitalDoctor.countDocuments = originals.hospitalDoctorCount;
    HospitalDoctor.find = originals.hospitalDoctorFind;
    Appointment.countDocuments = originals.appointmentCount;
    Appointment.aggregate = originals.appointmentAggregate;
    Appointment.find = originals.appointmentFind;
  }
});

test('patient dashboard aggregates only the authenticated patient appointments', async () => {
  const originalCountDocuments = Appointment.countDocuments;
  const originalAggregate = Appointment.aggregate;
  const filters = [];
  Appointment.countDocuments = async (filter) => {
    filters.push(filter);
    return filter.$expr ? 2 : 5;
  };
  Appointment.aggregate = async ([matchStage]) => {
    filters.push(matchStage.$match);
    return [{ _id: 'Completed', count: 3 }];
  };

  try {
    const res = createMockRes();
    let capturedError = null;
    await getPatientDashboard(
      { user: { _id: PATIENT_ID, role: 'patient' } },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(capturedError, null);
    assert.equal(res.body.statistics.appointments.total, 5);
    assert.equal(res.body.statistics.appointments.upcoming, 2);
    assert.equal(res.body.statistics.appointments.history, 3);
    assert.equal(res.body.statistics.appointments.completed, 3);
    assert.ok(filters.every((filter) => String(filter.patientId) === PATIENT_ID));
  } finally {
    Appointment.countDocuments = originalCountDocuments;
    Appointment.aggregate = originalAggregate;
  }
});

test('doctor dashboard rejects accounts without a linked doctor profile', async () => {
  const res = createMockRes();
  let capturedError = null;
  await getDoctorDashboard(
    { user: { _id: '507f1f77bcf86cd799439014', role: 'doctor', doctorId: null } },
    res,
    (error) => {
      capturedError = error;
    }
  );

  assert.equal(res.statusCode, 403);
  assert.match(capturedError.message, /doctor assignment is required/i);
});
