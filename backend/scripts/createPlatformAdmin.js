import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import User from '../src/models/User.js';

dotenv.config();

async function createPlatformAdmin() {
  const { PLATFORM_ADMIN_NAME, PLATFORM_ADMIN_EMAIL, PLATFORM_ADMIN_PASSWORD } =
    process.env;

  if (!PLATFORM_ADMIN_NAME || !PLATFORM_ADMIN_EMAIL || !PLATFORM_ADMIN_PASSWORD) {
    throw new Error(
      'Set PLATFORM_ADMIN_NAME, PLATFORM_ADMIN_EMAIL, and PLATFORM_ADMIN_PASSWORD before running this command.'
    );
  }

  if (PLATFORM_ADMIN_PASSWORD.length < 6) {
    throw new Error('PLATFORM_ADMIN_PASSWORD must be at least 6 characters long.');
  }

  await connectDB();
  const email = PLATFORM_ADMIN_EMAIL.trim().toLowerCase();
  if (await User.exists({ email })) {
    throw new Error('An account with PLATFORM_ADMIN_EMAIL already exists.');
  }

  await User.create({
    name: PLATFORM_ADMIN_NAME.trim(),
    email,
    password: PLATFORM_ADMIN_PASSWORD,
    role: 'platformAdmin',
  });
  console.log(`Platform administrator created for ${email}.`);
}

try {
  await createPlatformAdmin();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
