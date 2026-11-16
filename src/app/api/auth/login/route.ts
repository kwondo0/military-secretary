import { NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  isSameOriginRequest,
  SESSION_COOKIE,
  sessionDurationSeconds,
  verifyPassword,
} from "@/lib/auth";
import { isMongoConfigured } from "@/lib/mongodb";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "잘못된 요청입니다." }, { status: 403 });
  }
  if (!isMongoConfigured()) {
    return Response.json({ error: "MongoDB가 설정되지 않았습니다." }, { status: 409 });
  }
  if (!process.env.APP_PASSWORD || !process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
    return Response.json({ error: "APP_PASSWORD와 32자 이상의 SESSION_SECRET을 설정해 주세요." }, { status: 503 });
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
    !("password" in body) ||
    typeof body.password !== "string" ||
    body.password.length > 256
  ) {
    return Response.json({ error: "비밀번호를 입력해 주세요." }, { status: 400 });
  }
  if (!verifyPassword(body.password)) {
    return Response.json({ error: "비밀번호가 올바르지 않습니다." }, { status: 401 });
  }

  const response = NextResponse.json({ authenticated: true });
  response.cookies.set(SESSION_COOKIE, createSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: sessionDurationSeconds,
  });
  return response;
}
