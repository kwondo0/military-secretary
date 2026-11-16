import { setServers } from "node:dns";
import { isIP } from "node:net";
import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DB || "military_secretary";

declare global {
  var mongoClientPromise: Promise<MongoClient> | undefined;
}

export function isMongoConfigured() {
  return Boolean(uri);
}

export async function getMongoDatabase() {
  if (!uri) {
    throw new Error("MongoDB is not configured. Set MONGODB_URI in .env.local.");
  }

  const dnsServers = process.env.MONGODB_DNS_SERVERS?.split(",").map((server) => server.trim()).filter(Boolean);
  if (dnsServers?.length) {
    if (dnsServers.some((server) => isIP(server) === 0)) {
      throw new Error("MONGODB_DNS_SERVERS must contain comma-separated IPv4 or IPv6 addresses.");
    }
    setServers(dnsServers);
  }

  if (!global.mongoClientPromise) {
    const client = new MongoClient(uri);
    global.mongoClientPromise = client.connect().catch((error: unknown) => {
      global.mongoClientPromise = undefined;
      throw error;
    });
  }

  return (await global.mongoClientPromise).db(databaseName);
}
