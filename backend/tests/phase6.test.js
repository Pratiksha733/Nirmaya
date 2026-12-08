import assert from 'node:assert/strict';
import test from 'node:test';
import Appointment from '../src/models/Appointment.js';
import PatientNote from '../src/models/PatientNote.js';
import {
  addPatientNote,
  generatePatientNoteSummary,
  getNotesByAppointment,
  getNotesByPatient,
} from '../src/controllers/patientNoteController.js';
import { updatePatientProfile } from '../src/controllers/authController.js';

const PATIENT_ID = '507f1f77bcf86cd799439011';
const OTHER_PATIENT_ID = '507f1f77bcf86cd799439012';
const DOCTOR_ID = '507f1f77bcf86cd799439013';
const HOSPITAL_ID = '507f1f77bcf86cd799439014';
const OTHER_HOSPITAL_ID = '507f1f77bcf86cd799439015';
const APPOINTMENT_ID = '507f1f77bcf86cd799439016';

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

function createQuery(result) {
  return {
    populate() {
      return this;
    },
    sort() {
      return Promise.resolve(result);
    },
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    },
  };
}

test('patient profile updates use the authenticated user and whitelist basic fields', async () => {
  const user = {
    _id: PATIENT_ID,
    name: 'Fictional Patient',
    email: 'patient@example.test',
    role: 'patient',
    hospitalId: null,
    age: 30,
    async save() {
      this.saved = true;
    },
  };
  const req = {
    user,
    body: {
      name: 'Updated Fictional Patient',
      phone: '555-0101',
      age: 31,
      city: 'Pune',
    },
  };
  const res = createMockRes();
  let capturedError = null;

  await updatePatientProfile(req, res, (error) => {
    capturedError = error;
  });

  assert.equal(capturedError, null);
  assert.equal(user.saved, true);
  assert.equal(user.name, 'Updated Fictional Patient');
  assert.equal(user.phone, '555-0101');
  assert.equal(user.age, 31);
  assert.equal(user.city, 'Pune');
  assert.equal(user.role, 'patient');
  assert.equal(user.hospitalId, null);
  assert.equal(res.body.user.id, PATIENT_ID);
});

test('patient profile updates reject role and association changes', async () => {
  const res = createMockRes();
  let capturedError = null;
  await updatePatientProfile(
    {
      user: { _id: PATIENT_ID, role: 'patient' },
      body: { role: 'hospitalAdmin', hospitalId: HOSPITAL_ID },
    },
    res,
    (error) => {
      capturedError = error;
    }
  );

  assert.equal(res.statusCode, 400);
  assert.match(capturedError.message, /only change basic patient details/i);
});

test('patient profile updates reject invalid age values', async () => {
  const res = createMockRes();
  let capturedError = null;
  await updatePatientProfile(
    { user: { _id: PATIENT_ID, role: 'patient' }, body: { age: 131 } },
    res,
    (error) => {
      capturedError = error;
    }
  );

  assert.equal(res.statusCode, 400);
  assert.match(capturedError.message, /between 0 and 130/i);
});

test('patient profile updates reject non-numeric age values', async () => {
  const res = createMockRes();
  let capturedError = null;
  await updatePatientProfile(
    { user: { _id: PATIENT_ID, role: 'patient' }, body: { age: true } },
    res,
    (error) => {
      capturedError = error;
    }
  );

  assert.equal(res.statusCode, 400);
  assert.match(capturedError.message, /whole number/i);
});

test('doctor cannot create a record for an appointment assigned to another doctor', async () => {
  const originalFindById = Appointment.findById;
  const originalCreate = PatientNote.create;
  let created = false;
  Appointment.findById = async () => ({
    patientId: PATIENT_ID,
    doctorId: '507f1f77bcf86cd799439099',
    hospitalId: HOSPITAL_ID,
    _id: APPOINTMENT_ID,
  });
  PatientNote.create = async () => {
    created = true;
  };

  try {
    const res = createMockRes();
    let capturedError = null;
    await addPatientNote(
      {
        body: { appointmentId: APPOINTMENT_ID, clinicalNotes: 'Fictional note.' },
        user: { _id: '507f1f77bcf86cd799439088', role: 'doctor', doctorId: DOCTOR_ID },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(res.statusCode, 403);
    assert.equal(created, false);
    assert.match(capturedError.message, /not authorized/i);
  } finally {
    Appointment.findById = originalFindById;
    PatientNote.create = originalCreate;
  }
});

test('authorized hospital staff create a record linked to the appointment patient and hospital', async () => {
  const originalAppointmentFindById = Appointment.findById;
  const originalPatientNoteCreate = PatientNote.create;
  const originalPatientNoteFindById = PatientNote.findById;
  const note = { _id: '507f1f77bcf86cd799439099' };
  let createdData;
  Appointment.findById = async () => ({
    _id: APPOINTMENT_ID,
    patientId: PATIENT_ID,
    doctorId: DOCTOR_ID,
    hospitalId: HOSPITAL_ID,
  });
  PatientNote.create = async (data) => {
    createdData = data;
    return note;
  };
  PatientNote.findById = () => createQuery(note);

  try {
    const res = createMockRes();
    let capturedError = null;
    await addPatientNote(
      {
        body: { appointmentId: APPOINTMENT_ID, clinicalNotes: 'Fictional note.' },
        user: {
          _id: '507f1f77bcf86cd799439077',
          role: 'hospitalAdmin',
          hospitalId: HOSPITAL_ID,
        },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(capturedError, null);
    assert.equal(res.statusCode, 201);
    assert.equal(createdData.patientId, PATIENT_ID);
    assert.equal(createdData.doctorId, DOCTOR_ID);
    assert.equal(createdData.hospitalId, HOSPITAL_ID);
    assert.equal(createdData.createdByUserId, '507f1f77bcf86cd799439077');
    assert.equal(createdData.appointmentId, APPOINTMENT_ID);
  } finally {
    Appointment.findById = originalAppointmentFindById;
    PatientNote.create = originalPatientNoteCreate;
    PatientNote.findById = originalPatientNoteFindById;
  }
});

test('patients can retrieve their own records but not another patient records', async () => {
  const originalPatientNoteFind = PatientNote.find;
  let noteFilter;
  PatientNote.find = (filter) => {
    noteFilter = filter;
    return createQuery([]);
  };

  try {
    const res = createMockRes();
    let capturedError = null;
    await getNotesByPatient(
      {
        params: { patientId: PATIENT_ID },
        user: { _id: PATIENT_ID, role: 'patient' },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );
    assert.equal(capturedError, null);
    assert.deepEqual(noteFilter, { patientId: PATIENT_ID });
    assert.equal(res.statusCode, 200);
  } finally {
    PatientNote.find = originalPatientNoteFind;
  }
});

test('hospital administrator can view records for their own hospital only', async () => {
  const originalAppointmentFindById = Appointment.findById;
  const originalPatientNoteFind = PatientNote.find;
  let noteQuery;
  Appointment.findById = async () => ({
    patientId: PATIENT_ID,
    doctorId: DOCTOR_ID,
    hospitalId: HOSPITAL_ID,
  });
  PatientNote.find = (filter) => {
    noteQuery = filter;
    return createQuery([]);
  };

  try {
    const res = createMockRes();
    let capturedError = null;
    await getNotesByAppointment(
      {
        params: { appointmentId: APPOINTMENT_ID },
        user: {
          _id: '507f1f77bcf86cd799439077',
          role: 'hospitalAdmin',
          hospitalId: HOSPITAL_ID,
        },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );
    assert.equal(capturedError, null);
    assert.deepEqual(noteQuery, { appointmentId: APPOINTMENT_ID });
    assert.equal(res.statusCode, 200);

    let deniedError = null;
    const deniedRes = createMockRes();
    await getNotesByAppointment(
      {
        params: { appointmentId: APPOINTMENT_ID },
        user: {
          _id: '507f1f77bcf86cd799439077',
          role: 'hospitalAdmin',
          hospitalId: OTHER_HOSPITAL_ID,
        },
      },
      deniedRes,
      (error) => {
        deniedError = error;
      }
    );
    assert.equal(deniedRes.statusCode, 403);
    assert.match(deniedError.message, /not authorized/i);
  } finally {
    Appointment.findById = originalAppointmentFindById;
    PatientNote.find = originalPatientNoteFind;
  }
});

test('platform administrators cannot read patient medical records', async () => {
  const originalPatientNoteFind = PatientNote.find;
  PatientNote.find = () => {
    throw new Error('Medical record query should not run.');
  };

  try {
    const res = createMockRes();
    let capturedError = null;
    await getNotesByPatient(
      {
        params: { patientId: PATIENT_ID },
        user: { _id: '507f1f77bcf86cd799439066', role: 'platformAdmin' },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );
    assert.equal(res.statusCode, 403);
    assert.match(capturedError.message, /not authorized/i);
  } finally {
    PatientNote.find = originalPatientNoteFind;
  }
});

test('doctor patient-record queries are limited to appointments assigned to that doctor', async () => {
  const originalAppointmentFind = Appointment.find;
  const originalPatientNoteFind = PatientNote.find;
  let appointmentFilter;
  let noteFilter;
  Appointment.find = (filter) => {
    appointmentFilter = filter;
    return { select: async () => [{ _id: APPOINTMENT_ID }] };
  };
  PatientNote.find = (filter) => {
    noteFilter = filter;
    return createQuery([]);
  };

  try {
    const res = createMockRes();
    let capturedError = null;
    await getNotesByPatient(
      {
        params: { patientId: PATIENT_ID },
        user: { _id: '507f1f77bcf86cd799439088', role: 'doctor', doctorId: DOCTOR_ID },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(capturedError, null);
    assert.deepEqual(appointmentFilter, { patientId: PATIENT_ID, doctorId: DOCTOR_ID });
    assert.deepEqual(noteFilter, {
      patientId: PATIENT_ID,
      appointmentId: { $in: [APPOINTMENT_ID] },
    });
  } finally {
    Appointment.find = originalAppointmentFind;
    PatientNote.find = originalPatientNoteFind;
  }
});

test('hospital staff patient-record queries are limited to their hospital', async () => {
  const originalAppointmentFind = Appointment.find;
  const originalPatientNoteFind = PatientNote.find;
  let appointmentFilter;
  Appointment.find = (filter) => {
    appointmentFilter = filter;
    return { select: async () => [] };
  };
  PatientNote.find = () => {
    throw new Error('No note query should run without scoped appointments.');
  };

  try {
    const res = createMockRes();
    let capturedError = null;
    await getNotesByPatient(
      {
        params: { patientId: PATIENT_ID },
        user: {
          _id: '507f1f77bcf86cd799439077',
          role: 'staff',
          hospitalId: HOSPITAL_ID,
        },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(capturedError, null);
    assert.deepEqual(appointmentFilter, { patientId: PATIENT_ID, hospitalId: HOSPITAL_ID });
    assert.deepEqual(res.body.notes, []);
  } finally {
    Appointment.find = originalAppointmentFind;
    PatientNote.find = originalPatientNoteFind;
  }
});

test('hospital administrator cannot summarize a record from another hospital', async () => {
  const originalNoteFindById = PatientNote.findById;
  const originalAppointmentFindById = Appointment.findById;
  PatientNote.findById = async () => ({
    appointmentId: APPOINTMENT_ID,
    patientId: PATIENT_ID,
    clinicalNotes: 'Fictional clinical note.',
  });
  Appointment.findById = async () => ({
    patientId: PATIENT_ID,
    doctorId: DOCTOR_ID,
    hospitalId: OTHER_HOSPITAL_ID,
  });

  try {
    const res = createMockRes();
    let capturedError = null;
    await generatePatientNoteSummary(
      {
        params: { noteId: '507f1f77bcf86cd799439099' },
        user: {
          _id: '507f1f77bcf86cd799439077',
          role: 'hospitalAdmin',
          hospitalId: HOSPITAL_ID,
        },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );
    assert.equal(res.statusCode, 403);
    assert.match(capturedError.message, /not authorized/i);
  } finally {
    PatientNote.findById = originalNoteFindById;
    Appointment.findById = originalAppointmentFindById;
  }
});
