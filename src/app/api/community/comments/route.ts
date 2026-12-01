import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { getSessionUserId, isSameOriginRequest } from "@/lib/auth";
import { getMongoDatabase } from "@/lib/mongodb";

type PostDocument = {
  _id: string;
};

type CommentDocument = {
  _id: string;
  postId: string;
  authorId: string;
  authorNickname: string;
  content: string;
  createdAt: Date;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export async function GET(request: NextRequest) {
  const userId = getSessionUserId(request);
  if (!userId) return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const postId = new URL(request.url).searchParams.get("postId");
  if (!postId || !/^[\da-f-]{36}$/i.test(postId)) {
    return Response.json({ error: "게시글을 확인해 주세요." }, { status: 400 });
  }

  try {
    const database = await getMongoDatabase();
    const post = await database.collection<PostDocument>("community_posts").findOne({ _id: postId });
    if (!post) return Response.json({ error: "게시글을 찾을 수 없습니다." }, { status: 404 });

    const comments = await database
      .collection<CommentDocument>("community_comments")
      .find({ postId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(100)
      .toArray();
    return Response.json({
      comments: comments.reverse().map((comment) => ({
        id: comment._id,
        postId: comment.postId,
        authorId: comment.authorId,
        authorNickname: comment.authorNickname,
        content: comment.content,
        createdAt: comment.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error("Community comments read failed:", error);
    return Response.json({ error: "댓글을 불러오지 못했습니다." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const userId = getSessionUserId(request);
  if (!userId) return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "잘못된 요청입니다." }, { status: 403 });
  }
  if (Number(request.headers.get("content-length") || 0) > 8_000) {
    return Response.json({ error: "요청 데이터가 너무 큽니다." }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
  if (!isRecord(body) || typeof body.postId !== "string" || !/^[\da-f-]{36}$/i.test(body.postId)) {
    return Response.json({ error: "게시글을 확인해 주세요." }, { status: 400 });
  }
  const content = typeof body.content === "string" ? body.content.trim() : "";
  if (!content || content.length > 1000) {
    return Response.json({ error: "댓글은 1자 이상 1,000자 이하로 입력해 주세요." }, { status: 400 });
  }

  try {
    const database = await getMongoDatabase();
    const [post, account] = await Promise.all([
      database.collection<PostDocument>("community_posts").findOne({ _id: body.postId }),
      database.collection<{ _id: string; nickname: string }>("accounts").findOne({ _id: userId }),
    ]);
    if (!post) return Response.json({ error: "게시글을 찾을 수 없습니다." }, { status: 404 });
    if (!account) return Response.json({ error: "계정을 확인하지 못했습니다." }, { status: 401 });

    const comment: CommentDocument = {
      _id: randomUUID(),
      postId: body.postId,
      authorId: account._id,
      authorNickname: account.nickname,
      content,
      createdAt: new Date(),
    };
    await database.collection<CommentDocument>("community_comments").insertOne(comment);
    return Response.json({
      comment: {
        id: comment._id,
        postId: comment.postId,
        authorId: comment.authorId,
        authorNickname: comment.authorNickname,
        content: comment.content,
        createdAt: comment.createdAt.toISOString(),
      },
    }, { status: 201 });
  } catch (error) {
    console.error("Community comment creation failed:", error);
    return Response.json({ error: "댓글을 저장하지 못했습니다." }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest) {
  const userId = getSessionUserId(request);
  if (!userId) return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "잘못된 요청입니다." }, { status: 403 });
  }
  if (Number(request.headers.get("content-length") || 0) > 2_000) {
    return Response.json({ error: "요청 데이터가 너무 큽니다." }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    typeof body.commentId !== "string" ||
    !/^[\da-f-]{36}$/i.test(body.commentId)
  ) {
    return Response.json({ error: "댓글을 확인해 주세요." }, { status: 400 });
  }

  try {
    const result = await (await getMongoDatabase())
      .collection<CommentDocument>("community_comments")
      .deleteOne({ _id: body.commentId, authorId: userId });
    if (!result.deletedCount) {
      return Response.json({ error: "댓글이 없거나 삭제 권한이 없습니다." }, { status: 404 });
    }
    return Response.json({ deleted: true });
  } catch (error) {
    console.error("Community comment deletion failed:", error);
    return Response.json({ error: "댓글을 삭제하지 못했습니다." }, { status: 503 });
  }
}
