import express from 'express';
import {
  addPatientNote,
  generatePatientNoteSummary,
  getNotesByAppointment,
  getNotesByPatient,
} from '../controllers/patientNoteController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.post('/', authorizeRoles('staff', 'doctor', 'hospitalAdmin'), addPatientNote);
router.post(
  '/:noteId/summarize',
  authorizeRoles('staff', 'doctor', 'hospitalAdmin'),
  generatePatientNoteSummary
);
router.get('/appointment/:appointmentId', getNotesByAppointment);
router.get('/patient/:patientId', getNotesByPatient);

export default router;
