import { NextRequest } from "next/server";
import { connection } from "next/server";
import { hasValidSession } from "@/lib/auth";
import { isMongoConfigured } from "@/lib/mongodb";

export async function GET(request: NextRequest) {
  await connection();
  const configured = isMongoConfigured();
  return Response.json({
    mode: configured ? "database" : "local",
    authenticated: configured && hasValidSession(request),
    authConfigured: Boolean(
      process.env.APP_PASSWORD &&
      process.env.SESSION_SECRET &&
      process.env.SESSION_SECRET.length >= 32,
    ),
  });
}
