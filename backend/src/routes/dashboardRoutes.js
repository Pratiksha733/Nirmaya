import express from 'express';
import {
  getDoctorDashboard,
  getHospitalDashboard,
  getPatientDashboard,
  getPlatformDashboard,
} from '../controllers/dashboardController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);
router.get('/platform', authorizeRoles('platformAdmin'), getPlatformDashboard);
router.get('/hospital', authorizeRoles('hospitalAdmin', 'staff'), getHospitalDashboard);
router.get('/doctor', authorizeRoles('doctor'), getDoctorDashboard);
router.get('/patient', authorizeRoles('patient'), getPatientDashboard);

export default router;
