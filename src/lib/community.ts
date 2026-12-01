export const COMMUNITY_CATEGORIES = ["자유", "복무", "자기계발", "질문"] as const;
export type CommunityCategory = (typeof COMMUNITY_CATEGORIES)[number];

export type CommunityPost = {
  id: string;
  authorId: string;
  authorNickname: string;
  category: CommunityCategory;
  title: string;
  content: string;
  createdAt: string;
  commentCount: number;
};

export type CommunityComment = {
  id: string;
  postId: string;
  authorId: string;
  authorNickname: string;
  content: string;
  createdAt: string;
};

export function isCommunityCategory(value: unknown): value is CommunityCategory {
  return COMMUNITY_CATEGORIES.some((category) => category === value);
}
