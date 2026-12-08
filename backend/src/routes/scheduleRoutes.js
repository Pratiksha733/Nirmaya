import express from 'express';
import {
  getDoctorSchedule,
  saveDoctorSchedule,
  updateUnavailableDate,
} from '../controllers/scheduleController.js';
import {
  authorizeDoctorScheduleAccess,
  authorizeRoles,
  protect,
} from '../middleware/authMiddleware.js';

const router = express.Router();

const scheduleAccess = [
  protect,
  authorizeRoles('hospitalAdmin', 'doctor'),
  authorizeDoctorScheduleAccess,
];

router.get('/hospitals/:hospitalId/doctors/:doctorId', ...scheduleAccess, getDoctorSchedule);
router.put('/hospitals/:hospitalId/doctors/:doctorId', ...scheduleAccess, saveDoctorSchedule);
router.patch(
  '/hospitals/:hospitalId/doctors/:doctorId/unavailable-dates',
  ...scheduleAccess,
  updateUnavailableDate
);

export default router;
