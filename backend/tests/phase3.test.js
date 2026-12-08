import assert from 'node:assert/strict';
import test from 'node:test';
import Appointment, {
  ACTIVE_APPOINTMENT_STATUSES,
} from '../src/models/Appointment.js';
import Doctor from '../src/models/Doctor.js';
import DoctorSchedule from '../src/models/DoctorSchedule.js';
import Hospital from '../src/models/Hospital.js';
import HospitalDoctor from '../src/models/HospitalDoctor.js';
import { getDoctorAvailability } from '../src/services/availabilityService.js';
import {
  generateScheduleSlots,
  hasRecurringScheduleOverlap,
  isPastLocalDateTime,
} from '../src/services/localTimeService.js';
import {
  bookAppointment,
  cancelAppointment,
  getAppointmentById,
  getMyAppointments,
  getStaffQueue,
  updateAppointmentStatus,
} from '../src/controllers/appointmentController.js';
import { authorizeDoctorScheduleAccess } from '../src/middleware/authMiddleware.js';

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

test('schedule slots exclude past times and break overlaps in hospital local time', () => {
  const schedule = {
    workingDays: [2],
    unavailableDates: [],
    startTime: '09:00',
    endTime: '12:00',
    consultationDurationMinutes: 30,
    breakStartTime: '10:30',
    breakEndTime: '11:00',
  };
  const now = new Date('2030-01-01T04:30:00.000Z');

  assert.deepEqual(
    generateScheduleSlots(schedule, '2030-01-01', 'Asia/Kolkata', now),
    ['11:00', '11:30']
  );
  assert.equal(
    isPastLocalDateTime('2030-01-01', '09:30', 'Asia/Kolkata', now),
    true
  );
  assert.equal(
    isPastLocalDateTime('2030-01-01', '10:30', 'Asia/Kolkata', now),
    false
  );
});

test('schedule slots are empty on unavailable dates and non-working days', () => {
  const schedule = {
    workingDays: [2],
    unavailableDates: ['2030-01-01'],
    startTime: '09:00',
    endTime: '10:00',
    consultationDurationMinutes: 30,
    breakStartTime: '',
    breakEndTime: '',
  };
  const now = new Date('2029-12-31T00:00:00.000Z');

  assert.deepEqual(
    generateScheduleSlots(schedule, '2030-01-01', 'UTC', now),
    []
  );
  assert.deepEqual(
    generateScheduleSlots(schedule, '2030-01-02', 'UTC', now),
    []
  );
});

test('recurring schedules reject overlapping local hours across dates', () => {
  const firstSchedule = {
    workingDays: [1],
    startTime: '09:00',
    endTime: '12:00',
  };
  const overlappingSchedule = {
    workingDays: [1],
    startTime: '11:00',
    endTime: '13:00',
  };
  const separateSchedule = {
    workingDays: [2],
    startTime: '09:00',
    endTime: '12:00',
  };

  assert.equal(
    hasRecurringScheduleOverlap(
      firstSchedule,
      'UTC',
      overlappingSchedule,
      'UTC',
      new Date('2030-01-01T00:00:00.000Z')
    ),
    true
  );
  assert.equal(
    hasRecurringScheduleOverlap(
      firstSchedule,
      'UTC',
      separateSchedule,
      'UTC',
      new Date('2030-01-01T00:00:00.000Z')
    ),
    false
  );
});

test('recurring overlap detection accounts for daylight-saving timezone offsets', () => {
  assert.equal(
    hasRecurringScheduleOverlap(
      { workingDays: [0], startTime: '06:00', endTime: '07:00' },
      'UTC',
      { workingDays: [0], startTime: '01:00', endTime: '02:00' },
      'America/New_York',
      new Date('2030-01-01T00:00:00.000Z')
    ),
    true
  );
});

test('availability excludes already-booked slots for the requested hospital date', async () => {
  const originals = {
    hospitalFindOne: Hospital.findOne,
    associationFindOne: HospitalDoctor.findOne,
    doctorFindOne: Doctor.findOne,
    scheduleFindOne: DoctorSchedule.findOne,
    appointmentFind: Appointment.find,
  };
  let appointmentFilter;
  let hospitalFilter;
  let associationFilter;
  let doctorFilter;
  const date = '2030-01-01';

  try {
    Hospital.findOne = async (filter) => {
      hospitalFilter = filter;
      return { timezone: 'UTC' };
    };
    HospitalDoctor.findOne = async (filter) => {
      associationFilter = filter;
      return { status: 'active' };
    };
    Doctor.findOne = async (filter) => {
      doctorFilter = filter;
      return { isActive: true };
    };
    DoctorSchedule.findOne = async () => ({
      timezone: 'UTC',
      workingDays: [2],
      unavailableDates: [],
      startTime: '09:00',
      endTime: '11:00',
      consultationDurationMinutes: 60,
      breakStartTime: '',
      breakEndTime: '',
    });
    Appointment.find = (filter) => {
      appointmentFilter = filter;
      return {
        select: async () => [{ time: '09:00' }],
      };
    };

    const availability = await getDoctorAvailability({
      doctorId: 'doctor-id',
      hospitalId: 'hospital-id',
      date,
      now: new Date('2029-12-31T00:00:00.000Z'),
    });

    assert.deepEqual(availability.availableSlots, ['10:00']);
    assert.equal(availability.today, '2029-12-31');
    assert.deepEqual(hospitalFilter, {
      _id: 'hospital-id',
      approvalStatus: 'approved',
      isActive: true,
    });
    assert.deepEqual(associationFilter, {
      hospitalId: 'hospital-id',
      doctorId: 'doctor-id',
      status: 'active',
    });
    assert.deepEqual(doctorFilter, {
      _id: 'doctor-id',
      isActive: true,
    });
    assert.deepEqual(appointmentFilter, {
      doctorId: 'doctor-id',
      hospitalId: 'hospital-id',
      date,
      status: { $ne: 'Cancelled' },
    });
  } finally {
    Hospital.findOne = originals.hospitalFindOne;
    HospitalDoctor.findOne = originals.associationFindOne;
    Doctor.findOne = originals.doctorFindOne;
    DoctorSchedule.findOne = originals.scheduleFindOne;
    Appointment.find = originals.appointmentFind;
  }
});

test('booking rejects a past hospital-local appointment before creating a record', async () => {
  const originals = {
    hospitalFindOne: Hospital.findOne,
    associationFindOne: HospitalDoctor.findOne,
    doctorFindOne: Doctor.findOne,
    scheduleFindOne: DoctorSchedule.findOne,
    appointmentFind: Appointment.find,
    appointmentCreate: Appointment.create,
  };
  let created = false;

  try {
    Hospital.findOne = async () => ({ timezone: 'UTC' });
    HospitalDoctor.findOne = async () => ({ status: 'active' });
    Doctor.findOne = async () => ({ isActive: true });
    DoctorSchedule.findOne = async () => ({
      timezone: 'UTC',
      workingDays: [1, 2, 3, 4, 5, 6, 0],
      unavailableDates: [],
      startTime: '09:00',
      endTime: '17:00',
      consultationDurationMinutes: 30,
      breakStartTime: '',
      breakEndTime: '',
    });
    Appointment.find = () => ({ select: async () => [] });
    Appointment.create = async () => {
      created = true;
    };

    const res = createMockRes();
    let capturedError;
    await bookAppointment(
      {
        body: {
          doctorId: '507f1f77bcf86cd799439011',
          hospitalId: '507f1f77bcf86cd799439012',
          date: '2000-01-01',
          time: '09:00',
        },
        user: { _id: '507f1f77bcf86cd799439013' },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(res.statusCode, 400);
    assert.match(capturedError.message, /in the past/i);
    assert.equal(created, false);
  } finally {
    Hospital.findOne = originals.hospitalFindOne;
    HospitalDoctor.findOne = originals.associationFindOne;
    Doctor.findOne = originals.doctorFindOne;
    DoctorSchedule.findOne = originals.scheduleFindOne;
    Appointment.find = originals.appointmentFind;
    Appointment.create = originals.appointmentCreate;
  }
});

test('booking stores the authenticated patient, hospital fee, schedule, and reference', async () => {
  const originals = {
    hospitalFindOne: Hospital.findOne,
    associationFindOne: HospitalDoctor.findOne,
    doctorFindOne: Doctor.findOne,
    scheduleFindOne: DoctorSchedule.findOne,
    appointmentFind: Appointment.find,
    appointmentCreate: Appointment.create,
    appointmentFindById: Appointment.findById,
  };
  const hospitalId = '507f1f77bcf86cd799439011';
  const doctorId = '507f1f77bcf86cd799439012';
  const scheduleId = '507f1f77bcf86cd799439014';
  const authenticatedPatientId = '507f1f77bcf86cd799439015';
  let createdAppointment;
  let createCount = 0;

  try {
    Hospital.findOne = async () => ({ _id: hospitalId, timezone: 'UTC' });
    HospitalDoctor.findOne = async () => ({
      _id: '507f1f77bcf86cd799439016',
      consultationFee: 175,
    });
    Doctor.findOne = async () => ({ _id: doctorId, isActive: true });
    DoctorSchedule.findOne = async () => ({
      _id: scheduleId,
      timezone: 'UTC',
      workingDays: [0, 1, 2, 3, 4, 5, 6],
      unavailableDates: [],
      startTime: '00:00',
      endTime: '23:59',
      consultationDurationMinutes: 30,
      breakStartTime: '',
      breakEndTime: '',
    });
    Appointment.find = () => ({ select: async () => [] });
    Appointment.create = async (data) => {
      createCount += 1;
      if (createCount > 1) {
        const duplicateError = new Error('Duplicate slot index.');
        duplicateError.code = 11000;
        throw duplicateError;
      }
      createdAppointment = new Appointment(data);
      await createdAppointment.validate();
      return createdAppointment;
    };
    Appointment.findById = () => {
      let populateCount = 0;
      const query = {
        populate() {
          populateCount += 1;
          return populateCount === 3
            ? Promise.resolve(createdAppointment)
            : query;
        },
      };
      return query;
    };

    const appointmentDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const res = createMockRes();
    let capturedError;
    await bookAppointment(
      {
        body: {
          doctorId,
          hospitalId,
          patientId: '507f1f77bcf86cd799439099',
          date: appointmentDate,
          time: '12:00',
        },
        user: { _id: authenticatedPatientId },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(capturedError, undefined);
    assert.equal(res.statusCode, 201);
    assert.equal(
      createdAppointment.patientId.toString(),
      authenticatedPatientId
    );
    assert.equal(createdAppointment.hospitalId.toString(), hospitalId);
    assert.equal(createdAppointment.doctorId.toString(), doctorId);
    assert.equal(createdAppointment.scheduleId.toString(), scheduleId);
    assert.equal(createdAppointment.consultationDurationMinutes, 30);
    assert.equal(createdAppointment.consultationFee, 175);
    assert.equal(createdAppointment.status, 'Booked');
    assert.deepEqual(createdAppointment.statusHistory[0].status, 'Booked');
    assert.match(createdAppointment.appointmentReference, /^NRM-[A-F0-9]{24}$/);
    assert.equal(Appointment.schema.options.timestamps, true);
    assert.equal(
      res.body.appointment.appointmentReference,
      createdAppointment.appointmentReference
    );

    const duplicateRes = createMockRes();
    let duplicateError;
    await bookAppointment(
      {
        body: {
          doctorId,
          hospitalId,
          date: appointmentDate,
          time: '12:00',
        },
        user: { _id: '507f1f77bcf86cd799439017' },
      },
      duplicateRes,
      (error) => {
        duplicateError = error;
      }
    );
    assert.equal(duplicateRes.statusCode, 409);
    assert.match(duplicateError.message, /already booked/i);
  } finally {
    Hospital.findOne = originals.hospitalFindOne;
    HospitalDoctor.findOne = originals.associationFindOne;
    Doctor.findOne = originals.doctorFindOne;
    DoctorSchedule.findOne = originals.scheduleFindOne;
    Appointment.find = originals.appointmentFind;
    Appointment.create = originals.appointmentCreate;
    Appointment.findById = originals.appointmentFindById;
  }
});

test('appointment slot uniqueness is enforced by an active-booking database index', () => {
  const slotIndex = Appointment.schema.indexes().find(
    ([keys]) =>
      keys.doctorId === 1 &&
      keys.hospitalId === 1 &&
      keys.date === 1 &&
      keys.time === 1
  );
  assert.ok(slotIndex);
  assert.equal(slotIndex[1].unique, true);
  assert.deepEqual(
    slotIndex[1].partialFilterExpression.status.$in,
    ACTIVE_APPOINTMENT_STATUSES
  );
  const referenceIndex = Appointment.schema.indexes().find(
    ([keys]) => keys.appointmentReference === 1
  );
  assert.ok(referenceIndex);
  assert.equal(referenceIndex[1].unique, true);
});

test('patients cannot retrieve another patient appointment by changing its ID', async () => {
  const originalFindById = Appointment.findById;
  const ownerId = '507f1f77bcf86cd799439015';
  const appointment = {
    patientId: { _id: ownerId },
  };

  try {
    Appointment.findById = () => {
      const query = {
        populate() {
          return query;
        },
        then(resolve) {
          resolve(appointment);
        },
      };
      return query;
    };

    const res = createMockRes();
    let capturedError;
    await getAppointmentById(
      {
        params: { id: '507f1f77bcf86cd799439099' },
        user: { _id: '507f1f77bcf86cd799439016', role: 'patient' },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(res.statusCode, 403);
    assert.match(capturedError.message, /only view your own appointments/i);
  } finally {
    Appointment.findById = originalFindById;
  }
});

test('patient appointment list is always filtered by the authenticated user', async () => {
  const originalFind = Appointment.find;
  const patientId = '507f1f77bcf86cd799439016';
  let queryFilter;

  try {
    Appointment.find = (filter) => {
      queryFilter = filter;
      const query = {
        populate() {
          return query;
        },
        sort: async () => [],
      };
      return query;
    };

    const res = createMockRes();
    let capturedError;
    await getMyAppointments(
      { user: { _id: patientId } },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(capturedError, undefined);
    assert.deepEqual(queryFilter, { patientId });
    assert.deepEqual(res.body.appointments, []);
  } finally {
    Appointment.find = originalFind;
  }
});

test('appointment queues are scoped to the hospital or assigned doctor', async () => {
  const originalFind = Appointment.find;
  const filters = [];

  try {
    Appointment.find = (filter) => {
      filters.push(filter);
      const query = {
        populate() {
          return query;
        },
        sort: async () => [],
      };
      return query;
    };

    for (const user of [
      {
        role: 'hospitalAdmin',
        hospitalId: '507f1f77bcf86cd799439011',
      },
      {
        role: 'staff',
        hospitalId: '507f1f77bcf86cd799439012',
      },
      {
        role: 'doctor',
        doctorId: '507f1f77bcf86cd799439013',
      },
    ]) {
      const res = createMockRes();
      let capturedError;
      await getStaffQueue({ user, query: {} }, res, (error) => {
        capturedError = error;
      });
      assert.equal(capturedError, undefined);
      assert.equal(res.statusCode, 200);
    }

    assert.deepEqual(filters, [
      { hospitalId: '507f1f77bcf86cd799439011' },
      { hospitalId: '507f1f77bcf86cd799439012' },
      { doctorId: '507f1f77bcf86cd799439013' },
    ]);
  } finally {
    Appointment.find = originalFind;
  }
});

test('authorized doctors can update status and status history atomically', async () => {
  const originals = {
    findById: Appointment.findById,
    findOneAndUpdate: Appointment.findOneAndUpdate,
  };
  const appointmentId = '507f1f77bcf86cd799439021';
  const doctorId = '507f1f77bcf86cd799439022';
  const doctorUserId = '507f1f77bcf86cd799439023';
  let updateFilter;
  let updateData;

  try {
    Appointment.findById = async () => ({
      _id: appointmentId,
      doctorId,
      hospitalId: '507f1f77bcf86cd799439024',
      status: 'Confirmed',
      date: '2000-01-01',
      time: '12:00',
      timezone: 'UTC',
    });
    Appointment.findOneAndUpdate = (filter, update) => {
      updateFilter = filter;
      updateData = update;
      const query = {
        populate() {
          return query;
        },
        then(resolve) {
          resolve({
            _id: appointmentId,
            doctorId,
            status: 'No Show',
            statusHistory: [{ status: 'No Show', changedBy: doctorUserId }],
          });
        },
      };
      return query;
    };

    const res = createMockRes();
    let capturedError;
    await updateAppointmentStatus(
      {
        params: { id: appointmentId },
        body: { status: 'No Show' },
        user: { _id: doctorUserId, role: 'doctor', doctorId },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(capturedError, undefined);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(updateFilter, { _id: appointmentId, status: 'Confirmed' });
    assert.equal(updateData.$set.status, 'No Show');
    assert.equal(updateData.$push.statusHistory.status, 'No Show');
    assert.equal(updateData.$push.statusHistory.changedBy, doctorUserId);
  } finally {
    Appointment.findById = originals.findById;
    Appointment.findOneAndUpdate = originals.findOneAndUpdate;
  }
});

test('hospital staff cannot update an appointment from another hospital', async () => {
  const originals = {
    findById: Appointment.findById,
    findOneAndUpdate: Appointment.findOneAndUpdate,
  };
  let updateCalled = false;

  try {
    Appointment.findById = async () => ({
      doctorId: '507f1f77bcf86cd799439022',
      hospitalId: '507f1f77bcf86cd799439024',
      status: 'Booked',
    });
    Appointment.findOneAndUpdate = async () => {
      updateCalled = true;
    };

    const res = createMockRes();
    let capturedError;
    await updateAppointmentStatus(
      {
        params: { id: '507f1f77bcf86cd799439021' },
        body: { status: 'Confirmed' },
        user: {
          _id: '507f1f77bcf86cd799439023',
          role: 'hospitalAdmin',
          hospitalId: '507f1f77bcf86cd799439025',
        },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(res.statusCode, 403);
    assert.match(capturedError.message, /not authorized/i);
    assert.equal(updateCalled, false);
  } finally {
    Appointment.findById = originals.findById;
    Appointment.findOneAndUpdate = originals.findOneAndUpdate;
  }
});

test('hospital administrators can update appointments at their own hospital', async () => {
  const originals = {
    findById: Appointment.findById,
    findOneAndUpdate: Appointment.findOneAndUpdate,
  };
  const appointmentId = '507f1f77bcf86cd799439021';
  const hospitalId = '507f1f77bcf86cd799439024';
  let updated = false;

  try {
    Appointment.findById = async () => ({
      doctorId: '507f1f77bcf86cd799439022',
      hospitalId,
      status: 'Booked',
    });
    Appointment.findOneAndUpdate = () => {
      updated = true;
      const query = {
        populate() {
          return query;
        },
        then(resolve) {
          resolve({ _id: appointmentId, status: 'Confirmed' });
        },
      };
      return query;
    };

    const res = createMockRes();
    let capturedError;
    await updateAppointmentStatus(
      {
        params: { id: appointmentId },
        body: { status: 'Confirmed' },
        user: {
          _id: '507f1f77bcf86cd799439023',
          role: 'hospitalAdmin',
          hospitalId,
        },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(capturedError, undefined);
    assert.equal(res.statusCode, 200);
    assert.equal(updated, true);
  } finally {
    Appointment.findById = originals.findById;
    Appointment.findOneAndUpdate = originals.findOneAndUpdate;
  }
});

test('patient cancellation is blocked within 24 hours of the hospital-local start', async () => {
  const originals = {
    findById: Appointment.findById,
    findOneAndUpdate: Appointment.findOneAndUpdate,
  };
  const start = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const appointment = {
    patientId: '507f1f77bcf86cd799439015',
    status: 'Booked',
    timezone: 'UTC',
    date: start.toISOString().slice(0, 10),
    time: `${String(start.getUTCHours()).padStart(2, '0')}:${String(
      start.getUTCMinutes()
    ).padStart(2, '0')}`,
  };
  let updateCalled = false;

  try {
    Appointment.findById = async () => appointment;
    Appointment.findOneAndUpdate = async () => {
      updateCalled = true;
    };

    const res = createMockRes();
    let capturedError;
    await cancelAppointment(
      {
        params: { id: '507f1f77bcf86cd799439026' },
        user: { _id: appointment.patientId, role: 'patient' },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(res.statusCode, 400);
    assert.match(capturedError.message, /24 hours/i);
    assert.equal(updateCalled, false);
  } finally {
    Appointment.findById = originals.findById;
    Appointment.findOneAndUpdate = originals.findOneAndUpdate;
  }
});

test('permitted cancellation preserves the appointment and records a status event', async () => {
  const originals = {
    findById: Appointment.findById,
    findOneAndUpdate: Appointment.findOneAndUpdate,
  };
  const patientId = '507f1f77bcf86cd799439015';
  const appointmentId = '507f1f77bcf86cd799439026';
  let updateFilter;
  let updateData;

  try {
    Appointment.findById = async () => ({
      patientId,
      status: 'Booked',
      timezone: 'UTC',
      date: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10),
      time: '12:00',
    });
    Appointment.findOneAndUpdate = (filter, update) => {
      updateFilter = filter;
      updateData = update;
      const query = {
        populate() {
          return query;
        },
        then(resolve) {
          resolve({ _id: appointmentId, status: 'Cancelled' });
        },
      };
      return query;
    };

    const res = createMockRes();
    let capturedError;
    await cancelAppointment(
      {
        params: { id: appointmentId },
        user: { _id: patientId, role: 'patient' },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(capturedError, undefined);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(updateFilter, { _id: appointmentId, status: 'Booked' });
    assert.equal(updateData.$set.status, 'Cancelled');
    assert.equal(updateData.$push.statusHistory.status, 'Cancelled');
    assert.equal(updateData.$push.statusHistory.changedBy, patientId);
  } finally {
    Appointment.findById = originals.findById;
    Appointment.findOneAndUpdate = originals.findOneAndUpdate;
  }
});

test('hospital administrators cannot manage schedules at another hospital', async () => {
  const res = createMockRes();
  let capturedError;

  await authorizeDoctorScheduleAccess(
    {
      params: {
        hospitalId: '507f1f77bcf86cd799439011',
        doctorId: '507f1f77bcf86cd799439012',
      },
      user: {
        role: 'hospitalAdmin',
        hospitalId: '507f1f77bcf86cd799439013',
      },
    },
    res,
    (error) => {
      capturedError = error;
    }
  );

  assert.equal(res.statusCode, 403);
  assert.match(capturedError.message, /not authorized/i);
});
