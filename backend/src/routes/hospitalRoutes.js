import express from 'express';
import {
  approveHospital,
  getHospitalAdminView,
  getPlatformHospitals,
  getPendingHospitals,
  getPublicHospitalById,
  getPublicHospitals,
  registerHospital,
  rejectHospital,
} from '../controllers/hospitalController.js';
import {
  authorizeHospitalAccess,
  authorizeRoles,
  protect,
} from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/register', registerHospital);
router.get('/admin', protect, authorizeRoles('platformAdmin'), getPlatformHospitals);
router.get('/admin/pending', protect, authorizeRoles('platformAdmin'), getPendingHospitals);
router.post(
  '/:id/approve',
  protect,
  authorizeRoles('platformAdmin'),
  approveHospital
);
router.post(
  '/:id/reject',
  protect,
  authorizeRoles('platformAdmin'),
  rejectHospital
);
router.get(
  '/:hospitalId/admin',
  protect,
  authorizeRoles('hospitalAdmin', 'platformAdmin'),
  authorizeHospitalAccess,
  getHospitalAdminView
);
router.get('/', getPublicHospitals);
router.get('/:id', getPublicHospitalById);

export default router;
