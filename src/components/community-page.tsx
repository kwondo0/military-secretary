"use client";

import {
  ChevronDown,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  COMMUNITY_CATEGORIES,
  type CommunityCategory,
  type CommunityComment,
  type CommunityPost,
} from "@/lib/community";

type CommunityPageProps = {
  accountId: string;
  enabled: boolean;
};

async function getError(response: Response, fallback: string) {
  const result = await response.json() as { error?: string };
  return result.error || fallback;
}

async function fetchPosts() {
  const response = await fetch("/api/community/posts", { cache: "no-store" });
  if (!response.ok) throw new Error(await getError(response, "게시글을 불러오지 못했습니다."));
  const result = await response.json() as { posts?: CommunityPost[] };
  if (!Array.isArray(result.posts)) throw new Error("게시글 응답 형식이 올바르지 않습니다.");
  return result.posts;
}

function formatTime(value: string) {
  return new Date(value).toLocaleString("ko-KR", {
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function CommunityPage({ accountId, enabled }: CommunityPageProps) {
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [filter, setFilter] = useState<"전체" | CommunityCategory>("전체");
  const [loading, setLoading] = useState(true);
  const [submittingPost, setSubmittingPost] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [category, setCategory] = useState<CommunityCategory>("자유");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, CommunityComment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [loadingComments, setLoadingComments] = useState<string | null>(null);
  const [submittingComment, setSubmittingComment] = useState<string | null>(null);
  const [error, setError] = useState("");

  const refreshPosts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setPosts(await fetchPosts());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "게시글을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void fetchPosts()
      .then((loadedPosts) => {
        if (active) {
          setPosts(loadedPosts);
          setError("");
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "게시글을 불러오지 못했습니다.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [enabled]);

  const submitPost = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmittingPost(true);
    setError("");
    try {
      const response = await fetch("/api/community/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, title, content }),
      });
      if (!response.ok) throw new Error(await getError(response, "게시글을 저장하지 못했습니다."));
      const result = await response.json() as { post?: CommunityPost };
      if (!result.post) throw new Error("게시글 응답 형식이 올바르지 않습니다.");
      setPosts((current) => [result.post!, ...current].slice(0, 50));
      setTitle("");
      setContent("");
      setComposerOpen(false);
      setFilter("전체");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "게시글을 저장하지 못했습니다.");
    } finally {
      setSubmittingPost(false);
    }
  };

  const toggleComments = async (postId: string) => {
    if (expandedPostId === postId) {
      setExpandedPostId(null);
      return;
    }
    setExpandedPostId(postId);
    if (comments[postId]) return;

    setLoadingComments(postId);
    setError("");
    try {
      const response = await fetch(`/api/community/comments?postId=${encodeURIComponent(postId)}`, {
        cache: "no-store",
      });
      if (!response.ok) throw new Error(await getError(response, "댓글을 불러오지 못했습니다."));
      const result = await response.json() as { comments?: CommunityComment[] };
      if (!Array.isArray(result.comments)) throw new Error("댓글 응답 형식이 올바르지 않습니다.");
      setComments((current) => ({ ...current, [postId]: result.comments! }));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "댓글을 불러오지 못했습니다.");
    } finally {
      setLoadingComments(null);
    }
  };

  const submitComment = async (event: FormEvent<HTMLFormElement>, postId: string) => {
    event.preventDefault();
    const comment = (commentDrafts[postId] || "").trim();
    if (!comment) return;

    setSubmittingComment(postId);
    setError("");
    try {
      const response = await fetch("/api/community/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId, content: comment }),
      });
      if (!response.ok) throw new Error(await getError(response, "댓글을 저장하지 못했습니다."));
      const result = await response.json() as { comment?: CommunityComment };
      if (!result.comment) throw new Error("댓글 응답 형식이 올바르지 않습니다.");
      setComments((current) => ({
        ...current,
        [postId]: [...(current[postId] || []), result.comment!],
      }));
      setPosts((current) => current.map((post) =>
        post.id === postId ? { ...post, commentCount: post.commentCount + 1 } : post,
      ));
      setCommentDrafts((current) => ({ ...current, [postId]: "" }));
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "댓글을 저장하지 못했습니다.");
    } finally {
      setSubmittingComment(null);
    }
  };

  const deletePost = async (postId: string) => {
    if (!window.confirm("이 게시글과 댓글을 삭제할까요?")) return;
    setError("");
    try {
      const response = await fetch("/api/community/posts", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId }),
      });
      if (!response.ok) throw new Error(await getError(response, "게시글을 삭제하지 못했습니다."));
      setPosts((current) => current.filter((post) => post.id !== postId));
      setComments((current) => {
        const next = { ...current };
        delete next[postId];
        return next;
      });
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "게시글을 삭제하지 못했습니다.");
    }
  };

  const deleteComment = async (postId: string, commentId: string) => {
    setError("");
    try {
      const response = await fetch("/api/community/comments", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ commentId }),
      });
      if (!response.ok) throw new Error(await getError(response, "댓글을 삭제하지 못했습니다."));
      setComments((current) => ({
        ...current,
        [postId]: (current[postId] || []).filter((comment) => comment.id !== commentId),
      }));
      setPosts((current) => current.map((post) =>
        post.id === postId ? { ...post, commentCount: Math.max(0, post.commentCount - 1) } : post,
      ));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "댓글을 삭제하지 못했습니다.");
    }
  };

  const filteredPosts = filter === "전체" ? posts : posts.filter((post) => post.category === filter);

  return (
    <>
      <div className="page-heading community-heading">
        <div>
          <div className="eyebrow">TOGETHER, DAY BY DAY</div>
          <h1>우리들의 이야기</h1>
          <p>군 생활과 일상에 대해 서로 이야기하고 응원해요.</p>
        </div>
        <button className="button button-primary" onClick={() => setComposerOpen((open) => !open)}>
          <Plus size={16} /> 글쓰기
        </button>
      </div>

      <div className="community-welcome">
        <span className="community-welcome-icon"><Users size={20} /></span>
        <div>
          <strong>혼자 고민하지 말고 함께 나눠요</strong>
          <p>실명·연락처나 군사기밀, 부대 내부 정보는 게시하지 마세요.</p>
        </div>
      </div>

      {!enabled ? (
        <section className="panel community-state">
          <span className="empty-icon"><Users size={20} /></span>
          <h2>커뮤니티 계정이 필요해요</h2>
          <p>MongoDB와 계정 로그인을 설정하면 가입 후 다른 사람들과 대화할 수 있어요.</p>
        </section>
      ) : null}

      {enabled && error ? <div className="community-error" role="alert">{error}</div> : null}

      {enabled && composerOpen ? (
        <form className="panel community-composer" onSubmit={submitPost}>
          <div className="community-composer-heading">
            <div><span className="eyebrow">NEW POST</span><h2>이야기 나누기</h2></div>
            <button type="button" className="icon-button" aria-label="글쓰기 닫기" onClick={() => setComposerOpen(false)}>
              <ChevronDown size={17} />
            </button>
          </div>
          <div className="community-form-row">
            <label className="form-field">
              <span>분류</span>
              <select value={category} onChange={(event) => setCategory(event.target.value as CommunityCategory)}>
                {COMMUNITY_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="form-field community-title-field">
              <span>제목</span>
              <input maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="어떤 이야기를 나누고 싶나요?" required />
            </label>
          </div>
          <label className="form-field">
            <span>내용</span>
            <textarea maxLength={3000} rows={5} value={content} onChange={(event) => setContent(event.target.value)} placeholder="서로를 존중하며 편하게 이야기해 주세요." required />
          </label>
          <div className="community-composer-footer">
            <span>{content.length}/3,000</span>
            <button className="button button-primary" disabled={submittingPost}>
              <Send size={14} /> {submittingPost ? "등록 중..." : "게시글 등록"}
            </button>
          </div>
        </form>
      ) : null}

      {enabled ? <section className="panel community-feed">
        <div className="community-toolbar">
          <div className="filter-tabs">
            {(["전체", ...COMMUNITY_CATEGORIES] as const).map((item) => (
              <button className={filter === item ? "active" : ""} key={item} onClick={() => setFilter(item)}>{item}</button>
            ))}
          </div>
          <button className="community-refresh" onClick={() => void refreshPosts()} disabled={loading} aria-label="게시글 새로고침">
            <RefreshCw size={15} /> 새로고침
          </button>
        </div>

        {loading ? (
          <div className="community-state">게시글을 불러오고 있어요...</div>
        ) : filteredPosts.length ? (
          <div className="community-post-list">
            {filteredPosts.map((post) => (
              <article className="community-post" key={post.id}>
                <div className="community-post-top">
                  <span className={`community-category category-${post.category}`}>{post.category}</span>
                  <span>{formatTime(post.createdAt)}</span>
                  {post.authorId === accountId ? (
                    <button className="row-delete" aria-label="게시글 삭제" onClick={() => void deletePost(post.id)}>
                      <Trash2 size={15} />
                    </button>
                  ) : null}
                </div>
                <h2>{post.title}</h2>
                <p className="community-post-content">{post.content}</p>
                <div className="community-post-footer">
                  <span className="community-author"><span className="avatar">{post.authorNickname.slice(0, 1)}</span>{post.authorNickname}</span>
                  <button className="community-comment-toggle" onClick={() => void toggleComments(post.id)} aria-expanded={expandedPostId === post.id}>
                    <MessageCircle size={15} /> 댓글 {post.commentCount}
                  </button>
                </div>

                {expandedPostId === post.id ? (
                  <div className="community-comments">
                    {loadingComments === post.id ? <p className="community-comment-state">댓글을 불러오고 있어요...</p> : null}
                    {(comments[post.id] || []).map((comment) => (
                      <div className="community-comment" key={comment.id}>
                        <div className="community-comment-body">
                          <strong>{comment.authorNickname}</strong>
                          <p>{comment.content}</p>
                          <time>{formatTime(comment.createdAt)}</time>
                        </div>
                        {comment.authorId === accountId ? (
                          <button className="row-delete" aria-label="댓글 삭제" onClick={() => void deleteComment(post.id, comment.id)}>
                            <Trash2 size={14} />
                          </button>
                        ) : null}
                      </div>
                    ))}
                    <form className="community-reply-form" onSubmit={(event) => void submitComment(event, post.id)}>
                      <input
                        maxLength={1000}
                        value={commentDrafts[post.id] || ""}
                        onChange={(event) => setCommentDrafts((current) => ({ ...current, [post.id]: event.target.value }))}
                        placeholder="댓글을 남겨 보세요"
                        aria-label="댓글 내용"
                        required
                      />
                      <button className="button button-primary" disabled={submittingComment === post.id}>
                        <Send size={14} /> 등록
                      </button>
                    </form>
                    {(comments[post.id]?.length || 0) >= 100 ? (
                      <p className="community-comment-state">최근 댓글 100개만 표시합니다.</p>
                    ) : null}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <div className="community-state">
            <span className="empty-icon"><MessageCircle size={20} /></span>
            <h2>{filter === "전체" ? "아직 올라온 이야기가 없어요" : `${filter} 게시글이 없어요`}</h2>
            <p>첫 번째 이야기를 나누고 다른 사람들과 대화를 시작해 보세요.</p>
            <button className="button button-primary" onClick={() => setComposerOpen(true)}><Plus size={15} /> 첫 게시글 쓰기</button>
          </div>
        )}
      </section> : null}

      <div className="inline-tip community-safety"><ShieldAlert size={16} /> 안전한 커뮤니티를 위해 개인정보와 군 관련 민감 정보를 작성하지 마세요.</div>
    </>
  );
}
