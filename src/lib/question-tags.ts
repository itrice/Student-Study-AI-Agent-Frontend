import { api } from "./api";

export type QuestionSubject = "math" | "chinese" | "english";

export interface TagSummary {
  name: string;
  questionCount: number;
  lastUsedAt?: string | null;
}

export interface TagList {
  total: number;
  tags: TagSummary[];
}

export const MAX_QUESTION_TAGS = 10;
export const MAX_TAG_LENGTH = 20;

/**
 * 与后端保持一致的轻量前端校验：
 * NFKC、去首尾空格、连续空白压成单个半角空格。
 * 仅用于即时提示，最终以服务端校验为准。
 */
export function normalizeTagName(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ");
}

export function validateTagName(value: string): string | null {
  if (/[\u0000-\u001f\u007f]/.test(value)) {
    return "标签不能包含换行或特殊字符";
  }
  const name = normalizeTagName(value);
  if (!name) return "标签不能为空";
  const length = Array.from(name).length;
  if (length > MAX_TAG_LENGTH) return `标签最多 ${MAX_TAG_LENGTH} 个字`;
  return null;
}

export function isDuplicateTag(tags: string[], candidate: string) {
  const normalized = normalizeTagName(candidate).toLowerCase();
  return tags.some((tag) => normalizeTagName(tag).toLowerCase() === normalized);
}

export function listQuestionTags(
  subject: QuestionSubject,
  query = "",
  limit = 20,
  signal?: AbortSignal
): Promise<TagList> {
  const params = new URLSearchParams();
  params.set("subject", subject);
  const trimmed = normalizeTagName(query);
  if (trimmed) params.set("query", trimmed);
  params.set("limit", String(limit));
  return api<TagList>(`/question-tags?${params.toString()}`, { signal });
}

export function setQuestionTags<T>(id: number, tags: string[]): Promise<T> {
  return api<T>(`/questions/${id}/tags`, {
    method: "PUT",
    body: JSON.stringify({ tags })
  });
}
