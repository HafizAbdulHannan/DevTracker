import mongoose from 'mongoose';

let isMongoConnected = false;

export async function connectDB() {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/devtracker';

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
    });
    isMongoConnected = true;
    console.log(`[MongoDB] Connected successfully to ${mongoose.connection.host}`);
  } catch (error) {
    isMongoConnected = false;
    console.warn(`[MongoDB] Could not connect to ${uri} (${error.message}).`);
    console.warn('[MongoDB] Using persistent local file datastore until MongoDB or Atlas MONGO_URI is connected.');
  }
}

export function getDbStatus() {
  return isMongoConnected && mongoose.connection.readyState === 1
    ? 'mongodb'
    : 'local-file';
}
