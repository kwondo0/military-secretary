import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  ensureAccountIndexes,
  getAccountsCollection,
  hashPassword,
  isValidNickname,
  isValidPassword,
  normalizeNickname,
  toPublicAccount,
  type Account,
} from "@/lib/accounts";
import {
  createSessionToken,
  isSameOriginRequest,
  SESSION_COOKIE,
  sessionDurationSeconds,
  verifyLegacyPassword,
} from "@/lib/auth";
import { getMongoDatabase, isMongoConfigured } from "@/lib/mongodb";
import { EMPTY_WORKSPACE, parseWorkspace, type WorkspaceData } from "@/lib/workspace";

type MongoWorkspace = {
  _id: string;
  data: WorkspaceData;
  createdAt?: Date;
  updatedAt?: Date;
};

function isDuplicateKeyError(error: unknown) {
  return Boolean(
    error &&
    typeof error === "object" &&
    "code" in error &&
    error.code === 11000,
  );
}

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
  if (Number(request.headers.get("content-length") || 0) > 1_000_000) {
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
    ("legacyPassword" in body && typeof body.legacyPassword !== "string")
  ) {
    return Response.json({ error: "가입 정보를 확인해 주세요." }, { status: 400 });
  }

  const nickname = body.nickname.trim();
  const nicknameKey = normalizeNickname(nickname);
  if (!isValidNickname(nickname)) {
    return Response.json({ error: "닉네임은 한글·영문·숫자·밑줄·하이픈으로 2~20자 입력해 주세요." }, { status: 400 });
  }
  if (!isValidPassword(body.password)) {
    return Response.json({ error: "비밀번호는 10자 이상 128자 이하로 입력해 주세요." }, { status: 400 });
  }

  const legacyPassword =
    "legacyPassword" in body && typeof body.legacyPassword === "string"
      ? body.legacyPassword
      : "";
  const browserWorkspace =
    "workspaceData" in body ? parseWorkspace(body.workspaceData) : null;
  if (
    ("workspaceData" in body && !browserWorkspace) ||
    (legacyPassword && "workspaceData" in body)
  ) {
    return Response.json({ error: "가져올 기존 기록을 확인해 주세요." }, { status: 400 });
  }
  if (legacyPassword && !verifyLegacyPassword(legacyPassword)) {
    return Response.json({ error: "기존 앱 비밀번호가 올바르지 않습니다." }, { status: 401 });
  }

  let database;
  try {
    database = await getMongoDatabase();
    await ensureAccountIndexes(database);
  } catch (error) {
    console.error("Account registration database setup failed:", error);
    return Response.json({ error: "계정을 만들지 못했습니다. MongoDB 설정을 확인해 주세요." }, { status: 503 });
  }

  const accounts = getAccountsCollection(database);
  const userId = randomUUID();
  const account: Account = {
    _id: userId,
    nickname,
    nicknameKey,
    passwordHash: await hashPassword(body.password),
    createdAt: new Date(),
  };
  const workspaces = database.collection<MongoWorkspace>("workspaces");
  let workspaceData: WorkspaceData = browserWorkspace ?? EMPTY_WORKSPACE;

  try {
    if (legacyPassword) {
      const legacyWorkspace = await workspaces.findOne({ _id: "personal" });
      if (legacyWorkspace) {
        const parsed = parseWorkspace(legacyWorkspace.data);
        if (!parsed) {
          return Response.json({ error: "기존 개인 데이터 형식이 올바르지 않아 계정을 만들 수 없습니다." }, { status: 500 });
        }
        workspaceData = parsed;
      }
    }

    await accounts.insertOne(account);
    try {
      const now = new Date();
      await workspaces.insertOne({
        _id: userId,
        data: workspaceData,
        createdAt: now,
        updatedAt: now,
      });
    } catch (error) {
      await accounts.deleteOne({ _id: userId });
      throw error;
    }

    const response = NextResponse.json(
      { authenticated: true, user: toPublicAccount(account) },
      { status: 201 },
    );
    response.cookies.set(SESSION_COOKIE, createSessionToken(userId), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: sessionDurationSeconds,
    });
    return response;
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return Response.json({ error: "이미 사용 중인 닉네임입니다." }, { status: 409 });
    }
    console.error("Account registration failed:", error);
    return Response.json({ error: "계정을 만들지 못했습니다. 잠시 후 다시 시도해 주세요." }, { status: 503 });
  }
}
