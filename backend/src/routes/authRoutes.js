import express from 'express';
import rateLimit from 'express-rate-limit';
import {
  getMe,
  loginUser,
  logoutUser,
  registerUser,
  updatePatientProfile,
} from '../controllers/authController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again after 15 minutes.',
  },
});

router.use(authLimiter);

router.post('/register', registerUser);
router.post('/login', loginUser);
router.get('/me', protect, getMe);
router.patch('/me', protect, authorizeRoles('patient'), updatePatientProfile);
router.post('/logout', protect, logoutUser);

export default router;
