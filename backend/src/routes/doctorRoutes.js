import express from 'express';
import {
  addHospitalDoctor,
  getDoctorAvailableSlots,
  getDoctorById,
  getDoctors,
  getHospitalDoctors,
  getPlatformDoctors,
  updateHospitalDoctor,
  updateHospitalDoctorStatus,
} from '../controllers/doctorController.js';
import { getDoctorAvailabilityForDate } from '../controllers/scheduleController.js';
import {
  authorizeHospitalAccess,
  authorizeRoles,
  protect,
  requireApprovedHospital,
} from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/platform', protect, authorizeRoles('platformAdmin'), getPlatformDoctors);
router.get(
  '/hospitals/:hospitalId',
  protect,
  authorizeRoles('hospitalAdmin', 'platformAdmin'),
  authorizeHospitalAccess,
  requireApprovedHospital,
  getHospitalDoctors
);
router.post(
  '/hospitals/:hospitalId',
  protect,
  authorizeRoles('hospitalAdmin'),
  authorizeHospitalAccess,
  requireApprovedHospital,
  addHospitalDoctor
);
router.patch(
  '/hospitals/:hospitalId/:associationId/status',
  protect,
  authorizeRoles('hospitalAdmin'),
  authorizeHospitalAccess,
  requireApprovedHospital,
  updateHospitalDoctorStatus
);
router.patch(
  '/hospitals/:hospitalId/:associationId',
  protect,
  authorizeRoles('hospitalAdmin'),
  authorizeHospitalAccess,
  requireApprovedHospital,
  updateHospitalDoctor
);
router.get('/:id/availability', getDoctorAvailabilityForDate);
router.get('/', getDoctors);
router.get('/:id', getDoctorById);
router.get('/:id/slots', getDoctorAvailableSlots);

export default router;
