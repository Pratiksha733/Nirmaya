import mongoose from 'mongoose';
import DoctorSchedule from '../models/DoctorSchedule.js';
import { getDoctorAvailability } from '../services/availabilityService.js';
import {
  getHospitalClock,
  hasRecurringScheduleOverlap,
  isValidLocalDate,
  isValidLocalTime,
} from '../services/localTimeService.js';

function invalidScheduleInput(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function minutesFromTime(time) {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

function readScheduleInput(body) {
  const {
    workingDays,
    startTime,
    endTime,
    consultationDurationMinutes,
    breakStartTime = '',
    breakEndTime = '',
    unavailableDates,
  } = body || {};

  if (!Array.isArray(workingDays) || workingDays.length === 0) {
    throw invalidScheduleInput('Select at least one working day.');
  }
  const days = workingDays.map(Number);
  if (
    days.some((day) => !Number.isInteger(day) || day < 0 || day > 6) ||
    new Set(days).size !== days.length
  ) {
    throw invalidScheduleInput('Working days must be unique values from 0 (Sunday) to 6 (Saturday).');
  }
  if (!isValidLocalTime(startTime) || !isValidLocalTime(endTime)) {
    throw invalidScheduleInput('Start and end times must use HH:mm format.');
  }

  const start = minutesFromTime(startTime);
  const end = minutesFromTime(endTime);
  if (start >= end) {
    throw invalidScheduleInput('End time must be later than start time.');
  }

  const duration = Number(consultationDurationMinutes);
  if (
    !Number.isInteger(duration) ||
    duration < 5 ||
    duration > 240 ||
    duration > end - start
  ) {
    throw invalidScheduleInput(
      'Consultation duration must be a whole number between 5 and 240 minutes and fit within the schedule.'
    );
  }

  if (Boolean(breakStartTime) !== Boolean(breakEndTime)) {
    throw invalidScheduleInput('Provide both break start and break end times, or neither.');
  }
  if (breakStartTime) {
    if (!isValidLocalTime(breakStartTime) || !isValidLocalTime(breakEndTime)) {
      throw invalidScheduleInput('Break times must use HH:mm format.');
    }
    const breakStart = minutesFromTime(breakStartTime);
    const breakEnd = minutesFromTime(breakEndTime);
    if (breakStart < start || breakEnd > end || breakStart >= breakEnd) {
      throw invalidScheduleInput('Break must fall within the schedule and end after it starts.');
    }
  }

  let blockedDates;
  if (unavailableDates !== undefined) {
    if (
      !Array.isArray(unavailableDates) ||
      unavailableDates.some((date) => !isValidLocalDate(date)) ||
      new Set(unavailableDates).size !== unavailableDates.length
    ) {
      throw invalidScheduleInput('Unavailable dates must be unique valid YYYY-MM-DD dates.');
    }
    blockedDates = unavailableDates;
  }

  return {
    workingDays: days,
    startTime,
    endTime,
    consultationDurationMinutes: duration,
    breakStartTime,
    breakEndTime,
    ...(blockedDates === undefined ? {} : { unavailableDates: blockedDates }),
  };
}

export async function getDoctorSchedule(req, res, next) {
  try {
    const timezone = req.hospital.timezone || 'Asia/Kolkata';
    const schedule = await DoctorSchedule.findOne({
      hospitalId: req.params.hospitalId,
      doctorId: req.params.doctorId,
    });
    res.status(200).json({
      success: true,
      schedule,
      timezone,
      today: getHospitalClock(timezone).date,
    });
  } catch (error) {
    next(error);
  }
}

export async function saveDoctorSchedule(req, res, next) {
  try {
    const scheduleFields = readScheduleInput(req.body);
    const existingSchedules = await DoctorSchedule.find({
      doctorId: req.doctor._id,
      hospitalId: { $ne: req.hospital._id },
    });
    const conflict = existingSchedules.find((schedule) =>
      hasRecurringScheduleOverlap(
        scheduleFields,
        req.hospital.timezone || 'Asia/Kolkata',
        schedule,
        schedule.timezone || 'Asia/Kolkata'
      )
    );
    if (conflict) {
      res.status(409);
      throw new Error(
        'This doctor already has an overlapping schedule at another hospital.'
      );
    }

    const schedule = await DoctorSchedule.findOneAndUpdate(
      {
        hospitalId: req.hospital._id,
        doctorId: req.doctor._id,
      },
      {
        $set: {
          ...scheduleFields,
          timezone: req.hospital.timezone || 'Asia/Kolkata',
        },
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    res.status(200).json({
      success: true,
      message: 'Doctor schedule saved.',
      schedule,
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    if (error.name === 'ValidationError') res.status(400);
    if (error.code === 11000) {
      res.status(409);
      return next(new Error('A schedule already exists for this doctor at this hospital.'));
    }
    next(error);
  }
}

export async function updateUnavailableDate(req, res, next) {
  try {
    if (!isValidLocalDate(req.body && req.body.date)) {
      res.status(400);
      throw new Error('Unavailable date must be a valid YYYY-MM-DD hospital-local date.');
    }
    if (typeof req.body.blocked !== 'boolean') {
      res.status(400);
      throw new Error('blocked must be true to block a date or false to unblock it.');
    }

    const schedule = await DoctorSchedule.findOneAndUpdate(
      {
        hospitalId: req.params.hospitalId,
        doctorId: req.params.doctorId,
      },
      req.body.blocked
        ? { $addToSet: { unavailableDates: req.body.date } }
        : { $pull: { unavailableDates: req.body.date } },
      { new: true, runValidators: true }
    );
    if (!schedule) {
      res.status(404);
      throw new Error('Create a doctor schedule before blocking unavailable dates.');
    }

    res.status(200).json({
      success: true,
      message: req.body.blocked ? 'Date blocked.' : 'Date unblocked.',
      schedule,
    });
  } catch (error) {
    next(error);
  }
}

export async function getDoctorAvailabilityForDate(req, res, next) {
  try {
    const doctorId = req.params.doctorId || req.params.id;
    const { hospitalId } = req.query;
    const date = req.query.date ? String(req.query.date).trim() : undefined;

    if (!mongoose.Types.ObjectId.isValid(doctorId)) {
      res.status(400);
      throw new Error('Invalid doctor ID format.');
    }
    if (!hospitalId || !mongoose.Types.ObjectId.isValid(String(hospitalId))) {
      res.status(400);
      throw new Error('A valid hospitalId is required to view availability.');
    }

    const availability = await getDoctorAvailability({
      doctorId,
      hospitalId: String(hospitalId),
      date,
    });
    if (!availability) {
      res.status(404);
      throw new Error('Active doctor or approved hospital association not found.');
    }

    res.status(200).json({
      success: true,
      doctorId,
      hospitalId: String(hospitalId),
      date: availability.date,
      today: availability.today,
      timezone: availability.timezone,
      scheduleExists: Boolean(availability.schedule),
      workingDays: availability.schedule?.workingDays || [],
      isUnavailable: availability.isUnavailable,
      bookedSlots: availability.bookedSlots,
      availableSlots: availability.availableSlots,
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    next(error);
  }
}
