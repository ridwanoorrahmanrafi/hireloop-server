const dns = require('dns');
// Only override DNS locally on Windows/ISPs that block SRV queries; Vercel/AWS resolves SRV natively
if (!process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
  try {
    dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
  } catch (e) {
    // Ignore in environments where overriding DNS is restricted
  }
}

const { MongoClient, ServerApiVersion } = require('mongodb');
require('dotenv').config();

const dbName = process.env.DB_NAME || 'hireloop';

let client;
let db;
let connectionPromise = null;

async function connectDB() {
  if (db) return db;
  if (connectionPromise) return connectionPromise;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is not set.');
  }

  connectionPromise = (async () => {
    try {
      client = new MongoClient(uri, {
        serverApi: {
          version: ServerApiVersion.v1,
          strict: true,
          deprecationErrors: true,
        },
        serverSelectionTimeoutMS: 8000,
        connectTimeoutMS: 8000,
      });

      await client.connect();
      db = client.db(dbName);
      console.log(`✅ Successfully connected to MongoDB database: ${dbName}`);
      return db;
    } catch (error) {
      connectionPromise = null;
      db = null;
      console.error('❌ MongoDB Connection Error:', error.message);
      throw error;
    }
  })();

  return connectionPromise;
}

function getDb() {
  if (!db) {
    throw new Error('Database not initialized. Call connectDB first.');
  }
  return db;
}

module.exports = { connectDB, getDb };
