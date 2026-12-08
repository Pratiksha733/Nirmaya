import express from 'express';
import {
  bookAppointment,
  cancelAppointment,
  getAppointmentById,
  getMyAppointments,
  getStaffQueue,
  updateAppointmentStatus,
} from '../controllers/appointmentController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.post('/', authorizeRoles('patient'), bookAppointment);
router.get('/my', authorizeRoles('patient'), getMyAppointments);
router.get('/queue', authorizeRoles('staff', 'doctor', 'hospitalAdmin'), getStaffQueue);
router.get('/:id', getAppointmentById);
router.patch('/:id/cancel', cancelAppointment);
router.patch(
  '/:id/status',
  authorizeRoles('staff', 'doctor', 'hospitalAdmin'),
  updateAppointmentStatus
);

export default router;
