import mongoose from 'mongoose';
import Appointment from '../models/Appointment.js';
import PatientNote from '../models/PatientNote.js';
import User from '../models/User.js';
import { summarizePatientNotes } from '../services/aiSummaryService.js';
import {
  formatPagination,
  parsePagination,
} from '../utils/queryPagination.js';

const AI_SUMMARY_LABEL =
  'AI-generated summary - requires review by a qualified clinician.';

function idsMatch(left, right) {
  return Boolean(left && right && left.toString() === right.toString());
}

function canAccessAppointment(user, appointment) {
  if (user.role === 'patient') {
    return idsMatch(appointment.patientId, user._id);
  }
  if (user.role === 'doctor') {
    return idsMatch(appointment.doctorId, user.doctorId);
  }
  if (user.role === 'staff' || user.role === 'hospitalAdmin') {
    return idsMatch(appointment.hospitalId, user.hospitalId);
  }
  return false;
}

function requireAppointmentAccess(user, appointment, res) {
  if (!canAccessAppointment(user, appointment)) {
    res.status(403);
    throw new Error('Forbidden. You are not authorized to access this medical record.');
  }
}

function populateNote(query) {
  return query
    .populate('doctorId', 'name specialization')
    .populate('hospitalId', 'name city')
    .populate('createdByUserId', 'name role')
    .populate({
      path: 'appointmentId',
      select: 'date time status hospitalId',
      populate: { path: 'hospitalId', select: 'name city' },
    });
}

export async function addPatientNote(req, res, next) {
  try {
    const { appointmentId, clinicalNotes } = req.body;

    if (
      !appointmentId ||
      typeof clinicalNotes !== 'string' ||
      !clinicalNotes.trim()
    ) {
      res.status(400);
      throw new Error('appointmentId and clinicalNotes are required.');
    }
    if (clinicalNotes.trim().length > 20000) {
      res.status(400);
      throw new Error('Clinical notes must be 20000 characters or fewer.');
    }

    if (!mongoose.Types.ObjectId.isValid(appointmentId)) {
      res.status(400);
      throw new Error('Invalid appointmentId format.');
    }

    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      res.status(404);
      throw new Error('Appointment not found.');
    }
    if (!appointment.hospitalId) {
      res.status(409);
      throw new Error('A hospital must be associated with the appointment to create a medical record.');
    }

    if (!['doctor', 'staff', 'hospitalAdmin'].includes(req.user.role)) {
      res.status(403);
      throw new Error('Forbidden. Only authorized hospital care teams can create medical records.');
    }
    requireAppointmentAccess(req.user, appointment, res);

    const note = await PatientNote.create({
      patientId: appointment.patientId,
      doctorId: appointment.doctorId,
      hospitalId: appointment.hospitalId,
      createdByUserId: req.user._id,
      appointmentId: appointment._id,
      clinicalNotes: String(clinicalNotes).trim(),
    });

    const populatedNote = await populateNote(PatientNote.findById(note._id));

    res.status(201).json({
      success: true,
      message: 'Patient note added successfully.',
      note: populatedNote,
    });
  } catch (error) {
    next(error);
  }
}

export async function getNotesByAppointment(req, res, next) {
  try {
    const { appointmentId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(appointmentId)) {
      res.status(400);
      throw new Error('Invalid appointmentId format.');
    }

    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      res.status(404);
      throw new Error('Appointment not found.');
    }

    requireAppointmentAccess(req.user, appointment, res);

    const notes = await populateNote(PatientNote.find({ appointmentId }))
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: notes.length,
      notes,
    });
  } catch (error) {
    next(error);
  }
}

export async function getNotesByPatient(req, res, next) {
  try {
    const { patientId } = req.params;
    const queryParams = req.query || {};

    if (!mongoose.Types.ObjectId.isValid(patientId)) {
      res.status(400);
      throw new Error('Invalid patientId format.');
    }

    if (req.user.role === 'patient') {
      if (!idsMatch(patientId, req.user._id)) {
        res.status(403);
        throw new Error('Forbidden. You can only view your own patient notes.');
      }
      const filter = { patientId };
      const pagination = queryParams.page !== undefined || queryParams.limit !== undefined
        ? parsePagination(queryParams, 10)
        : null;
      const count = pagination ? await PatientNote.countDocuments(filter) : null;
      let noteQuery = populateNote(PatientNote.find(filter)).sort({ createdAt: -1 });
      if (pagination) {
        noteQuery = noteQuery.skip(pagination.skip).limit(pagination.limit);
      }
      const notes = await noteQuery;
      return res.status(200).json({
        success: true,
        count: pagination ? count : notes.length,
        ...(pagination
          ? { pagination: formatPagination(count, pagination.page, pagination.limit) }
          : {}),
        notes,
      });
    }

    let appointmentFilter;
    if (req.user.role === 'doctor' && req.user.doctorId) {
      appointmentFilter = { patientId, doctorId: req.user.doctorId };
    } else if (
      (req.user.role === 'staff' || req.user.role === 'hospitalAdmin') &&
      req.user.hospitalId
    ) {
      appointmentFilter = { patientId, hospitalId: req.user.hospitalId };
    } else {
      res.status(403);
      throw new Error('Forbidden. You are not authorized to view these patient notes.');
    }

    const appointments = await Appointment.find(appointmentFilter).select('_id');
    const appointmentIds = appointments.map((appointment) => appointment._id);
    const filter = { patientId, appointmentId: { $in: appointmentIds } };
    const pagination = queryParams.page !== undefined || queryParams.limit !== undefined
      ? parsePagination(queryParams, 10)
      : null;
    const count = pagination && appointmentIds.length
      ? await PatientNote.countDocuments(filter)
      : 0;
    let noteQuery = appointmentIds.length
      ? populateNote(PatientNote.find(filter)).sort({ createdAt: -1 })
      : null;
    if (pagination && noteQuery) {
      noteQuery = noteQuery.skip(pagination.skip).limit(pagination.limit);
    }
    const notes = noteQuery ? await noteQuery : [];

    res.status(200).json({
      success: true,
      count: pagination ? count : notes.length,
      ...(pagination
        ? { pagination: formatPagination(count, pagination.page, pagination.limit) }
        : {}),
      notes,
    });
  } catch (error) {
    next(error);
  }
}

export async function generatePatientNoteSummary(req, res, next) {
  try {
    const { noteId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(noteId)) {
      res.status(400);
      throw new Error('Invalid patient note ID format.');
    }

    const note = await PatientNote.findById(noteId);
    if (!note) {
      res.status(404);
      throw new Error('Patient note not found.');
    }
    if (!['doctor', 'staff', 'hospitalAdmin'].includes(req.user.role)) {
      res.status(403);
      throw new Error('Forbidden. You are not authorized to summarize this medical record.');
    }

    const appointment = await Appointment.findById(note.appointmentId);
    if (!appointment) {
      res.status(404);
      throw new Error('Appointment not found for this medical record.');
    }
    requireAppointmentAccess(req.user, appointment, res);

    const patient = await User.findById(note.patientId).select('name email phone');
    if (!patient) {
      res.status(409);
      throw new Error('Patient details are unavailable for privacy-safe summarization.');
    }

    const generatedSummary = await summarizePatientNotes(note.clinicalNotes, {
      name: patient.name,
      email: patient.email,
      phone: patient.phone,
    });
    note.aiSummary = `${AI_SUMMARY_LABEL}\n\n${generatedSummary}`;
    await note.save();

    res.status(200).json({
      success: true,
      message: 'AI summary generated. A qualified clinician must review it.',
      aiSummary: note.aiSummary,
    });
  } catch (error) {
    if (error.statusCode) {
      res.status(error.statusCode);
    }
    next(error);
  }
}
