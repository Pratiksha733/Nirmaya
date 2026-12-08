import Appointment, { APPOINTMENT_STATUSES } from '../models/Appointment.js';
import Doctor from '../models/Doctor.js';
import DoctorSchedule from '../models/DoctorSchedule.js';
import Hospital from '../models/Hospital.js';
import HospitalDoctor from '../models/HospitalDoctor.js';
import User from '../models/User.js';
import { getDoctorAvailability } from '../services/availabilityService.js';
import { getHospitalClock } from '../services/localTimeService.js';

const UPCOMING_STATUSES = [
  'Booked',
  'Scheduled',
  'Confirmed',
  'Checked In',
  'In Progress',
  'In Consultation',
];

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

function formatStatusCounts(rows = []) {
  const counts = Object.fromEntries(APPOINTMENT_STATUSES.map((status) => [status, 0]));
  for (const row of rows) {
    if (row._id in counts) counts[row._id] = row.count;
  }
  return counts;
}

function statusTotal(counts) {
  return Object.values(counts).reduce((total, count) => total + count, 0);
}

async function getStatusRows(match) {
  return Appointment.aggregate([
    { $match: match },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
}

export async function getPlatformDashboard(req, res, next) {
  try {
    const [
      totalHospitals,
      approvedHospitals,
      pendingHospitals,
      activeHospitals,
      inactiveHospitals,
      totalDoctors,
      activeDoctors,
      totalPatients,
      appointmentRows,
    ] = await Promise.all([
      Hospital.countDocuments({}),
      Hospital.countDocuments({ approvalStatus: 'approved' }),
      Hospital.countDocuments({ approvalStatus: 'pending' }),
      Hospital.countDocuments({ isActive: true }),
      Hospital.countDocuments({ isActive: { $ne: true } }),
      Doctor.countDocuments({}),
      Doctor.countDocuments({ isActive: true }),
      User.countDocuments({ role: 'patient' }),
      getStatusRows({}),
    ]);

    const appointmentStatusCounts = formatStatusCounts(appointmentRows);
    res.status(200).json({
      success: true,
      statistics: {
        hospitals: {
          total: totalHospitals,
          approved: approvedHospitals,
          pending: pendingHospitals,
          active: activeHospitals,
          inactive: inactiveHospitals,
        },
        doctors: { total: totalDoctors, active: activeDoctors },
        patients: { total: totalPatients },
        appointments: {
          total: statusTotal(appointmentStatusCounts),
          statusCounts: appointmentStatusCounts,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getHospitalDashboard(req, res, next) {
  try {
    const hospitalId = req.user.hospitalId;
    if (!hospitalId) {
      res.status(403);
      throw new Error('A hospital assignment is required to view dashboard statistics.');
    }

    const hospital = await Hospital.findById(hospitalId).select(
      'name city state timezone approvalStatus isActive'
    );
    if (!hospital) {
      res.status(404);
      throw new Error('Hospital not found.');
    }

    const today = getHospitalClock(hospital.timezone || 'Asia/Kolkata');
    const currentTime = `${String(today.hour).padStart(2, '0')}:${String(today.minute).padStart(2, '0')}`;
    const upcomingFilter = {
      hospitalId,
      status: { $in: UPCOMING_STATUSES },
      $or: [
        { date: { $gt: today.date } },
        { date: today.date, time: { $gt: currentTime } },
      ],
    };

    const [
      totalAssociations,
      activeDoctors,
      inactiveDoctors,
      todayAppointments,
      upcomingAppointments,
      completedAppointments,
      cancelledAppointments,
      statusRows,
      todayStatusRows,
      doctorAssociations,
      todayAppointmentRows,
      upcomingAppointmentRows,
    ] = await Promise.all([
      HospitalDoctor.countDocuments({ hospitalId }),
      HospitalDoctor.countDocuments({ hospitalId, status: 'active' }),
      HospitalDoctor.countDocuments({ hospitalId, status: 'inactive' }),
      Appointment.countDocuments({ hospitalId, date: today.date }),
      Appointment.countDocuments(upcomingFilter),
      Appointment.countDocuments({ hospitalId, status: 'Completed' }),
      Appointment.countDocuments({ hospitalId, status: 'Cancelled' }),
      getStatusRows({ hospitalId }),
      getStatusRows({ hospitalId, date: today.date }),
      HospitalDoctor.find({ hospitalId })
        .populate('doctorId', 'name specialization qualification profileImage')
        .sort({ status: 1, createdAt: -1 })
        .limit(5),
      Appointment.find({ hospitalId, date: today.date })
        .populate('patientId', 'name')
        .populate('doctorId', 'name specialization')
        .sort({ time: 1 })
        .limit(5),
      Appointment.find(upcomingFilter)
        .populate('patientId', 'name')
        .populate('doctorId', 'name specialization')
        .sort({ date: 1, time: 1 })
        .limit(5),
    ]);
    const appointmentStatusCounts = formatStatusCounts(statusRows);

    res.status(200).json({
      success: true,
      hospital,
      statistics: {
        doctors: {
          total: totalAssociations,
          active: activeDoctors,
          inactive: inactiveDoctors,
        },
        appointments: {
          total: statusTotal(appointmentStatusCounts),
          today: todayAppointments,
          upcoming: upcomingAppointments,
          completed: completedAppointments,
          cancelled: cancelledAppointments,
          statusCounts: appointmentStatusCounts,
          todayStatusCounts: formatStatusCounts(todayStatusRows),
        },
      },
      doctorAssociations,
      todayAppointments: todayAppointmentRows,
      upcomingAppointments: upcomingAppointmentRows,
    });
  } catch (error) {
    next(error);
  }
}

export async function getDoctorDashboard(req, res, next) {
  try {
    if (!req.user.doctorId) {
      res.status(403);
      throw new Error('A doctor assignment is required to view dashboard statistics.');
    }

    const doctor = await Doctor.findById(req.user.doctorId).select('name isActive');
    if (!doctor) {
      res.status(404);
      throw new Error('Doctor profile not found.');
    }

    const appointmentScope = { doctorId: req.user.doctorId };
    const [
      totalAppointments,
      todayAppointments,
      upcomingAppointments,
      completedAppointments,
      cancelledAppointments,
      statusRows,
      todayStatusRows,
      associationRows,
      todayAppointmentRows,
      upcomingAppointmentRows,
    ] = await Promise.all([
      Appointment.countDocuments(appointmentScope),
      Appointment.countDocuments({
        ...appointmentScope,
        $expr: getTodayAppointmentExpression(),
      }),
      Appointment.countDocuments({
        ...appointmentScope,
        $expr: getUpcomingAppointmentExpression(),
      }),
      Appointment.countDocuments({ ...appointmentScope, status: 'Completed' }),
      Appointment.countDocuments({ ...appointmentScope, status: 'Cancelled' }),
      getStatusRows(appointmentScope),
      getStatusRows({
        ...appointmentScope,
        $expr: getTodayAppointmentExpression(),
      }),
      HospitalDoctor.find({ doctorId: req.user.doctorId, status: 'active' })
        .populate('hospitalId', 'name city timezone approvalStatus isActive')
        .sort({ createdAt: -1 }),
      Appointment.find({
        ...appointmentScope,
        $expr: getTodayAppointmentExpression(),
      })
        .populate('patientId', 'name')
        .populate('hospitalId', 'name city timezone')
        .sort({ date: 1, time: 1 })
        .limit(5),
      Appointment.find({
        ...appointmentScope,
        $expr: getUpcomingAppointmentExpression(),
      })
        .populate('patientId', 'name')
        .populate('hospitalId', 'name city timezone')
        .sort({ date: 1, time: 1 })
        .limit(5),
    ]);

    const associations = associationRows.filter(
      (association) =>
        association.hospitalId?.approvalStatus === 'approved' &&
        association.hospitalId?.isActive
    );
    const schedules = await Promise.all(
      associations.map(async (association) => {
        const hospital = association.hospitalId;
        const today = getHospitalClock(hospital.timezone || 'Asia/Kolkata').date;
        const availability = await getDoctorAvailability({
          doctorId: req.user.doctorId,
          hospitalId: hospital._id,
          date: today,
        });
        const schedule = availability?.schedule ||
          await DoctorSchedule.findOne({
            doctorId: req.user.doctorId,
            hospitalId: hospital._id,
          });
        return {
          hospital: {
            _id: hospital._id,
            name: hospital.name,
            city: hospital.city,
            timezone: hospital.timezone,
          },
          schedule,
          availability: availability
            ? {
                date: availability.date,
                timezone: availability.timezone,
                isUnavailable: availability.isUnavailable,
                availableSlots: availability.availableSlots,
              }
            : null,
        };
      })
    );
    const appointmentStatusCounts = formatStatusCounts(statusRows);

    res.status(200).json({
      success: true,
      doctor,
      statistics: {
        appointments: {
          total: totalAppointments,
          today: todayAppointments,
          upcoming: upcomingAppointments,
          completed: completedAppointments,
          cancelled: cancelledAppointments,
          statusCounts: appointmentStatusCounts,
          todayStatusCounts: formatStatusCounts(todayStatusRows),
        },
      },
      schedules,
      todayAppointments: todayAppointmentRows,
      upcomingAppointments: upcomingAppointmentRows,
    });
  } catch (error) {
    next(error);
  }
}

export async function getPatientDashboard(req, res, next) {
  try {
    const patientId = req.user._id;
    const [total, upcoming, statusRows] = await Promise.all([
      Appointment.countDocuments({ patientId }),
      Appointment.countDocuments({
        patientId,
        $expr: getUpcomingAppointmentExpression(),
      }),
      getStatusRows({ patientId }),
    ]);
    const appointmentStatusCounts = formatStatusCounts(statusRows);

    res.status(200).json({
      success: true,
      statistics: {
        appointments: {
          total,
          upcoming,
          history: Math.max(0, total - upcoming),
          completed: appointmentStatusCounts.Completed,
          cancelled: appointmentStatusCounts.Cancelled,
          statusCounts: appointmentStatusCounts,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}
