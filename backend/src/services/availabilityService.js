import Appointment from '../models/Appointment.js';
import Doctor from '../models/Doctor.js';
import DoctorSchedule from '../models/DoctorSchedule.js';
import Hospital from '../models/Hospital.js';
import HospitalDoctor from '../models/HospitalDoctor.js';
import { generateScheduleSlots, getHospitalClock, isValidLocalDate } from './localTimeService.js';

export async function getDoctorAvailability({
  doctorId,
  hospitalId,
  date,
  now = new Date(),
}) {
  const hospital = await Hospital.findOne({
    _id: hospitalId,
    approvalStatus: 'approved',
    isActive: true,
  });
  if (!hospital) return null;

  const association = await HospitalDoctor.findOne({
    hospitalId,
    doctorId,
    status: 'active',
  });
  if (!association) return null;

  const doctor = await Doctor.findOne({ _id: doctorId, isActive: true });
  if (!doctor) return null;

  const schedule = await DoctorSchedule.findOne({ hospitalId, doctorId });
  const timezone = hospital.timezone || schedule?.timezone || 'Asia/Kolkata';
  const today = getHospitalClock(timezone, now).date;
  const localDate = date || today;
  if (!isValidLocalDate(localDate)) {
    const error = new Error('Invalid date format. Use a valid YYYY-MM-DD hospital-local date.');
    error.statusCode = 400;
    throw error;
  }

  if (!schedule) {
    return {
      hospital,
      doctor,
      association,
      schedule: null,
      date: localDate,
      today,
      timezone,
      bookedSlots: [],
      availableSlots: [],
      isUnavailable: false,
    };
  }

  const bookedAppointments = await Appointment.find({
    doctorId,
    hospitalId,
    date: localDate,
    status: { $ne: 'Cancelled' },
  }).select('time -_id');
  const bookedSlots = bookedAppointments.map((appointment) => appointment.time);
  const scheduleSlots = generateScheduleSlots(schedule, localDate, timezone, now);
  const bookedSet = new Set(bookedSlots);

  return {
    hospital,
    doctor,
    association,
    schedule,
    date: localDate,
    today,
    timezone,
    bookedSlots,
    availableSlots: scheduleSlots.filter((slot) => !bookedSet.has(slot)),
    isUnavailable: schedule.unavailableDates.includes(localDate),
  };
}
