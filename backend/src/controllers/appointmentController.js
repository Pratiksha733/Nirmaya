import mongoose from 'mongoose';
import Appointment, { APPOINTMENT_STATUSES } from '../models/Appointment.js';
import Doctor from '../models/Doctor.js';
import Hospital from '../models/Hospital.js';
import User from '../models/User.js';
import { getDoctorAvailability } from '../services/availabilityService.js';
import {
  getLocalDateTimeEpoch,
  isPastLocalDateTime,
  isValidLocalDate,
  isValidLocalTime,
} from '../services/localTimeService.js';
import {
  escapeRegex,
  formatPagination,
  parsePagination,
} from '../utils/queryPagination.js';

const CANCELLATION_WINDOW_MS = 24 * 60 * 60 * 1000;
const STATUS_TRANSITIONS = {
  Booked: ['Confirmed', 'Checked In', 'Completed', 'Cancelled', 'No Show'],
  Scheduled: [
    'Confirmed',
    'Checked In',
    'In Progress',
    'In Consultation',
    'Completed',
    'Cancelled',
    'No Show',
  ],
  Confirmed: [
    'Checked In',
    'In Progress',
    'In Consultation',
    'Completed',
    'Cancelled',
    'No Show',
  ],
  'Checked In': [
    'In Progress',
    'In Consultation',
    'Completed',
    'Cancelled',
    'No Show',
  ],
  'In Progress': ['In Consultation', 'Completed', 'Cancelled', 'No Show'],
  'In Consultation': ['Completed', 'Cancelled', 'No Show'],
  Completed: [],
  Cancelled: [],
  'No Show': [],
};
const UPCOMING_STATUSES = [
  'Booked',
  'Scheduled',
  'Confirmed',
  'Checked In',
  'In Progress',
  'In Consultation',
];

function idString(value) {
  if (!value) return '';
  return String(value._id || value);
}

function canAccessAppointment(user, appointment) {
  if (user.role === 'patient') {
    return idString(appointment.patientId) === idString(user._id);
  }
  if (user.role === 'doctor') {
    return Boolean(user.doctorId) &&
      idString(appointment.doctorId) === idString(user.doctorId);
  }
  if (user.role === 'hospitalAdmin' || user.role === 'staff') {
    return Boolean(user.hospitalId) &&
      idString(appointment.hospitalId) === idString(user.hospitalId);
  }
  return false;
}

function getAppointmentStatusFilter(id, status) {
  return {
    _id: id,
    status: status == null ? null : status,
  };
}

function addStatusHistory(status, userId) {
  return {
    status,
    changedAt: new Date(),
    changedBy: userId,
  };
}

function populateAppointment(query) {
  return query
    .populate('patientId', 'name email phone city')
    .populate(
      'doctorId',
      'name specialization qualification hospitalName city consultationFee profileImage'
    )
    .populate('hospitalId', 'name city timezone');
}

function forbidden(res, message) {
  res.status(403);
  throw new Error(message);
}

function getLocalAppointmentStartExpression() {
  return {
    $dateFromString: {
      dateString: { $concat: ['$date', 'T', '$time'] },
      format: '%Y-%m-%dT%H:%M',
      timezone: { $ifNull: ['$timezone', 'Asia/Kolkata'] },
      onError: null,
      onNull: null,
    },
  };
}

function getUpcomingAppointmentExpression() {
  return {
    $and: [
      { $in: ['$status', UPCOMING_STATUSES] },
      { $gt: [getLocalAppointmentStartExpression(), '$$NOW'] },
    ],
  };
}

function getTodayAppointmentExpression() {
  return {
    $eq: [
      '$date',
      {
        $dateToString: {
          date: '$$NOW',
          format: '%Y-%m-%d',
          timezone: { $ifNull: ['$timezone', 'Asia/Kolkata'] },
        },
      },
    ],
  };
}

function hasPagination(query) {
  return query.page !== undefined || query.limit !== undefined;
}

async function applyAppointmentSearch(filter, search, { includePatient = false } = {}) {
  const searchText = String(search || '').trim();
  if (!searchText) return filter;
  const expression = new RegExp(escapeRegex(searchText), 'i');
  const [doctorIds, hospitalIds, patientIds] = await Promise.all([
    Doctor.find({
      $or: [{ name: expression }, { specialization: expression }],
    }).select('_id'),
    Hospital.find({ $or: [{ name: expression }, { city: expression }] }).select('_id'),
    includePatient
      ? User.find({ role: 'patient', name: expression }).select('_id')
      : Promise.resolve([]),
  ]);
  const matches = [
    { doctorId: { $in: doctorIds.map((doctor) => doctor._id) } },
    { hospitalId: { $in: hospitalIds.map((hospital) => hospital._id) } },
  ];
  if (includePatient) {
    matches.push({ patientId: { $in: patientIds.map((patient) => patient._id) } });
  }
  filter.$and = [...(filter.$and || []), { $or: matches }];
  return filter;
}

export async function bookAppointment(req, res, next) {
  try {
    const {
      doctorId,
      hospitalId,
      date,
      time,
      reasonForVisit = '',
    } = req.body || {};

    if (!doctorId || !hospitalId || !date || !time) {
      res.status(400);
      throw new Error('doctorId, hospitalId, date, and time are required.');
    }

    if (!mongoose.Types.ObjectId.isValid(doctorId)) {
      res.status(400);
      throw new Error('Invalid doctorId format.');
    }
    if (!mongoose.Types.ObjectId.isValid(hospitalId)) {
      res.status(400);
      throw new Error('Invalid hospitalId format.');
    }

    const trimmedDate = String(date).trim();
    if (!isValidLocalDate(trimmedDate)) {
      res.status(400);
      throw new Error('Invalid date format. Use a valid YYYY-MM-DD hospital-local date.');
    }

    const trimmedTime = String(time).trim();
    if (!isValidLocalTime(trimmedTime)) {
      res.status(400);
      throw new Error('Invalid time format. Use HH:mm.');
    }

    const availability = await getDoctorAvailability({
      doctorId,
      hospitalId,
      date: trimmedDate,
    });
    if (!availability) {
      res.status(404);
      throw new Error('Active doctor or approved hospital association not found.');
    }
    if (isPastLocalDateTime(trimmedDate, trimmedTime, availability.timezone)) {
      res.status(400);
      throw new Error('Cannot book an appointment in the past.');
    }
    if (!availability.schedule) {
      res.status(400);
      throw new Error('The doctor has no schedule at this hospital.');
    }
    if (availability.isUnavailable) {
      res.status(400);
      throw new Error('The doctor is unavailable on this date.');
    }
    if (availability.bookedSlots.includes(trimmedTime)) {
      res.status(409);
      throw new Error('This time slot is already booked. Please choose another slot.');
    }
    if (!availability.availableSlots.includes(trimmedTime)) {
      res.status(400);
      throw new Error('Selected time slot is not available for this doctor at this hospital.');
    }

    const appointment = await Appointment.create({
      patientId: req.user._id,
      doctorId: availability.doctor._id,
      hospitalId: availability.hospital._id,
      scheduleId: availability.schedule._id,
      consultationDurationMinutes:
        availability.schedule.consultationDurationMinutes,
      consultationFee: availability.association.consultationFee,
      timezone: availability.timezone,
      date: trimmedDate,
      time: trimmedTime,
      reasonForVisit: String(reasonForVisit).trim(),
      status: 'Booked',
      statusHistory: [addStatusHistory('Booked', req.user._id)],
    });

    const populated = await populateAppointment(
      Appointment.findById(appointment._id)
    );

    res.status(201).json({
      success: true,
      message: 'Appointment booked successfully.',
      appointment: populated,
    });
  } catch (error) {
    if (error.code === 11000) {
      res.status(409);
      return next(
        new Error('This time slot is already booked. Please choose another slot.')
      );
    }
    next(error);
  }
}

export async function getMyAppointments(req, res, next) {
  try {
    const queryParams = req.query || {};
    const filter = { patientId: req.user._id };
    const view = queryParams.view || 'all';
    if (!['all', 'upcoming', 'history'].includes(view)) {
      res.status(400);
      throw new Error('view must be all, upcoming, or history.');
    }
    if (view === 'upcoming') {
      filter.$expr = getUpcomingAppointmentExpression();
    } else if (view === 'history') {
      filter.$expr = { $not: [getUpcomingAppointmentExpression()] };
    }

    if (queryParams.status && queryParams.status !== 'All') {
      if (!APPOINTMENT_STATUSES.includes(queryParams.status)) {
        res.status(400);
        throw new Error('Invalid appointment status filter.');
      }
      filter.status = queryParams.status;
    }
    await applyAppointmentSearch(filter, queryParams.search);

    const paginated = hasPagination(queryParams);
    const pagination = paginated ? parsePagination(queryParams, 10) : null;
    const total = paginated ? await Appointment.countDocuments(filter) : null;
    let query = Appointment.find(filter)
      .populate(
        'doctorId',
        'name specialization qualification hospitalName city consultationFee profileImage'
      )
      .populate('hospitalId', 'name city timezone')
      .sort(view === 'upcoming' ? { date: 1, time: 1 } : { date: -1, time: -1 });
    if (pagination) {
      query = query.skip(pagination.skip).limit(pagination.limit);
    }
    const appointments = await query;

    res.status(200).json({
      success: true,
      count: paginated ? total : appointments.length,
      ...(pagination
        ? { pagination: formatPagination(total, pagination.page, pagination.limit) }
        : {}),
      appointments,
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    next(error);
  }
}

export async function getStaffQueue(req, res, next) {
  try {
    const queryParams = req.query || {};
    const { date, status, view } = queryParams;
    const filter = {};

    if (req.user.role === 'hospitalAdmin' || req.user.role === 'staff') {
      if (!req.user.hospitalId) {
        forbidden(res, 'A hospital assignment is required to view appointments.');
      }
      filter.hospitalId = req.user.hospitalId;
    } else if (req.user.role === 'doctor') {
      if (!req.user.doctorId) {
        forbidden(res, 'A doctor assignment is required to view appointments.');
      }
      filter.doctorId = req.user.doctorId;
    } else {
      forbidden(res, 'You are not authorized to view the appointment queue.');
    }

    if (date) {
      filter.date = String(date).trim();
    }
    if (view && !['all', 'today', 'upcoming'].includes(view)) {
      res.status(400);
      throw new Error('view must be all, today, or upcoming.');
    }
    if (view === 'today') {
      filter.$expr = getTodayAppointmentExpression();
    } else if (view === 'upcoming') {
      filter.$expr = getUpcomingAppointmentExpression();
    }
    if (status && status !== 'All') {
      const requestedStatus = String(status).trim();
      if (!APPOINTMENT_STATUSES.includes(requestedStatus)) {
        res.status(400);
        throw new Error('Invalid appointment status filter.');
      }
      filter.status = requestedStatus;
    }

    await applyAppointmentSearch(filter, queryParams.search, { includePatient: true });
    const paginated = hasPagination(queryParams);
    const pagination = paginated ? parsePagination(queryParams, 10) : null;
    const total = paginated ? await Appointment.countDocuments(filter) : null;
    let query = Appointment.find(filter)
      .populate('patientId', 'name email phone city')
      .populate(
        'doctorId',
        'name specialization hospitalName city consultationFee profileImage'
      )
      .populate('hospitalId', 'name city timezone')
      .sort({ date: 1, time: 1, createdAt: 1 });
    if (pagination) {
      query = query.skip(pagination.skip).limit(pagination.limit);
    }
    const appointments = await query;

    res.status(200).json({
      success: true,
      count: paginated ? total : appointments.length,
      ...(pagination
        ? { pagination: formatPagination(total, pagination.page, pagination.limit) }
        : {}),
      appointments,
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    next(error);
  }
}

export async function getAppointmentById(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400);
      throw new Error('Invalid appointment ID format.');
    }

    const appointment = await Appointment.findById(id)
      .populate('patientId', 'name email phone city')
      .populate(
        'doctorId',
        'name specialization qualification hospitalName city consultationFee profileImage'
      )
      .populate('hospitalId', 'name city timezone');

    if (!appointment) {
      res.status(404);
      throw new Error('Appointment not found.');
    }

    if (!canAccessAppointment(req.user, appointment)) {
      forbidden(
        res,
        req.user.role === 'patient'
          ? 'Forbidden. You can only view your own appointments.'
          : 'Forbidden. You are not authorized to view this appointment.'
      );
    }

    res.status(200).json({
      success: true,
      appointment,
    });
  } catch (error) {
    next(error);
  }
}

export async function cancelAppointment(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400);
      throw new Error('Invalid appointment ID format.');
    }

    const appointment = await Appointment.findById(id);
    if (!appointment) {
      res.status(404);
      throw new Error('Appointment not found.');
    }

    if (!canAccessAppointment(req.user, appointment)) {
      forbidden(
        res,
        req.user.role === 'patient'
          ? 'Forbidden. You can only cancel your own appointments.'
          : 'Forbidden. You are not authorized to cancel this appointment.'
      );
    }

    const currentStatus = appointment.status || 'Scheduled';
    if (['Completed', 'Cancelled', 'No Show'].includes(currentStatus)) {
      res.status(400);
      throw new Error(`Cannot cancel an appointment that is already ${currentStatus}.`);
    }

    if (req.user.role === 'patient') {
      if (!['Booked', 'Scheduled', 'Confirmed'].includes(currentStatus)) {
        res.status(400);
        throw new Error('Patients can cancel only before the appointment has started.');
      }

      const appointmentStart = getLocalDateTimeEpoch(
        appointment.date,
        appointment.time,
        appointment.timezone || 'Asia/Kolkata'
      );
      if (appointmentStart === null) {
        res.status(400);
        throw new Error('The appointment has an invalid local date or time.');
      }
      if (appointmentStart - Date.now() < CANCELLATION_WINDOW_MS) {
        res.status(400);
        throw new Error('Appointments can be cancelled at least 24 hours before they start.');
      }
    }

    const cancelled = await populateAppointment(
      Appointment.findOneAndUpdate(
        getAppointmentStatusFilter(id, appointment.status),
        {
          $set: { status: 'Cancelled' },
          $push: {
            statusHistory: addStatusHistory('Cancelled', req.user._id),
          },
        },
        { new: true, runValidators: true }
      )
    );
    if (!cancelled) {
      res.status(409);
      throw new Error('Appointment status changed. Refresh and try again.');
    }

    res.status(200).json({
      success: true,
      message: 'Appointment cancelled successfully.',
      appointment: cancelled,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateAppointmentStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400);
      throw new Error('Invalid appointment ID format.');
    }

    if (!status || !APPOINTMENT_STATUSES.includes(status)) {
      res.status(400);
      throw new Error(
        `Invalid status. Allowed values: ${APPOINTMENT_STATUSES.join(', ')}.`
      );
    }

    const appointment = await Appointment.findById(id);
    if (!appointment) {
      res.status(404);
      throw new Error('Appointment not found.');
    }
    if (
      !['staff', 'hospitalAdmin', 'doctor'].includes(req.user.role) ||
      !canAccessAppointment(req.user, appointment)
    ) {
      forbidden(res, 'You are not authorized to update this appointment.');
    }

    const currentStatus = appointment.status || 'Scheduled';
    const allowedTransitions = STATUS_TRANSITIONS[currentStatus] || [];
    if (!allowedTransitions.includes(status)) {
      res.status(409);
      throw new Error(
        `Appointment cannot transition from ${currentStatus} to ${status}.`
      );
    }
    if (status === 'No Show') {
      const appointmentStart = getLocalDateTimeEpoch(
        appointment.date,
        appointment.time,
        appointment.timezone || 'Asia/Kolkata'
      );
      if (appointmentStart === null || appointmentStart > Date.now()) {
        res.status(400);
        throw new Error('An appointment can be marked no-show only after its start time.');
      }
    }

    const updatedAppointment = await populateAppointment(
      Appointment.findOneAndUpdate(
        getAppointmentStatusFilter(id, appointment.status),
        {
          $set: { status },
          $push: { statusHistory: addStatusHistory(status, req.user._id) },
        },
        { new: true, runValidators: true }
      )
    );
    if (!updatedAppointment) {
      res.status(409);
      throw new Error('Appointment status changed. Refresh and try again.');
    }

    res.status(200).json({
      success: true,
      message: `Appointment status updated to ${status}.`,
      appointment: updatedAppointment,
    });
  } catch (error) {
    next(error);
  }
}
