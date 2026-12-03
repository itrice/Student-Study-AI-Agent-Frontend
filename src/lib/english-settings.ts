export type VocabularyBookKind = "textbook" | "wordbook";
export type Semester = "full" | "upper" | "lower";

export interface VocabularyBook {
  id: number;
  name: string;
  kind: VocabularyBookKind;
  grade: number | null;
  semester: Semester | null;
}

export interface VocabularyBooksResponse {
  currentTextbookId: number | null;
  isDefault: boolean;
  textbooks: VocabularyBook[];
}

export interface VocabularySettings {
  dailyLimit: number;
  englishMode: "zh_to_en" | "en_to_zh";
  textbooks: {
    chinese: number | null;
    english: number | null;
  };
  updatedAt?: string;
}

export interface EnglishTrainingPlan {
  subject: "english";
  textbookId: number;
  textbookName: string;
  totalWords: number;
  remainingNewWords: number;
  durationDays: number | null;
  startedOn: string | null;
  targetDate: string | null;
  daysRemaining: number | null;
  recommendedDays: number;
  dailyLimit: number;
  todayNewCount: number;
  dueReviewCount: number;
  deferredReviewCount: number;
  activeReviewCount: number;
  masteredReviewCount: number;
}

export type ImportRowStatus = "imported" | "skipped" | "failed";

export interface ImportRow {
  line: number;
  status: ImportRowStatus;
  word: string;
  reason?: string;
}

export interface ImportResult {
  textbookId: number;
  textbookName: string;
  unitId: number;
  unitName: string;
  imported: number;
  skipped: number;
  failed: number;
  total: number;
  rows: ImportRow[];
}

export interface VocabularyWordbookDeleted {
  deleted: true;
  textbookId: number;
}

const SEMESTER_LABELS: Record<Semester, string> = {
  full: "全册",
  upper: "上册",
  lower: "下册"
};

export function semesterLabel(semester: Semester | null): string {
  return semester ? SEMESTER_LABELS[semester] : "";
}

export function vocabularyBookMeta(book: VocabularyBook): string {
  const kind = book.kind === "wordbook" ? "独立词书" : "教材";
  const grade = book.grade ? `${book.grade} 年级` : "";
  const semester = semesterLabel(book.semester);
  return [kind, grade, semester].filter(Boolean).join(" · ");
}

export function canManageWordbook(book: VocabularyBook): boolean {
  return book.kind === "wordbook";
}

export function parseTrainingDuration(
  value: string | number
): number | null {
  const normalized = String(value).trim();
  if (!/^\d+$/.test(normalized)) return null;
  const days = Number(normalized);
  return Number.isInteger(days) && days >= 1 && days <= 3650 ? days : null;
}

export function importStatusLabel(status: ImportRowStatus): string {
  if (status === "imported") return "已导入";
  if (status === "skipped") return "已跳过";
  return "失败";
}

export function importSummary(result: ImportResult): string {
  return `新增 ${result.imported} 条，跳过 ${result.skipped} 条，失败 ${result.failed} 条`;
}
