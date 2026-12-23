const { MongoClient } = require('mongodb');

let client;
let db;

async function connectDB() {
  if (db) return db;

  // No serverApi strict mode — keeps full compatibility with Atlas free tier
  client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  db = client.db();
  console.log(`MongoDB connected: ${client.options.hosts?.[0] || 'Atlas'}`);

  // Sparse unique indexes only — no text index (we use regex search instead)
  await db.collection('users').createIndex({ email: 1 }, { unique: true });
  await db.collection('reviews').createIndex({ product: 1, customer: 1 }, { unique: true });

  return db;
}

function getDB() {
  if (!db) throw new Error('Database not initialised — call connectDB() first');
  return db;
}

function col(name) {
  return getDB().collection(name);
}

module.exports = { connectDB, getDB, col };
