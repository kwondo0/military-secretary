import { NextRequest } from "next/server";
import { connection } from "next/server";
import { getSessionUserId, isSameOriginRequest } from "@/lib/auth";
import { getMongoDatabase } from "@/lib/mongodb";
import { parseWorkspace } from "@/lib/workspace";
import type { WorkspaceData } from "@/lib/workspace";

type MongoWorkspace = {
  _id: string;
  data: WorkspaceData;
  createdAt?: Date;
  updatedAt?: Date;
};

export async function GET(request: NextRequest) {
  await connection();
  const userId = getSessionUserId(request);
  if (!userId) {
    return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  try {
    const workspace = await (await getMongoDatabase())
      .collection<MongoWorkspace>("workspaces")
      .findOne({ _id: userId });
    const data = workspace ? parseWorkspace(workspace.data) : null;
    if (workspace && !data) {
      return Response.json({ error: "저장된 데이터 형식이 올바르지 않습니다." }, { status: 500 });
    }
    return Response.json({ data, empty: !workspace });
  } catch (error) {
    console.error("MongoDB workspace read failed:", error);
    return Response.json({ error: "MongoDB에서 데이터를 불러오지 못했습니다." }, { status: 503 });
  }
}

export async function PUT(request: NextRequest) {
  const userId = getSessionUserId(request);
  if (!userId) {
    return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "잘못된 요청입니다." }, { status: 403 });
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 1_000_000) {
    return Response.json({ error: "저장할 데이터가 너무 큽니다." }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "요청 데이터 형식이 올바르지 않습니다." }, { status: 400 });
  }
  const data = parseWorkspace(body);
  if (!data) {
    return Response.json({ error: "저장할 데이터의 형식이 올바르지 않습니다." }, { status: 400 });
  }

  try {
    await (await getMongoDatabase())
      .collection<MongoWorkspace>("workspaces")
      .updateOne(
        { _id: userId },
        { $set: { data, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
        { upsert: true },
      );
    return Response.json({ saved: true });
  } catch (error) {
    console.error("MongoDB workspace write failed:", error);
    return Response.json({ error: "MongoDB에 데이터를 저장하지 못했습니다." }, { status: 503 });
  }
}
