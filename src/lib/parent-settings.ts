import { api } from "./api";
import type {
  Semester,
  VocabularyBook,
  VocabularyBooksResponse,
  VocabularySettings
} from "./english-settings";

export type ParentSubject = "chinese" | "english";

export interface SubjectTrainingPlan {
  subject: "chinese" | "english";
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
  activeReviewCount: number;
  masteredReviewCount: number;
}

export async function getSubjectTextbooks(
  subject: ParentSubject
): Promise<VocabularyBooksResponse> {
  return api<VocabularyBooksResponse>(
    `/vocab/textbooks?subject=${encodeURIComponent(subject)}`
  );
}

export async function getVocabSettings(): Promise<VocabularySettings> {
  return api<VocabularySettings>("/vocab/settings");
}

export async function saveVocabTextbook(
  subject: ParentSubject,
  textbookId: number
): Promise<VocabularySettings> {
  const key = subject === "chinese" ? "chineseTextbookId" : "englishTextbookId";
  return api<VocabularySettings>("/vocab/settings", {
    method: "PUT",
    body: JSON.stringify({ [key]: textbookId })
  });
}

export async function getSubjectTrainingPlan(
  subject: ParentSubject,
  textbookId: number
): Promise<SubjectTrainingPlan> {
  return api<SubjectTrainingPlan>(
    `/vocab/training-plan?subject=${encodeURIComponent(subject)}&textbookId=${textbookId}`
  );
}

export async function saveSubjectTrainingPlan(
  subject: ParentSubject,
  textbookId: number,
  durationDays: number
): Promise<SubjectTrainingPlan> {
  return api<SubjectTrainingPlan>("/vocab/training-plan", {
    method: "PUT",
    body: JSON.stringify({ subject, textbookId, durationDays })
  });
}

export function semesterText(semester: Semester | null): string {
  if (semester === "upper") return "上册";
  if (semester === "lower") return "下册";
  if (semester === "full") return "全册";
  return "学期未标注";
}

export function bookMeta(book: VocabularyBook): string {
  const grade = book.grade ? `${book.grade} 年级` : "年级未标注";
  return `${grade} · ${semesterText(book.semester)}`;
}

export interface CurriculumTextbook {
  id: number;
  textbookKey: string;
  editionKey: string;
  publisher: string;
  edition: string;
  grade: number;
  semester: Semester;
  subject: string;
  displayName: string;
  selectable: boolean;
  reviewStatus: string;
  sourceKey?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CurriculumResponse {
  student: { id: number; name: string; grade: number; textbookId: number | null };
  currentTextbook: CurriculumTextbook | null;
  textbooks: CurriculumTextbook[];
  mappingVersion: string;
}

export interface SwitchMapping {
  id: number;
  targetPointId: number;
  targetPointName: string;
  targetUnitTitle: string;
  status: string;
  requiresConfirmation: boolean;
  confidence: number;
  note?: string;
}

export interface SwitchMappingRow {
  sourcePointId: number;
  sourcePointName: string;
  status: string;
  requiresConfirmation: boolean;
  mappings: SwitchMapping[];
}

export interface SwitchTargetPoint {
  id: number;
  name: string;
  unitTitle: string;
  unitNo: number;
}

export interface SwitchItem {
  mistakeId: number;
  question: string;
  hasAttachments: boolean;
  beforeKnowledgePoint: string;
  mappingStatus: string;
  resolutionMode: string;
  requiresConfirmation: boolean;
  conflict: boolean;
  unmapped: boolean;
  resolutionKey: string;
  candidateTargetPointIds: number[];
  targetPointId: number | null;
  targetKnowledgePoint: string | null;
  targetUnit: string | null;
  note?: string;
}

export interface SwitchSummary {
  totalMistakes: number;
  affectedMistakes: number;
  autoMapped: number;
  restored: number;
  needsConfirmation: number;
  unmapped: number;
  conflicts: number;
  manualSelections: number;
  newPoints: number;
}

export interface SwitchPreview {
  previewToken: string;
  alreadyCurrent: boolean;
  mappingVersion: string;
  fromTextbook: CurriculumTextbook;
  targetTextbook: CurriculumTextbook;
  mappingTable: SwitchMappingRow[];
  targetPoints: SwitchTargetPoint[];
  newTargetPoints: SwitchTargetPoint[];
  items: SwitchItem[];
  summary: SwitchSummary;
}

export interface SwitchExecuteResult {
  idempotentReplay?: boolean;
  alreadyCurrent?: boolean;
  affected?: number;
  student?: { id: number; name: string; grade: number };
  textbook?: CurriculumTextbook;
}

export async function getCurriculum(): Promise<CurriculumResponse> {
  return api<CurriculumResponse>("/curriculum");
}

export async function previewCurriculumSwitch(
  targetTextbookId: number
): Promise<SwitchPreview> {
  return api<SwitchPreview>("/curriculum/switch/preview", {
    method: "POST",
    body: JSON.stringify({ targetTextbookId })
  });
}

export async function executeCurriculumSwitch(input: {
  targetTextbookId: number;
  previewToken: string;
  mappingChoices: Record<string, number | "unmapped">;
  confirmUnmapped: boolean;
  idempotencyKey: string;
}): Promise<SwitchExecuteResult> {
  return api<SwitchExecuteResult>("/curriculum/switch/execute", {
    method: "POST",
    headers: { "Idempotency-Key": input.idempotencyKey },
    body: JSON.stringify({
      targetTextbookId: input.targetTextbookId,
      previewToken: input.previewToken,
      mappingChoices: input.mappingChoices,
      confirmUnmapped: input.confirmUnmapped,
      actor: "家长",
      confirmer: "家长"
    })
  });
}

export function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `switch-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function needsManualResolution(item: SwitchItem): boolean {
  return (
    item.requiresConfirmation ||
    item.conflict ||
    item.unmapped ||
    item.mappingStatus === "split"
  );
}
