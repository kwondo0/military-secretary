import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { getSessionUserId, isSameOriginRequest } from "@/lib/auth";
import { getMongoDatabase } from "@/lib/mongodb";
import { isCommunityCategory, type CommunityCategory } from "@/lib/community";

type PostDocument = {
  _id: string;
  authorId: string;
  authorNickname: string;
  category: CommunityCategory;
  title: string;
  content: string;
  createdAt: Date;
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

  try {
    const database = await getMongoDatabase();
    const posts = await database
      .collection<PostDocument>("community_posts")
      .find({})
      .sort({ createdAt: -1, _id: -1 })
      .limit(50)
      .toArray();
    const postIds = posts.map((post) => post._id);
    const commentCounts = postIds.length
      ? await database
          .collection<CommentDocument>("community_comments")
          .aggregate<{ _id: string; count: number }>([
            { $match: { postId: { $in: postIds } } },
            { $group: { _id: "$postId", count: { $sum: 1 } } },
          ])
          .toArray()
      : [];
    const counts = new Map(commentCounts.map((item) => [item._id, item.count]));

    return Response.json({
      posts: posts.map((post) => ({
        id: post._id,
        authorId: post.authorId,
        authorNickname: post.authorNickname,
        category: post.category,
        title: post.title,
        content: post.content,
        createdAt: post.createdAt.toISOString(),
        commentCount: counts.get(post._id) ?? 0,
      })),
    });
  } catch (error) {
    console.error("Community posts read failed:", error);
    return Response.json({ error: "게시글을 불러오지 못했습니다." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const userId = getSessionUserId(request);
  if (!userId) return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "잘못된 요청입니다." }, { status: 403 });
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 16_000) {
    return Response.json({ error: "게시글이 너무 큽니다." }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
  if (!isRecord(body)) {
    return Response.json({ error: "게시글 내용을 확인해 주세요." }, { status: 400 });
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const content = typeof body.content === "string" ? body.content.trim() : "";
  if (!isCommunityCategory(body.category) || !title || title.length > 80 || !content || content.length > 3000) {
    return Response.json({ error: "분류, 제목(80자 이내), 내용(3,000자 이내)을 확인해 주세요." }, { status: 400 });
  }

  try {
    const database = await getMongoDatabase();
    const account = await database
      .collection<{ _id: string; nickname: string }>("accounts")
      .findOne({ _id: userId });
    if (!account) return Response.json({ error: "계정을 확인하지 못했습니다." }, { status: 401 });

    const post: PostDocument = {
      _id: randomUUID(),
      authorId: account._id,
      authorNickname: account.nickname,
      category: body.category,
      title,
      content,
      createdAt: new Date(),
    };
    await database.collection<PostDocument>("community_posts").insertOne(post);
    return Response.json({
      post: {
        id: post._id,
        authorId: post.authorId,
        authorNickname: post.authorNickname,
        category: post.category,
        title: post.title,
        content: post.content,
        createdAt: post.createdAt.toISOString(),
        commentCount: 0,
      },
    }, { status: 201 });
  } catch (error) {
    console.error("Community post creation failed:", error);
    return Response.json({ error: "게시글을 저장하지 못했습니다." }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest) {
  const userId = getSessionUserId(request);
  if (!userId) return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "잘못된 요청입니다." }, { status: 403 });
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

  try {
    const database = await getMongoDatabase();
    const result = await database
      .collection<PostDocument>("community_posts")
      .deleteOne({ _id: body.postId, authorId: userId });
    if (!result.deletedCount) {
      return Response.json({ error: "게시글이 없거나 삭제 권한이 없습니다." }, { status: 404 });
    }
    await database.collection<CommentDocument>("community_comments").deleteMany({ postId: body.postId });
    return Response.json({ deleted: true });
  } catch (error) {
    console.error("Community post deletion failed:", error);
    return Response.json({ error: "게시글을 삭제하지 못했습니다." }, { status: 503 });
  }
}
