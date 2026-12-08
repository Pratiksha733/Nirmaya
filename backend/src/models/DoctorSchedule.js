import mongoose from 'mongoose';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

const doctorScheduleSchema = new mongoose.Schema(
  {
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      required: true,
      index: true,
    },
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: true,
      index: true,
    },
    timezone: {
      type: String,
      required: true,
      trim: true,
    },
    workingDays: {
      type: [{ type: Number, min: 0, max: 6 }],
      required: true,
      validate: [
        {
          validator(days) {
            return days.length > 0 && new Set(days).size === days.length;
          },
          message: 'Select at least one unique working day.',
        },
      ],
    },
    startTime: {
      type: String,
      required: true,
      match: [TIME_PATTERN, 'Start time must use HH:mm format.'],
    },
    endTime: {
      type: String,
      required: true,
      match: [TIME_PATTERN, 'End time must use HH:mm format.'],
    },
    consultationDurationMinutes: {
      type: Number,
      required: true,
      min: 5,
      max: 240,
      validate: {
        validator(value) {
          return Number.isInteger(value);
        },
        message: 'Consultation duration must be a whole number of minutes.',
      },
    },
    breakStartTime: {
      type: String,
      default: '',
      match: [/^$|^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Break start must use HH:mm format.'],
    },
    breakEndTime: {
      type: String,
      default: '',
      match: [/^$|^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Break end must use HH:mm format.'],
    },
    unavailableDates: {
      type: [String],
      default: [],
      validate: {
        validator(dates) {
          return dates.every((date) => DATE_PATTERN.test(date));
        },
        message: 'Unavailable dates must use YYYY-MM-DD format.',
      },
    },
  },
  {
    timestamps: true,
    collection: 'doctorschedules',
  }
);

doctorScheduleSchema.index({ hospitalId: 1, doctorId: 1 }, { unique: true });

const DoctorSchedule = mongoose.model('DoctorSchedule', doctorScheduleSchema);

export default DoctorSchedule;
