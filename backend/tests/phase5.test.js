import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import test from 'node:test';
import {
  addPatientNote,
  getNotesByAppointment,
  getNotesByPatient,
} from '../src/controllers/patientNoteController.js';
import {
  loginUser,
  logoutUser,
  registerUser,
} from '../src/controllers/authController.js';
import {
  approveHospital,
  getPublicHospitals,
  registerHospital,
  rejectHospital,
} from '../src/controllers/hospitalController.js';
import {
  addHospitalDoctor,
  getDoctors,
  updateHospitalDoctor,
  updateHospitalDoctorStatus,
} from '../src/controllers/doctorController.js';
import Hospital from '../src/models/Hospital.js';
import HospitalDoctor from '../src/models/HospitalDoctor.js';
import Doctor from '../src/models/Doctor.js';
import User from '../src/models/User.js';
import {
  authorizeHospitalAccess,
  authorizeRoles,
  protect,
  requireApprovedHospital,
} from '../src/middleware/authMiddleware.js';

function createMockRes() {
  const res = {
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
  return res;
}

test('protect rejects requests without Bearer token with 401', async () => {
  const req = { headers: {} };
  const res = createMockRes();
  let capturedError = null;

  await protect(req, res, (err) => {
    capturedError = err;
  });

  assert.equal(res.statusCode, 401);
  assert.match(capturedError.message, /Missing authentication token/i);
});

test('protect rejects a token revoked by logout', async () => {
  const originalFindById = User.findById;
  const originalJwtSecret = process.env.JWT_SECRET;
  const userId = '507f1f77bcf86cd799439099';

  try {
    process.env.JWT_SECRET = 'test-secret';
    User.findById = () => ({
      select: async () => ({
        _id: userId,
        isActive: true,
        tokenVersion: 1,
      }),
    });
    const token = jwt.sign(
      { id: userId, tokenVersion: 0 },
      process.env.JWT_SECRET
    );
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = createMockRes();
    let capturedError = null;

    await protect(req, res, (error) => {
      capturedError = error;
    });

    assert.equal(res.statusCode, 401);
    assert.match(capturedError.message, /session has been revoked/i);
  } finally {
    User.findById = originalFindById;
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }
  }
});

test('logout increments the authenticated user token version', async () => {
  const originalUpdateOne = User.updateOne;
  let update;
  User.updateOne = async (...args) => {
    update = args;
    return { matchedCount: 1 };
  };

  try {
    const res = createMockRes();
    let capturedError = null;
    await logoutUser(
      { user: { _id: '507f1f77bcf86cd799439099' } },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(capturedError, null);
    assert.deepEqual(update, [
      { _id: '507f1f77bcf86cd799439099' },
      { $inc: { tokenVersion: 1 } },
    ]);
    assert.equal(res.body.success, true);
  } finally {
    User.updateOne = originalUpdateOne;
  }
});

test('authorizeRoles rejects patient access to staff-only endpoints with 403', () => {
  const middleware = authorizeRoles('staff', 'doctor');
  const req = { user: { role: 'patient' } };
  const res = createMockRes();
  let capturedError = null;

  middleware(req, res, (err) => {
    capturedError = err;
  });

  assert.equal(res.statusCode, 403);
  assert.match(capturedError.message, /Forbidden/i);
});

test('registerUser prevents self-assignment of staff roles', async () => {
  const req = {
    body: {
      name: 'Test Staff',
      email: 'staff@example.test',
      password: 'valid-password',
      role: 'staff',
    },
  };
  const res = createMockRes();
  let capturedError = null;

  await registerUser(req, res, (error) => {
    capturedError = error;
  });

  assert.equal(res.statusCode, 403);
  assert.match(capturedError.message, /Only patient accounts can be self-registered/i);
});

test('existing patient accounts can still log in', async () => {
  const originalFindOne = User.findOne;
  const originalJwtSecret = process.env.JWT_SECRET;
  const user = {
    _id: '507f1f77bcf86cd799439099',
    name: 'Existing Patient',
    email: 'patient@example.test',
    phone: '1234567890',
    role: 'patient',
    isActive: true,
    matchPassword: async () => true,
  };

  try {
    process.env.JWT_SECRET = 'test-secret';
    User.findOne = () => ({
      select: async () => user,
    });

    const res = createMockRes();
    let capturedError = null;
    await loginUser(
      { body: { email: 'PATIENT@example.test', password: 'valid-password' } },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(capturedError, null);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.user.role, 'patient');
    assert.ok(res.body.token);
  } finally {
    User.findOne = originalFindOne;
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }
  }
});

for (const role of ['platformAdmin', 'hospitalAdmin']) {
  test(`registerUser prevents self-assignment of ${role}`, async () => {
    const req = {
      body: {
        name: 'Test User',
        email: 'user@example.test',
        password: 'valid-password',
        role,
      },
    };
    const res = createMockRes();
    let capturedError = null;

    await registerUser(req, res, (error) => {
      capturedError = error;
    });

    assert.equal(res.statusCode, 403);
    assert.match(capturedError.message, /Only patient accounts can be self-registered/i);
  });
}

test('Hospital model defaults new registrations to pending and inactive', () => {
  const hospital = new Hospital({
    name: 'Example Hospital',
    address: '1 Main Street',
    city: 'Pune',
    state: 'Maharashtra',
    contactPhone: '1234567890',
    contactEmail: 'contact@example.test',
    registrationNumber: 'REG-1',
    registrationType: 'State Health Authority',
  });

  assert.equal(hospital.approvalStatus, 'pending');
  assert.equal(hospital.isActive, false);
  assert.equal(Hospital.schema.options.timestamps, true);
  assert.ok(User.schema.path('role').enumValues.includes('platformAdmin'));
  assert.ok(User.schema.path('role').enumValues.includes('hospitalAdmin'));
});

test('registerHospital creates a pending hospital and its associated hospital admin', async () => {
  const originalExists = User.exists;
  const originalUserCreate = User.create;
  const originalHospitalCreate = Hospital.create;
  let createdUser;

  try {
    User.exists = async () => null;
    Hospital.create = async (data) => ({ ...data, _id: 'hospital-1' });
    User.create = async (data) => {
      createdUser = data;
      return data;
    };

    const req = {
      body: {
        name: 'Example Hospital',
        address: '1 Main Street',
        city: 'Pune',
        state: 'Maharashtra',
        contactPhone: '1234567890',
        contactEmail: 'contact@example.test',
        registrationNumber: 'REG-1',
        registrationType: 'State Health Authority',
        adminName: 'Hospital Admin',
        adminEmail: 'admin@example.test',
        adminPassword: 'valid-password',
      },
    };
    const res = createMockRes();
    let capturedError = null;

    await registerHospital(req, res, (error) => {
      capturedError = error;
    });

    assert.equal(capturedError, null);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.hospital.approvalStatus, 'pending');
    assert.equal(res.body.hospital.isActive, false);
    assert.equal(createdUser.role, 'hospitalAdmin');
    assert.equal(createdUser.hospitalId, 'hospital-1');
  } finally {
    User.exists = originalExists;
    User.create = originalUserCreate;
    Hospital.create = originalHospitalCreate;
  }
});

test('public hospital listing filters out unapproved and inactive hospitals', async () => {
  const originalFind = Hospital.find;
  let query;

  try {
    Hospital.find = (filter) => {
      query = filter;
      return {
        select() {
          return this;
        },
        sort() {
          return Promise.resolve([]);
        },
      };
    };

    const res = createMockRes();
    let capturedError = null;
    await getPublicHospitals({}, res, (error) => {
      capturedError = error;
    });

    assert.equal(capturedError, null);
    assert.deepEqual(query, { approvalStatus: 'approved', isActive: true });
    assert.deepEqual(res.body.hospitals, []);
  } finally {
    Hospital.find = originalFind;
  }
});

test('platform administrators can approve or reject only pending hospital registrations', async () => {
  const originalFindOneAndUpdate = Hospital.findOneAndUpdate;
  const updates = [];

  try {
    Hospital.findOneAndUpdate = async (filter, update) => {
      updates.push({ filter, update });
      return { _id: filter._id, ...update.$set };
    };

    const approveRes = createMockRes();
    const rejectRes = createMockRes();
    let capturedError = null;
    await approveHospital(
      {
        params: { id: '507f1f77bcf86cd799439011' },
        user: { _id: '507f1f77bcf86cd799439099' },
      },
      approveRes,
      (error) => {
        capturedError = error;
      }
    );
    await rejectHospital(
      {
        params: { id: '507f1f77bcf86cd799439012' },
        body: { reason: 'Incomplete documents' },
        user: { _id: '507f1f77bcf86cd799439099' },
      },
      rejectRes,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(capturedError, null);
    assert.equal(updates[0].filter.approvalStatus, 'pending');
    assert.equal(updates[0].update.$set.approvalStatus, 'approved');
    assert.equal(updates[0].update.$set.isActive, true);
    assert.equal(updates[1].filter.approvalStatus, 'pending');
    assert.equal(updates[1].update.$set.approvalStatus, 'rejected');
    assert.equal(updates[1].update.$set.isActive, false);
    assert.equal(updates[1].update.$set.rejectionReason, 'Incomplete documents');
  } finally {
    Hospital.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test('hospital administrators cannot access another hospital route', () => {
  const middleware = authorizeHospitalAccess;
  const req = {
    params: { hospitalId: '507f1f77bcf86cd799439011' },
    user: { role: 'hospitalAdmin', hospitalId: '507f1f77bcf86cd799439012' },
  };
  const res = createMockRes();
  let capturedError = null;

  middleware(req, res, (error) => {
    capturedError = error;
  });

  assert.equal(res.statusCode, 403);
  assert.match(capturedError.message, /not authorized to access this hospital/i);
});

test('hospital administrators can access their own hospital route', () => {
  const req = {
    params: { hospitalId: '507f1f77bcf86cd799439011' },
    user: { role: 'hospitalAdmin', hospitalId: '507f1f77bcf86cd799439011' },
  };
  const res = createMockRes();
  let nextCalled = false;

  authorizeHospitalAccess(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, 200);
});

test('HospitalDoctor persists hospital-specific fee and status with a unique relationship', () => {
  assert.equal(HospitalDoctor.schema.options.timestamps, true);
  assert.equal(HospitalDoctor.schema.options.collection, 'hospitaldoctors');
  assert.equal(HospitalDoctor.schema.path('status').defaultValue, 'active');
  assert.ok(
    HospitalDoctor.schema.indexes().some(([fields, options]) =>
      fields.hospitalId === 1 && fields.doctorId === 1 && options.unique
    )
  );
});

test('one doctor can be associated with multiple hospitals without creating duplicate doctor profiles', async () => {
  const originals = {
    doctorFindOne: Doctor.findOne,
    doctorCreate: Doctor.create,
    associationFindOne: HospitalDoctor.findOne,
    associationCreate: HospitalDoctor.create,
  };
  const sharedDoctor = {
    _id: '507f1f77bcf86cd799439020',
    identityKey: 'license:medical board:reg-123',
    isActive: true,
    toObject() {
      return {
        _id: this._id,
        name: 'Dr Shared',
        specialization: 'Cardiology',
        qualification: 'MD',
        experience: 10,
        contactEmail: 'shared@example.test',
        isActive: true,
      };
    },
  };
  const createdAssociations = [];

  try {
    Doctor.findOne = () => ({ select: async () => sharedDoctor });
    Doctor.create = async () => {
      throw new Error('An existing doctor should not be duplicated.');
    };
    HospitalDoctor.findOne = async () => null;
    HospitalDoctor.create = async (data) => {
      createdAssociations.push(data);
      return {
        ...data,
        _id: '507f1f77bcf86cd799439030',
        doctorId: sharedDoctor,
        profileOverrides: { toObject: () => ({}) },
        populate: async function populate() {
          return this;
        },
      };
    };

    for (const [hospitalId, consultationFee] of [
      ['507f1f77bcf86cd799439011', 900],
      ['507f1f77bcf86cd799439012', 1100],
    ]) {
      const res = createMockRes();
      let capturedError = null;
      await addHospitalDoctor(
        {
          params: { hospitalId },
          hospital: { name: `Hospital ${hospitalId.slice(-1)}`, city: 'Pune' },
          body: {
            name: 'Dr Shared',
            specialization: 'Cardiology',
            qualification: 'MD',
            experience: 10,
            contactEmail: 'shared@example.test',
            professionalRegistrationNumber: 'REG-123',
            registrationAuthority: 'Medical Board',
            consultationFee,
          },
        },
        res,
        (error) => {
          capturedError = error;
        }
      );
      assert.equal(capturedError, null);
      assert.equal(res.statusCode, 201);
    }

    assert.equal(createdAssociations.length, 2);
    assert.equal(createdAssociations[0].doctorId, sharedDoctor._id);
    assert.equal(createdAssociations[1].doctorId, sharedDoctor._id);
    assert.notEqual(createdAssociations[0].hospitalId, createdAssociations[1].hospitalId);
    assert.deepEqual(
      createdAssociations.map((association) => association.consultationFee),
      [900, 1100]
    );
    assert.ok(createdAssociations.every((association) => association.status === 'active'));
  } finally {
    Doctor.findOne = originals.doctorFindOne;
    Doctor.create = originals.doctorCreate;
    HospitalDoctor.findOne = originals.associationFindOne;
    HospitalDoctor.create = originals.associationCreate;
  }
});

test('different hospitals can add distinct doctor profiles', async () => {
  const originals = {
    doctorFindOne: Doctor.findOne,
    doctorCreate: Doctor.create,
    associationFindOne: HospitalDoctor.findOne,
    associationCreate: HospitalDoctor.create,
  };
  const doctorProfiles = [];
  const associations = [];

  try {
    Doctor.findOne = () => ({ select: async () => null });
    Doctor.create = async (data) => {
      const doctor = {
        ...data,
        _id: `507f1f77bcf86cd79943904${doctorProfiles.length}`,
        isActive: true,
        toObject() {
          return { ...this };
        },
      };
      doctorProfiles.push(doctor);
      return doctor;
    };
    HospitalDoctor.findOne = async () => null;
    HospitalDoctor.create = async (data) => {
      associations.push(data);
      return {
        ...data,
        _id: `507f1f77bcf86cd79943905${associations.length}`,
        doctorId: doctorProfiles[doctorProfiles.length - 1],
        profileOverrides: { toObject: () => ({}) },
        populate: async function populate() {
          return this;
        },
      };
    };

    for (const [hospitalId, email, name] of [
      ['507f1f77bcf86cd799439011', 'doctor.a@example.test', 'Dr A'],
      ['507f1f77bcf86cd799439012', 'doctor.b@example.test', 'Dr B'],
    ]) {
      const res = createMockRes();
      await addHospitalDoctor(
        {
          params: { hospitalId },
          hospital: { name: `Hospital ${hospitalId.slice(-1)}`, city: 'Pune' },
          body: {
            name,
            specialization: 'Cardiology',
            qualification: 'MD',
            experience: 8,
            contactEmail: email,
            consultationFee: 700,
          },
        },
        res,
        (error) => {
          throw error;
        }
      );
      assert.equal(res.statusCode, 201);
    }

    assert.equal(doctorProfiles.length, 2);
    assert.notEqual(doctorProfiles[0]._id, doctorProfiles[1]._id);
    assert.notEqual(associations[0].doctorId, associations[1].doctorId);
  } finally {
    Doctor.findOne = originals.doctorFindOne;
    Doctor.create = originals.doctorCreate;
    HospitalDoctor.findOne = originals.associationFindOne;
    HospitalDoctor.create = originals.associationCreate;
  }
});

test('hospital association updates are scoped to that hospital and cannot edit another hospital association', async () => {
  const originalFindOne = HospitalDoctor.findOne;
  let query;
  try {
    HospitalDoctor.findOne = (filter) => {
      query = filter;
      return {
        populate: async () => null,
      };
    };

    const res = createMockRes();
    let capturedError = null;
    await updateHospitalDoctor(
      {
        params: {
          hospitalId: '507f1f77bcf86cd799439011',
          associationId: '507f1f77bcf86cd799439022',
        },
        body: { consultationFee: 500 },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(res.statusCode, 404);
    assert.match(capturedError.message, /not found for this hospital/i);
    assert.equal(query.hospitalId, '507f1f77bcf86cd799439011');
    assert.equal(query._id, '507f1f77bcf86cd799439022');
  } finally {
    HospitalDoctor.findOne = originalFindOne;
  }
});

test('doctor profile edits and consultation fees are stored on the hospital association', async () => {
  const originalFindOne = HospitalDoctor.findOne;
  const originalDoctor = {
    _id: '507f1f77bcf86cd799439020',
    name: 'Dr Original',
    toObject() {
      return { _id: this._id, name: this.name };
    },
  };
  const overrides = {};
  const association = {
    _id: '507f1f77bcf86cd799439022',
    hospitalId: '507f1f77bcf86cd799439011',
    doctorId: originalDoctor,
    consultationFee: 500,
    status: 'active',
    profileOverrides: { toObject: () => ({ ...overrides }) },
    set(path, value) {
      overrides[path.replace('profileOverrides.', '')] = value;
    },
    save: async () => {},
  };

  try {
    HospitalDoctor.findOne = () => ({
      populate: async () => association,
    });
    const res = createMockRes();
    let capturedError = null;
    await updateHospitalDoctor(
      {
        params: {
          hospitalId: '507f1f77bcf86cd799439011',
          associationId: '507f1f77bcf86cd799439022',
        },
        body: { name: 'Dr Local', consultationFee: 800 },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(capturedError, null);
    assert.equal(association.consultationFee, 800);
    assert.equal(overrides.name, 'Dr Local');
    assert.equal(originalDoctor.name, 'Dr Original');
    assert.equal(res.body.association.doctor.name, 'Dr Local');
  } finally {
    HospitalDoctor.findOne = originalFindOne;
  }
});

test('hospital administrators can deactivate their own doctor association', async () => {
  const originalFindOne = HospitalDoctor.findOne;
  const association = {
    _id: '507f1f77bcf86cd799439022',
    hospitalId: '507f1f77bcf86cd799439011',
    doctorId: {
      _id: '507f1f77bcf86cd799439020',
      toObject: () => ({ _id: '507f1f77bcf86cd799439020', name: 'Dr A' }),
    },
    consultationFee: 500,
    status: 'active',
    profileOverrides: { toObject: () => ({}) },
    save: async () => {},
  };

  try {
    HospitalDoctor.findOne = () => ({
      populate: async () => association,
    });
    const res = createMockRes();
    let capturedError = null;
    await updateHospitalDoctorStatus(
      {
        params: {
          hospitalId: '507f1f77bcf86cd799439011',
          associationId: '507f1f77bcf86cd799439022',
        },
        body: { status: 'inactive' },
      },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(capturedError, null);
    assert.equal(association.status, 'inactive');
    assert.equal(res.body.association.status, 'inactive');
  } finally {
    HospitalDoctor.findOne = originalFindOne;
  }
});

test('only active doctor associations in approved hospitals are returned publicly', async () => {
  const originalHospitalFind = Hospital.find;
  const originalAssociationFind = HospitalDoctor.find;
  const hospitalId = '507f1f77bcf86cd799439011';
  let hospitalFilter;
  let associationFilter;

  try {
    Hospital.find = (filter) => {
      hospitalFilter = filter;
      return {
        select: async () => [{ _id: hospitalId, name: 'Approved Hospital', city: 'Pune' }],
      };
    };
    HospitalDoctor.find = (filter) => {
      associationFilter = filter;
      return {
        populate: async () => [],
      };
    };

    const res = createMockRes();
    let capturedError = null;
    await getDoctors({ query: {} }, res, (error) => {
      capturedError = error;
    });

    assert.equal(capturedError, null);
    assert.deepEqual(hospitalFilter, { approvalStatus: 'approved', isActive: true });
    assert.equal(associationFilter.status, 'active');
    assert.deepEqual(associationFilter.hospitalId.$in, [hospitalId]);
    assert.deepEqual(res.body.doctors, []);
  } finally {
    Hospital.find = originalHospitalFind;
    HospitalDoctor.find = originalAssociationFind;
  }
});

test('only approved active hospitals pass the doctor management gate', async () => {
  const originalFindOne = Hospital.findOne;
  let query;
  try {
    Hospital.findOne = async (filter) => {
      query = filter;
      return null;
    };

    const res = createMockRes();
    let capturedError = null;
    await requireApprovedHospital(
      { params: { hospitalId: '507f1f77bcf86cd799439011' } },
      res,
      (error) => {
        capturedError = error;
      }
    );

    assert.equal(res.statusCode, 403);
    assert.match(capturedError.message, /approved and active/i);
    assert.deepEqual(query, {
      _id: '507f1f77bcf86cd799439011',
      approvalStatus: 'approved',
      isActive: true,
    });
  } finally {
    Hospital.findOne = originalFindOne;
  }
});

test('addPatientNote rejects invalid appointmentId format with 400', async () => {
  const req = {
    body: { appointmentId: 'not-a-valid-id', clinicalNotes: 'Follow up in 1 week.' },
  };
  const res = createMockRes();
  let capturedError = null;

  await addPatientNote(req, res, (err) => {
    capturedError = err;
  });

  assert.equal(res.statusCode, 400);
  assert.match(capturedError.message, /Invalid appointmentId format/i);
});

test('getNotesByAppointment rejects invalid appointmentId format with 400', async () => {
  const req = { params: { appointmentId: '12345' }, user: { _id: 'u1', role: 'staff' } };
  const res = createMockRes();
  let capturedError = null;

  await getNotesByAppointment(req, res, (err) => {
    capturedError = err;
  });

  assert.equal(res.statusCode, 400);
  assert.match(capturedError.message, /Invalid appointmentId format/i);
});

test('getNotesByPatient prevents a patient from viewing another patient notes (403)', async () => {
  const req = {
    params: { patientId: '507f1f77bcf86cd799439011' },
    user: { _id: '507f1f77bcf86cd799439099', role: 'patient' },
  };
  const res = createMockRes();
  let capturedError = null;

  await getNotesByPatient(req, res, (err) => {
    capturedError = err;
  });

  assert.equal(res.statusCode, 403);
  assert.match(capturedError.message, /Forbidden/i);
});
