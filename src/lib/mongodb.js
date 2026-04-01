import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "admin_panel";

/** @type {MongoClient | undefined} */
let client;

function getClientPromise() {
  if (!uri) {
    return Promise.reject(new Error("MONGODB_URI is not set"));
  }
  if (process.env.NODE_ENV === "development") {
    const g = globalThis;
    if (!g.__mongoClientPromise) {
      client = new MongoClient(uri);
      g.__mongoClientPromise = client.connect();
    }
    return g.__mongoClientPromise;
  }
  if (!client) {
    client = new MongoClient(uri);
  }
  return client.connect();
}

export async function getDb() {
  const c = await getClientPromise();
  return c.db(dbName);
}
