import mongoose from 'mongoose';

const doctorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Doctor name is required'],
      trim: true,
    },
    specialization: {
      type: String,
      required: [true, 'Specialization is required'],
      trim: true,
      index: true,
    },
    qualification: {
      type: String,
      required: [true, 'Qualification is required'],
      trim: true,
    },
    experience: {
      type: Number,
      required: [true, 'Years of experience is required'],
      min: [0, 'Experience cannot be negative'],
    },
    consultationFee: {
      type: Number,
      min: [0, 'Consultation fee cannot be negative'],
    },
    hospitalName: {
      type: String,
      trim: true,
      default: '',
    },
    city: {
      type: String,
      trim: true,
      default: '',
    },
    contactPhone: {
      type: String,
      trim: true,
      default: '',
    },
    contactEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: '',
      match: [/^$|^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    professionalRegistrationNumber: {
      type: String,
      trim: true,
      default: '',
    },
    registrationAuthority: {
      type: String,
      trim: true,
      default: '',
    },
    identityKey: {
      type: String,
      select: false,
    },
    rating: {
      type: Number,
      default: 4.8,
      min: 0,
      max: 5,
    },
    profileImage: {
      type: String,
      default: '',
    },
    availableDays: {
      type: [String],
      default: [],
    },
    timeSlots: {
      type: [String],
      default: [],
    },
    room: {
      type: String,
      trim: true,
      default: '',
    },
    bio: {
      type: String,
      trim: true,
      default: '',
    },
    featured: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    collection: 'doctors',
  }
);

doctorSchema.index({ city: 1, specialization: 1, consultationFee: 1 });
doctorSchema.index({ identityKey: 1 }, { unique: true, sparse: true });

const Doctor = mongoose.model('Doctor', doctorSchema);

export default Doctor;
