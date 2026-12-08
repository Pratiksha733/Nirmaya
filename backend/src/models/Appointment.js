import mongoose from 'mongoose';

export const APPOINTMENT_STATUSES = [
  'Booked',
  'Scheduled',
  'Confirmed',
  'Checked In',
  'In Progress',
  'In Consultation',
  'Completed',
  'Cancelled',
  'No Show',
];

export const ACTIVE_APPOINTMENT_STATUSES = [
  'Booked',
  'Scheduled',
  'Confirmed',
  'Checked In',
  'In Progress',
  'In Consultation',
  'Completed',
  'No Show',
];

const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: APPOINTMENT_STATUSES,
      required: true,
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { _id: false }
);

const appointmentSchema = new mongoose.Schema(
  {
    appointmentReference: {
      type: String,
      trim: true,
      immutable: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient reference is required'],
      index: true,
    },
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: [true, 'Doctor reference is required'],
      index: true,
    },
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      default: null,
      index: true,
    },
    scheduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DoctorSchedule',
      default: null,
    },
    consultationDurationMinutes: {
      type: Number,
      min: 1,
      default: null,
    },
    consultationFee: {
      type: Number,
      min: 0,
      default: 0,
    },
    timezone: {
      type: String,
      trim: true,
      default: 'Asia/Kolkata',
    },
    date: {
      type: String,
      required: [true, 'Appointment date is required'],
      trim: true,
      index: true,
    },
    time: {
      type: String,
      required: [true, 'Appointment time slot is required'],
      trim: true,
    },
    reasonForVisit: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: APPOINTMENT_STATUSES,
      default: 'Booked',
      index: true,
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'appointments',
  }
);

appointmentSchema.pre('validate', function assignAppointmentReference() {
  if (!this.appointmentReference && this._id) {
    this.appointmentReference = `NRM-${this._id.toString().toUpperCase()}`;
  }
});

// Prevent duplicate bookings for a hospital-specific doctor slot unless cancelled
appointmentSchema.index(
  { doctorId: 1, hospitalId: 1, date: 1, time: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ACTIVE_APPOINTMENT_STATUSES } },
  }
);
appointmentSchema.index(
  { appointmentReference: 1 },
  {
    unique: true,
    partialFilterExpression: { appointmentReference: { $type: 'string' } },
  }
);

const Appointment = mongoose.model('Appointment', appointmentSchema);

export default Appointment;
