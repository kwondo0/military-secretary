import { NextRequest } from "next/server";
import { connection } from "next/server";
import { getAccountsCollection, toPublicAccount } from "@/lib/accounts";
import { getSessionUserId } from "@/lib/auth";
import { getMongoDatabase, isMongoConfigured } from "@/lib/mongodb";

export async function GET(request: NextRequest) {
  await connection();
  const configured = isMongoConfigured();
  const authConfigured = Boolean(
    process.env.SESSION_SECRET &&
    process.env.SESSION_SECRET.length >= 32,
  );
  const userId = configured && authConfigured ? getSessionUserId(request) : null;

  if (!configured || !userId) {
    return Response.json({
      mode: configured ? "database" : "local",
      authenticated: false,
      authConfigured,
    });
  }

  try {
    const account = await getAccountsCollection(await getMongoDatabase()).findOne({ _id: userId });
    if (!account) {
      return Response.json({ mode: "database", authenticated: false, authConfigured });
    }
    return Response.json({
      mode: "database",
      authenticated: true,
      authConfigured,
      user: toPublicAccount(account),
    });
  } catch (error) {
    console.error("Session account lookup failed:", error);
    return Response.json({ error: "계정 정보를 확인하지 못했습니다." }, { status: 503 });
  }
}
