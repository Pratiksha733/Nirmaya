import mongoose from 'mongoose';

const profileOverridesSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true },
    specialization: { type: String, trim: true },
    qualification: { type: String, trim: true },
    experience: { type: Number, min: 0 },
    contactPhone: { type: String, trim: true },
    contactEmail: {
      type: String,
      lowercase: true,
      trim: true,
      match: [/^$|^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    profileImage: { type: String, trim: true },
    professionalRegistrationNumber: { type: String, trim: true },
    registrationAuthority: { type: String, trim: true },
    bio: { type: String, trim: true },
  },
  { _id: false }
);

const hospitalDoctorSchema = new mongoose.Schema(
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
    consultationFee: {
      type: Number,
      required: true,
      min: [0, 'Consultation fee cannot be negative'],
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
      index: true,
    },
    profileOverrides: {
      type: profileOverridesSchema,
      default: () => ({}),
    },
  },
  {
    timestamps: true,
    collection: 'hospitaldoctors',
  }
);

hospitalDoctorSchema.index({ hospitalId: 1, doctorId: 1 }, { unique: true });
hospitalDoctorSchema.index({ hospitalId: 1, status: 1 });

const HospitalDoctor = mongoose.model('HospitalDoctor', hospitalDoctorSchema);

export default HospitalDoctor;
