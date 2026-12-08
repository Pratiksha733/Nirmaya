import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import Appointment, {
  ACTIVE_APPOINTMENT_STATUSES,
} from '../src/models/Appointment.js';

dotenv.config();

const OLD_SLOT_INDEX = { doctorId: 1, date: 1, time: 1 };
const HOSPITAL_SLOT_INDEX = {
  doctorId: 1,
  hospitalId: 1,
  date: 1,
  time: 1,
};
const APPOINTMENT_REFERENCE_INDEX = { appointmentReference: 1 };

function hasKeyPattern(index, expected) {
  const keys = Object.keys(expected);
  return (
    keys.length === Object.keys(index.key).length &&
    keys.every((key) => index.key[key] === expected[key])
  );
}

function hasActiveStatusFilter(index) {
  const statuses = index.partialFilterExpression?.status?.$in;
  return (
    Array.isArray(statuses) &&
    statuses.length === ACTIVE_APPOINTMENT_STATUSES.length &&
    ACTIVE_APPOINTMENT_STATUSES.every((status) => statuses.includes(status))
  );
}

async function backfillAppointmentReferences() {
  const cursor = Appointment.collection.find({
    $or: [
      { appointmentReference: { $exists: false } },
      { appointmentReference: null },
      { appointmentReference: '' },
    ],
  });
  let operations = [];
  let updated = 0;

  const flush = async () => {
    if (operations.length === 0) return;
    await Appointment.collection.bulkWrite(operations, { ordered: false });
    updated += operations.length;
    operations = [];
  };

  for await (const appointment of cursor) {
    operations.push({
      updateOne: {
        filter: { _id: appointment._id },
        update: {
          $set: {
            appointmentReference: `NRM-${appointment._id.toString().toUpperCase()}`,
          },
        },
      },
    });
    if (operations.length >= 500) await flush();
  }
  await flush();
  console.log(`Backfilled ${updated} appointment references.`);
}

async function migrateAppointmentSlotIndex() {
  await connectDB();
  const indexes = await Appointment.collection.indexes();
  const oldIndex = indexes.find(
    (index) => index.unique && hasKeyPattern(index, OLD_SLOT_INDEX)
  );
  if (oldIndex) {
    await Appointment.collection.dropIndex(oldIndex.name);
    console.log(`Dropped legacy appointment slot index ${oldIndex.name}.`);
  }

  const existingHospitalIndex = indexes.find(
    (index) => index.unique && hasKeyPattern(index, HOSPITAL_SLOT_INDEX)
  );
  if (existingHospitalIndex && !hasActiveStatusFilter(existingHospitalIndex)) {
    await Appointment.collection.dropIndex(existingHospitalIndex.name);
    console.log(`Dropped outdated hospital slot index ${existingHospitalIndex.name}.`);
  }

  await backfillAppointmentReferences();
  await Appointment.collection.createIndex(HOSPITAL_SLOT_INDEX, {
    unique: true,
    partialFilterExpression: { status: { $in: ACTIVE_APPOINTMENT_STATUSES } },
  });

  const referenceIndexes = await Appointment.collection.indexes();
  const oldReferenceIndex = referenceIndexes.find(
    (index) =>
      index.unique &&
      hasKeyPattern(index, APPOINTMENT_REFERENCE_INDEX) &&
      !index.partialFilterExpression
  );
  if (oldReferenceIndex) {
    await Appointment.collection.dropIndex(oldReferenceIndex.name);
  }
  await Appointment.collection.createIndex(APPOINTMENT_REFERENCE_INDEX, {
    unique: true,
    partialFilterExpression: { appointmentReference: { $type: 'string' } },
  });
  console.log('Hospital-specific slot and appointment reference indexes are ready.');
}

try {
  await migrateAppointmentSlotIndex();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
