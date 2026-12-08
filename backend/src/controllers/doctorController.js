import mongoose from 'mongoose';
import Doctor from '../models/Doctor.js';
import Hospital from '../models/Hospital.js';
import HospitalDoctor from '../models/HospitalDoctor.js';
import { getDoctorAvailability } from '../services/availabilityService.js';
import {
  formatPagination,
  parsePagination,
} from '../utils/queryPagination.js';

const PROFILE_FIELDS = [
  'name',
  'specialization',
  'qualification',
  'experience',
  'contactPhone',
  'contactEmail',
  'profileImage',
  'professionalRegistrationNumber',
  'registrationAuthority',
  'bio',
];

function invalidDoctorInput(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function getAssociationProfile(association) {
  const doctor = association.doctorId.toObject();
  const overrides = association.profileOverrides
    ? association.profileOverrides.toObject()
    : {};

  delete doctor.identityKey;
  delete doctor.consultationFee;
  delete doctor.hospitalName;
  delete doctor.city;

  return { ...doctor, ...overrides };
}

function formatHospitalAssociation(association, includeHospital = false) {
  const doctorId = association.doctorId._id;
  const hospitalId = association.hospitalId._id || association.hospitalId;
  return {
    _id: association._id,
    hospitalId,
    doctorId,
    consultationFee: association.consultationFee,
    status: association.status,
    doctor: getAssociationProfile(association),
    ...(includeHospital && association.hospitalId.name
      ? {
          hospital: {
            _id: hospitalId,
            name: association.hospitalId.name,
            city: association.hospitalId.city,
            approvalStatus: association.hospitalId.approvalStatus,
            isActive: association.hospitalId.isActive,
          },
        }
      : {}),
  };
}

async function getPublicDoctorAssociations({ doctorId, hospitalId } = {}) {
  const hospitalFilter = { approvalStatus: 'approved', isActive: true };
  if (hospitalId) hospitalFilter._id = hospitalId;
  const hospitals = await Hospital.find(hospitalFilter).select('_id name city');
  if (hospitals.length === 0) return [];

  const hospitalById = new Map(
    hospitals.map((hospital) => [hospital._id.toString(), hospital])
  );
  const associationFilter = {
    hospitalId: { $in: hospitals.map((hospital) => hospital._id) },
    status: 'active',
  };
  if (doctorId) associationFilter.doctorId = doctorId;

  const associations = await HospitalDoctor.find(associationFilter).populate('doctorId');
  return associations
    .filter((association) => association.doctorId && association.doctorId.isActive)
    .map((association) => {
      const hospital = hospitalById.get(association.hospitalId.toString());
      const doctor = getAssociationProfile(association);
      return {
        ...doctor,
        _id: association.doctorId._id,
        hospitalId: hospital._id,
        hospitalDoctorId: association._id,
        hospitalName: hospital.name,
        city: hospital.city,
        consultationFee: association.consultationFee,
        associationStatus: association.status,
      };
    });
}

export async function getDoctors(req, res, next) {
  try {
    const {
      search,
      specialization,
      city,
      minFee,
      maxFee,
      featured,
      hospitalId: requestedHospitalId,
    } = req.query;
    const hospitalId = requestedHospitalId
      ? String(requestedHospitalId).trim()
      : undefined;
    if (hospitalId && !mongoose.Types.ObjectId.isValid(hospitalId)) {
      res.status(400);
      throw new Error('Invalid hospital ID format.');
    }

    const minFeeValue = minFee === undefined || minFee === '' ? null : Number(minFee);
    const maxFeeValue = maxFee === undefined || maxFee === '' ? null : Number(maxFee);
    if (
      (minFeeValue !== null && !Number.isFinite(minFeeValue)) ||
      (maxFeeValue !== null && !Number.isFinite(maxFeeValue))
    ) {
      res.status(400);
      throw new Error('Fee filters must be valid numbers.');
    }

    let doctors = await getPublicDoctorAssociations({ hospitalId });
    if (specialization && specialization !== 'All') {
      const value = String(specialization).trim().toLowerCase();
      doctors = doctors.filter((doctor) => doctor.specialization.toLowerCase() === value);
    }
    if (city && city !== 'All') {
      const value = String(city).trim().toLowerCase();
      doctors = doctors.filter((doctor) => doctor.city.toLowerCase().includes(value));
    }
    if (featured === 'true') {
      doctors = doctors.filter((doctor) => doctor.featured);
    }
    if (minFeeValue !== null) {
      doctors = doctors.filter((doctor) => doctor.consultationFee >= minFeeValue);
    }
    if (maxFeeValue !== null) {
      doctors = doctors.filter((doctor) => doctor.consultationFee <= maxFeeValue);
    }
    if (search && String(search).trim() !== '') {
      const value = String(search).trim().toLowerCase();
      doctors = doctors.filter((doctor) =>
        [doctor.name, doctor.specialization, doctor.hospitalName, doctor.city]
          .filter(Boolean)
          .some((field) => field.toLowerCase().includes(value))
      );
    }
    doctors.sort(
      (left, right) =>
        Number(right.featured) - Number(left.featured) ||
        right.rating - left.rating ||
        left.name.localeCompare(right.name)
    );

    res.status(200).json({
      success: true,
      count: doctors.length,
      doctors,
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    next(error);
  }
}

export async function getDoctorById(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400);
      throw new Error('Invalid doctor ID format.');
    }

    const hospitalId = req.query.hospitalId
      ? String(req.query.hospitalId).trim()
      : undefined;
    if (hospitalId && !mongoose.Types.ObjectId.isValid(hospitalId)) {
      res.status(400);
      throw new Error('Invalid hospital ID format.');
    }
    const doctors = await getPublicDoctorAssociations({ doctorId: id, hospitalId });
    const doctor = doctors[0];

    if (!doctor) {
      res.status(404);
      throw new Error('Doctor not found.');
    }

    res.status(200).json({
      success: true,
      doctor,
    });
  } catch (error) {
    next(error);
  }
}

export async function getDoctorAvailableSlots(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400);
      throw new Error('Invalid doctor ID format.');
    }

    const hospitalId = req.query.hospitalId
      ? String(req.query.hospitalId).trim()
      : '';
    if (!mongoose.Types.ObjectId.isValid(hospitalId)) {
      res.status(400);
      throw new Error('A valid hospitalId is required to view availability.');
    }

    const date = req.query.date ? String(req.query.date).trim() : undefined;
    const availability = await getDoctorAvailability({
      doctorId: id,
      hospitalId,
      date,
    });
    if (!availability) {
      res.status(404);
      throw new Error('Doctor not found.');
    }

    res.status(200).json({
      success: true,
      doctorId: id,
      hospitalId,
      date: availability.date,
      today: availability.today,
      timezone: availability.timezone,
      scheduleExists: Boolean(availability.schedule),
      workingDays: availability.schedule?.workingDays || [],
      isUnavailable: availability.isUnavailable,
      bookedSlots: availability.bookedSlots,
      availableSlots: availability.availableSlots,
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    next(error);
  }
}

function validateDoctorPayload(body, { creating = false } = {}) {
  const payload = body || {};
  const stringFields = [
    'name',
    'specialization',
    'qualification',
    'contactPhone',
    'contactEmail',
    'professionalRegistrationNumber',
    'registrationAuthority',
    'profileImage',
    'bio',
  ];
  const fields = {};
  for (const field of stringFields) {
    if (payload[field] !== undefined) {
      if (typeof payload[field] !== 'string') {
        throw invalidDoctorInput(`${field} must be a string.`);
      }
      fields[field] = payload[field].trim();
      if (field === 'contactEmail') fields[field] = fields[field].toLowerCase();
    }
  }

  for (const field of ['name', 'specialization', 'qualification']) {
    if (creating && !fields[field]) throw invalidDoctorInput(`${field} is required.`);
    if (fields[field] === '') throw invalidDoctorInput(`${field} cannot be empty.`);
  }

  if (payload.experience !== undefined) {
    if (
      !['number', 'string'].includes(typeof payload.experience) ||
      (typeof payload.experience === 'string' && payload.experience.trim() === '')
    ) {
      throw invalidDoctorInput('experience must be a non-negative number.');
    }
    fields.experience = Number(payload.experience);
    if (!Number.isFinite(fields.experience) || fields.experience < 0) {
      throw invalidDoctorInput('experience must be a non-negative number.');
    }
  } else if (creating) {
    throw invalidDoctorInput('experience is required.');
  }

  if (payload.consultationFee !== undefined) {
    if (
      !['number', 'string'].includes(typeof payload.consultationFee) ||
      (typeof payload.consultationFee === 'string' &&
        payload.consultationFee.trim() === '')
    ) {
      throw invalidDoctorInput('consultationFee must be a non-negative number.');
    }
    fields.consultationFee = Number(payload.consultationFee);
    if (!Number.isFinite(fields.consultationFee) || fields.consultationFee < 0) {
      throw invalidDoctorInput('consultationFee must be a non-negative number.');
    }
  } else if (creating) {
    throw invalidDoctorInput('consultationFee is required.');
  }

  if (creating && !fields.contactPhone && !fields.contactEmail) {
    throw invalidDoctorInput('At least one doctor contact detail is required.');
  }
  if (fields.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.contactEmail)) {
    throw invalidDoctorInput('Please provide a valid doctor contact email.');
  }

  const registrationNumber = fields.professionalRegistrationNumber;
  const registrationAuthority = fields.registrationAuthority;
  if (creating && registrationNumber && !registrationAuthority) {
    throw invalidDoctorInput('Registration authority is required with a professional registration number.');
  }
  if (creating && !registrationNumber && !fields.contactEmail) {
    throw invalidDoctorInput('A contact email or professional registration number is required to identify the doctor.');
  }

  return fields;
}

function getDoctorIdentityKey(fields) {
  if (fields.professionalRegistrationNumber) {
    return `license:${fields.registrationAuthority.toLowerCase()}:${fields.professionalRegistrationNumber.toLowerCase()}`;
  }
  return `email:${fields.contactEmail.toLowerCase()}`;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function getHospitalDoctors(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query, 10);
    const filter = { hospitalId: req.params.hospitalId };
    if (req.query.status && req.query.status !== 'All') {
      if (!['active', 'inactive'].includes(req.query.status)) {
        res.status(400);
        throw new Error('Invalid doctor association status filter.');
      }
      filter.status = req.query.status;
    }
    if (req.query.search && String(req.query.search).trim()) {
      const search = new RegExp(escapeRegex(String(req.query.search).trim()), 'i');
      const doctors = await Doctor.find({
        $or: [{ name: search }, { specialization: search }, { qualification: search }],
      }).select('_id');
      filter.doctorId = { $in: doctors.map((doctor) => doctor._id) };
    }

    const [count, associations] = await Promise.all([
      HospitalDoctor.countDocuments(filter),
      HospitalDoctor.find(filter)
        .populate('doctorId')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
    ]);
    const visibleAssociations = associations.filter((association) => association.doctorId);

    res.status(200).json({
      success: true,
      count,
      pagination: formatPagination(count, page, limit),
      associations: visibleAssociations.map((association) =>
        formatHospitalAssociation(association)
      ),
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    next(error);
  }
}

export async function addHospitalDoctor(req, res, next) {
  try {
    const fields = validateDoctorPayload(req.body, { creating: true });
    const identityKey = getDoctorIdentityKey(fields);
    const identityConditions = [{ identityKey }];
    if (fields.contactEmail) {
      identityConditions.push({
        contactEmail: new RegExp(`^${escapeRegex(fields.contactEmail)}$`, 'i'),
      });
    }

    let doctor = await Doctor.findOne({ $or: identityConditions }).select('+identityKey');
    if (
      doctor &&
      fields.professionalRegistrationNumber &&
      doctor.identityKey &&
      doctor.identityKey !== identityKey
    ) {
      res.status(409);
      throw new Error('Doctor contact details conflict with an existing professional registration.');
    }
    if (doctor && !doctor.isActive) {
      res.status(409);
      throw new Error('This doctor profile is inactive and cannot be associated with a hospital.');
    }
    if (doctor && !doctor.identityKey) {
      doctor.identityKey = identityKey;
      await doctor.save();
    }

    if (!doctor) {
      try {
        doctor = await Doctor.create({
          ...fields,
          identityKey,
          hospitalName: req.hospital.name,
          city: req.hospital.city,
          consultationFee: fields.consultationFee,
        });
      } catch (error) {
        if (error.code !== 11000) throw error;
        doctor = await Doctor.findOne({ identityKey }).select('+identityKey');
        if (!doctor) throw error;
      }
    }

    const existingAssociation = await HospitalDoctor.findOne({
      hospitalId: req.params.hospitalId,
      doctorId: doctor._id,
    });
    if (existingAssociation) {
      res.status(409);
      throw new Error('This doctor is already associated with this hospital.');
    }

    const association = await HospitalDoctor.create({
      hospitalId: req.params.hospitalId,
      doctorId: doctor._id,
      consultationFee: fields.consultationFee,
      status: 'active',
    });
    await association.populate('doctorId');

    res.status(201).json({
      success: true,
      message: 'Doctor associated with the hospital.',
      association: formatHospitalAssociation(association),
    });
  } catch (error) {
    if (error.code === 11000) {
      res.status(409);
      return next(new Error('This doctor is already associated with the hospital.'));
    }
    if (error.statusCode) res.status(error.statusCode);
    if (error.name === 'ValidationError') res.status(400);
    next(error);
  }
}

export async function updateHospitalDoctor(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.associationId)) {
      res.status(400);
      throw new Error('Invalid doctor association ID format.');
    }
    const fields = validateDoctorPayload(req.body);
    if (Object.keys(fields).length === 0) {
      res.status(400);
      throw new Error('Provide at least one doctor field or consultation fee to update.');
    }

    const association = await HospitalDoctor.findOne({
      _id: req.params.associationId,
      hospitalId: req.params.hospitalId,
    }).populate('doctorId');
    if (!association || !association.doctorId) {
      res.status(404);
      throw new Error('Doctor association not found for this hospital.');
    }

    if (fields.consultationFee !== undefined) {
      association.consultationFee = fields.consultationFee;
    }
    for (const field of PROFILE_FIELDS) {
      if (fields[field] !== undefined) {
        association.set(`profileOverrides.${field}`, fields[field]);
      }
    }
    await association.save();

    res.status(200).json({
      success: true,
      message: 'Hospital doctor association updated.',
      association: formatHospitalAssociation(association),
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    if (error.name === 'ValidationError') res.status(400);
    next(error);
  }
}

export async function updateHospitalDoctorStatus(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.associationId)) {
      res.status(400);
      throw new Error('Invalid doctor association ID format.');
    }
    const association = await HospitalDoctor.findOne({
      _id: req.params.associationId,
      hospitalId: req.params.hospitalId,
    }).populate('doctorId');
    if (!association || !association.doctorId) {
      res.status(404);
      throw new Error('Doctor association not found for this hospital.');
    }

    const status = req.body && req.body.status ? String(req.body.status) : 'inactive';
    if (!['active', 'inactive'].includes(status)) {
      res.status(400);
      throw new Error('Association status must be active or inactive.');
    }

    association.status = status;
    await association.save();
    res.status(200).json({
      success: true,
      message: `Doctor association ${status === 'active' ? 'activated' : 'deactivated'}.`,
      association: formatHospitalAssociation(association),
    });
  } catch (error) {
    next(error);
  }
}

export async function getPlatformDoctors(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query, 12);
    const filter = {};
    if (req.query.search && String(req.query.search).trim()) {
      const search = new RegExp(escapeRegex(String(req.query.search).trim()), 'i');
      filter.$or = [
        { name: search },
        { specialization: search },
        { qualification: search },
        { contactEmail: search },
      ];
    }
    if (req.query.active && req.query.active !== 'All') {
      if (!['active', 'inactive'].includes(req.query.active)) {
        res.status(400);
        throw new Error('Invalid doctor active status filter.');
      }
      filter.isActive = req.query.active === 'active';
    }

    const [count, doctors] = await Promise.all([
      Doctor.countDocuments(filter),
      Doctor.find(filter).sort({ name: 1 }).skip(skip).limit(limit),
    ]);
    const doctorIds = doctors.map((doctor) => doctor._id);
    const associations = doctorIds.length
      ? await HospitalDoctor.find({ doctorId: { $in: doctorIds } })
      .populate('doctorId')
      .populate('hospitalId', 'name city approvalStatus isActive')
      .sort({ createdAt: -1 })
      : [];
    const associationsByDoctor = new Map();
    for (const association of associations) {
      if (!association.doctorId || !association.hospitalId) continue;
      const key = association.doctorId._id.toString();
      const items = associationsByDoctor.get(key) || [];
      items.push(formatHospitalAssociation(association, true));
      associationsByDoctor.set(key, items);
    }

    res.status(200).json({
      success: true,
      count,
      pagination: formatPagination(count, page, limit),
      doctors: doctors.map((doctor) => {
        const profile = doctor.toObject();
        delete profile.identityKey;
        delete profile.consultationFee;
        delete profile.hospitalName;
        delete profile.city;
        return {
          ...profile,
          associations: associationsByDoctor.get(doctor._id.toString()) || [],
        };
      }),
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    next(error);
  }
}
