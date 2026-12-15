import mongoose from 'mongoose';

let isMongoConnected = false;

export async function connectDB() {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/devtracker';

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 3000,
    });
    isMongoConnected = true;
    console.log(`[MongoDB] Connected successfully to ${mongoose.connection.host}`);
  } catch (error) {
    isMongoConnected = false;
    console.warn(`[MongoDB] Could not connect to ${uri} (${error.message}).`);
    console.warn('[MongoDB] Running in temporary in-memory mode until MongoDB or Atlas MONGO_URI is available.');
  }
}

export function getDbStatus() {
  return isMongoConnected && mongoose.connection.readyState === 1
    ? 'mongodb'
    : 'memory-fallback';
}
