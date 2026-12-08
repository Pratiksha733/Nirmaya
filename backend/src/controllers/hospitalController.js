import mongoose from 'mongoose';
import Hospital from '../models/Hospital.js';
import User from '../models/User.js';
import {
  escapeRegex,
  formatPagination,
  parsePagination,
} from '../utils/queryPagination.js';

const PUBLIC_HOSPITAL_FIELDS =
  'name address city state timezone contactPhone contactEmail createdAt updatedAt';

export async function registerHospital(req, res, next) {
  let hospital;
  try {
    const {
      name,
      address,
      city,
      state,
      contactPhone,
      contactEmail,
      timezone,
      registrationNumber,
      registrationType,
      adminName,
      adminEmail,
      adminPassword,
    } = req.body || {};

    const requiredFields = {
      name,
      address,
      city,
      state,
      contactPhone,
      contactEmail,
      registrationNumber,
      registrationType,
      adminName,
      adminEmail,
      adminPassword,
    };

    if (
      Object.values(requiredFields).some(
        (value) => typeof value !== 'string' || !value.trim()
      )
    ) {
      res.status(400);
      throw new Error('All hospital, registration, and administrator fields are required.');
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const normalizedContactEmail = String(contactEmail).trim().toLowerCase();
    const normalizedAdminEmail = String(adminEmail).trim().toLowerCase();
    if (!emailPattern.test(normalizedContactEmail) || !emailPattern.test(normalizedAdminEmail)) {
      res.status(400);
      throw new Error('Please provide valid hospital and administrator email addresses.');
    }

    if (String(adminPassword).length < 6) {
      res.status(400);
      throw new Error('Administrator password must be at least 6 characters long.');
    }

    const hospitalTimezone =
      typeof timezone === 'string' && timezone.trim()
        ? timezone.trim()
        : 'Asia/Kolkata';
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: hospitalTimezone });
    } catch (error) {
      res.status(400);
      throw new Error('Please provide a valid IANA timezone such as Asia/Kolkata.');
    }

    if (await User.exists({ email: normalizedAdminEmail })) {
      res.status(409);
      throw new Error('An account with the administrator email already exists.');
    }

    hospital = await Hospital.create({
      name: String(name).trim(),
      address: String(address).trim(),
      city: String(city).trim(),
      state: String(state).trim(),
      timezone: hospitalTimezone,
      contactPhone: String(contactPhone).trim(),
      contactEmail: normalizedContactEmail,
      registrationNumber: String(registrationNumber).trim(),
      registrationType: String(registrationType).trim(),
      approvalStatus: 'pending',
      isActive: false,
    });

    await User.create({
      name: String(adminName).trim(),
      email: normalizedAdminEmail,
      phone: String(contactPhone).trim(),
      password: adminPassword,
      role: 'hospitalAdmin',
      hospitalId: hospital._id,
    });

    res.status(201).json({
      success: true,
      message: 'Hospital registration submitted and is pending approval.',
      hospital: {
        id: hospital._id,
        name: hospital.name,
        approvalStatus: hospital.approvalStatus,
        isActive: hospital.isActive,
      },
    });
  } catch (error) {
    if (hospital) {
      try {
        await Hospital.deleteOne({ _id: hospital._id });
      } catch (cleanupError) {
        return next(cleanupError);
      }
    }
    if (error.code === 11000) {
      res.status(409);
      return next(new Error('An account with the administrator email already exists.'));
    }
    next(error);
  }
}

export async function getPublicHospitals(req, res, next) {
  try {
    const hospitals = await Hospital.find({
      approvalStatus: 'approved',
      isActive: true,
    })
      .select(PUBLIC_HOSPITAL_FIELDS)
      .sort({ name: 1 });

    res.status(200).json({
      success: true,
      count: hospitals.length,
      hospitals,
    });
  } catch (error) {
    next(error);
  }
}

export async function getPublicHospitalById(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400);
      throw new Error('Invalid hospital ID format.');
    }

    const hospital = await Hospital.findOne({
      _id: id,
      approvalStatus: 'approved',
      isActive: true,
    }).select(PUBLIC_HOSPITAL_FIELDS);

    if (!hospital) {
      res.status(404);
      throw new Error('Hospital not found.');
    }

    res.status(200).json({ success: true, hospital });
  } catch (error) {
    next(error);
  }
}

export async function getPendingHospitals(req, res, next) {
  try {
    const hospitals = await Hospital.find({ approvalStatus: 'pending' }).sort({
      createdAt: 1,
    });

    res.status(200).json({
      success: true,
      count: hospitals.length,
      hospitals,
    });
  } catch (error) {
    next(error);
  }
}

export async function getPlatformHospitals(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query, 8);
    const filter = {};
    if (req.query.status && req.query.status !== 'All') {
      if (!['pending', 'approved', 'rejected'].includes(req.query.status)) {
        res.status(400);
        throw new Error('Invalid hospital approval status filter.');
      }
      filter.approvalStatus = req.query.status;
    }
    if (req.query.active && req.query.active !== 'All') {
      if (!['active', 'inactive'].includes(req.query.active)) {
        res.status(400);
        throw new Error('Invalid hospital active status filter.');
      }
      filter.isActive = req.query.active === 'active';
    }
    if (req.query.search && String(req.query.search).trim()) {
      const search = new RegExp(escapeRegex(String(req.query.search).trim()), 'i');
      filter.$or = [
        { name: search },
        { city: search },
        { state: search },
        { contactEmail: search },
        { registrationNumber: search },
      ];
    }

    const [count, hospitals] = await Promise.all([
      Hospital.countDocuments(filter),
      Hospital.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
    ]);
    res.status(200).json({
      success: true,
      count,
      pagination: formatPagination(count, page, limit),
      hospitals,
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    next(error);
  }
}

export async function approveHospital(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400);
      throw new Error('Invalid hospital ID format.');
    }

    const hospital = await Hospital.findOneAndUpdate(
      { _id: id, approvalStatus: 'pending' },
      {
        $set: {
          approvalStatus: 'approved',
          isActive: true,
          reviewedAt: new Date(),
          reviewedBy: req.user._id,
          rejectionReason: '',
        },
      },
      { new: true, runValidators: true }
    );

    if (!hospital) {
      res.status(409);
      throw new Error('Hospital registration was not found or is no longer pending.');
    }

    res.status(200).json({
      success: true,
      message: 'Hospital registration approved.',
      hospital,
    });
  } catch (error) {
    next(error);
  }
}

export async function rejectHospital(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400);
      throw new Error('Invalid hospital ID format.');
    }

    const reason = req.body && req.body.reason ? String(req.body.reason).trim() : '';
    const hospital = await Hospital.findOneAndUpdate(
      { _id: id, approvalStatus: 'pending' },
      {
        $set: {
          approvalStatus: 'rejected',
          isActive: false,
          reviewedAt: new Date(),
          reviewedBy: req.user._id,
          rejectionReason: reason,
        },
      },
      { new: true, runValidators: true }
    );

    if (!hospital) {
      res.status(409);
      throw new Error('Hospital registration was not found or is no longer pending.');
    }

    res.status(200).json({
      success: true,
      message: 'Hospital registration rejected.',
      hospital,
    });
  } catch (error) {
    next(error);
  }
}

export async function getHospitalAdminView(req, res, next) {
  try {
    const hospital = await Hospital.findById(req.params.hospitalId);
    if (!hospital) {
      res.status(404);
      throw new Error('Hospital not found.');
    }

    res.status(200).json({ success: true, hospital });
  } catch (error) {
    next(error);
  }
}
