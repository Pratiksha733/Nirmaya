import mongoose from 'mongoose';

export async function connectDB() {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    throw new Error('MONGO_URI is not defined in environment variables.');
  }

  const conn = await mongoose.connect(mongoUri, {
    dbName: 'Nirmaya',
  });

  console.log(`MongoDB connected: ${conn.connection.host} (DB: ${conn.connection.name})`);
  return conn;
}
