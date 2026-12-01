import { NextRequest, NextResponse } from "next/server";
import {
  ensureAccountIndexes,
  getAccountsCollection,
  normalizeNickname,
  toPublicAccount,
  verifyPassword,
} from "@/lib/accounts";
import {
  createSessionToken,
  isSameOriginRequest,
  SESSION_COOKIE,
  sessionDurationSeconds,
} from "@/lib/auth";
import { getMongoDatabase, isMongoConfigured } from "@/lib/mongodb";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "잘못된 요청입니다." }, { status: 403 });
  }
  if (!isMongoConfigured()) {
    return Response.json({ error: "MongoDB가 설정되지 않았습니다." }, { status: 409 });
  }
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
    return Response.json({ error: "32자 이상의 SESSION_SECRET을 설정해 주세요." }, { status: 503 });
  }
  if (Number(request.headers.get("content-length") || 0) > 4_000) {
    return Response.json({ error: "요청 데이터가 너무 큽니다." }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
  if (
    !body ||
    typeof body !== "object" ||
    !("nickname" in body) ||
    typeof body.nickname !== "string" ||
    !("password" in body) ||
    typeof body.password !== "string" ||
    body.password.length > 128
  ) {
    return Response.json({ error: "닉네임과 비밀번호를 확인해 주세요." }, { status: 400 });
  }

  const nicknameKey = normalizeNickname(body.nickname);
  if (!nicknameKey || nicknameKey.length > 20) {
    return Response.json({ error: "닉네임 또는 비밀번호가 올바르지 않습니다." }, { status: 401 });
  }

  try {
    const database = await getMongoDatabase();
    await ensureAccountIndexes(database);
    const account = await getAccountsCollection(database).findOne({ nicknameKey });
    if (!account || !(await verifyPassword(body.password, account.passwordHash))) {
      return Response.json({ error: "닉네임 또는 비밀번호가 올바르지 않습니다." }, { status: 401 });
    }

    const response = NextResponse.json({ authenticated: true, user: toPublicAccount(account) });
    response.cookies.set(SESSION_COOKIE, createSessionToken(account._id), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: sessionDurationSeconds,
    });
    return response;
  } catch (error) {
    console.error("Account login failed:", error);
    return Response.json({ error: "로그인하지 못했습니다. 잠시 후 다시 시도해 주세요." }, { status: 503 });
  }
}
