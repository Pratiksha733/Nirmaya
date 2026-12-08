import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Doctor from '../models/Doctor.js';
import Hospital from '../models/Hospital.js';
import HospitalDoctor from '../models/HospitalDoctor.js';
import User from '../models/User.js';

export async function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401);
      throw new Error('Not authorized. Missing authentication token.');
    }

    const token = authHeader.split(' ')[1];
    const jwtSecret = process.env.JWT_SECRET;

    if (!jwtSecret) {
      res.status(500);
      throw new Error('Server configuration error: JWT_SECRET is not set.');
    }

    const decoded = jwt.verify(token, jwtSecret);
    const user = await User.findById(decoded.id).select('-password');

    if (!user || !user.isActive) {
      res.status(401);
      throw new Error('Not authorized. User account not found or inactive.');
    }
    if ((decoded.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
      res.status(401);
      throw new Error('Not authorized. Session has been revoked.');
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      res.status(401);
      return next(new Error('Not authorized. Invalid or expired token.'));
    }
    next(error);
  }
}

export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      res.status(403);
      return next(
        new Error('Forbidden. You do not have permission to access this resource.')
      );
    }
    next();
  };
}

export async function authorizeHospitalAccess(req, res, next) {
  try {
    const { hospitalId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(hospitalId)) {
      res.status(400);
      throw new Error('Invalid hospital ID format.');
    }

    if (req.user.role === 'platformAdmin') {
      return next();
    }

    if (
      req.user.role !== 'hospitalAdmin' ||
      !req.user.hospitalId ||
      req.user.hospitalId.toString() !== hospitalId
    ) {
      res.status(403);
      throw new Error('Forbidden. You are not authorized to access this hospital.');
    }

    next();
  } catch (error) {
    next(error);
  }
}

export async function requireApprovedHospital(req, res, next) {
  try {
    const hospital = await Hospital.findOne({
      _id: req.params.hospitalId,
      approvalStatus: 'approved',
      isActive: true,
    });

    if (!hospital) {
      res.status(403);
      throw new Error('Hospital must be approved and active to manage doctors.');
    }

    req.hospital = hospital;
    next();
  } catch (error) {
    next(error);
  }
}

export async function authorizeDoctorScheduleAccess(req, res, next) {
  try {
    const { hospitalId, doctorId } = req.params;
    if (
      !mongoose.Types.ObjectId.isValid(hospitalId) ||
      !mongoose.Types.ObjectId.isValid(doctorId)
    ) {
      res.status(400);
      throw new Error('Invalid hospital or doctor ID format.');
    }

    const belongsToHospital =
      req.user.role === 'hospitalAdmin' &&
      req.user.hospitalId &&
      req.user.hospitalId.toString() === hospitalId;
    const isDoctor =
      req.user.role === 'doctor' &&
      req.user.doctorId &&
      req.user.doctorId.toString() === doctorId;
    if (!belongsToHospital && !isDoctor) {
      res.status(403);
      throw new Error('Forbidden. You are not authorized to manage this doctor schedule.');
    }

    const hospital = await Hospital.findOne({
      _id: hospitalId,
      approvalStatus: 'approved',
      isActive: true,
    });
    if (!hospital) {
      res.status(403);
      throw new Error('Hospital must be approved and active to manage schedules.');
    }

    const association = await HospitalDoctor.findOne({
      hospitalId,
      doctorId,
      status: 'active',
    });
    if (!association) {
      res.status(403);
      throw new Error('Doctor must have an active association with this hospital.');
    }

    const doctor = await Doctor.findOne({ _id: doctorId, isActive: true });
    if (!doctor) {
      res.status(404);
      throw new Error('Active doctor not found.');
    }

    req.hospital = hospital;
    req.doctor = doctor;
    next();
  } catch (error) {
    next(error);
  }
}
