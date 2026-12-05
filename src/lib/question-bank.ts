import { api, apiBase } from "./api";
import type { QuestionSubject } from "./question-tags";

export type { QuestionSubject };

export const QUESTION_SUBJECTS: Array<{
  value: QuestionSubject;
  label: string;
  shortLabel: string;
}> = [
  { value: "math", label: "数学", shortLabel: "数学" },
  { value: "chinese", label: "语文", shortLabel: "语文" },
  { value: "english", label: "英语", shortLabel: "英语" }
];

export type QuestionType =
  | "general"
  | "single_choice"
  | "multiple_choice"
  | "true_false"
  | "fill_blank"
  | "short_answer"
  | "proof"
  | "drawing"
  | "composite";

export const QUESTION_TYPES: Array<{ value: QuestionType; label: string }> = [
  { value: "general", label: "通用" },
  { value: "single_choice", label: "单选题" },
  { value: "multiple_choice", label: "多选题" },
  { value: "true_false", label: "判断题" },
  { value: "fill_blank", label: "填空题" },
  { value: "short_answer", label: "简答题" },
  { value: "proof", label: "证明题" },
  { value: "drawing", label: "作图题" },
  { value: "composite", label: "复合题" }
];

export type AnswerType = "auto" | "text" | "number" | "fraction" | "percent" | "ratio";

export const ANSWER_TYPES: Array<{ value: AnswerType; label: string }> = [
  { value: "auto", label: "自动判断" },
  { value: "text", label: "文字" },
  { value: "number", label: "数值" },
  { value: "fraction", label: "分数" },
  { value: "percent", label: "百分数" },
  { value: "ratio", label: "比" }
];

export const QUESTION_STATUS_LABELS: Record<string, string> = {
  new: "新题",
  practicing: "练习中",
  relearning: "重新学习",
  mastered: "已掌握"
};

export interface QuestionAttachment {
  id: number;
  kind: "question" | "part" | "draft" | "answer";
  mimeType: string;
  byteSize: number;
  width: number;
  height: number;
  url: string;
  displayUrl?: string;
  originalUrl?: string;
  hasCrop: boolean;
  crop?: {
    x: number;
    y: number;
    width: number;
    height: number;
    rotation: number;
    sourceWidth: number;
    sourceHeight: number;
    updatedAt?: string;
  } | null;
  createdAt: string;
}

export interface QuestionPart {
  id?: number;
  partNo?: number;
  label?: string;
  prompt: string;
  studentAnswer?: string;
  acceptedAnswers?: string[];
  answerType?: AnswerType;
  comparisonRule?: string;
  knowledgePoint?: string;
  suggestedAnswer?: string;
}

export interface QuestionRecord {
  id: number;
  subject: QuestionSubject;
  question: string;
  studentAnswer?: string;
  knowledgePoint?: string;
  questionType?: QuestionType;
  status: string;
  revision: number;
  parts?: QuestionPart[];
  attachments?: QuestionAttachment[];
  tags?: string[];
  categories?: string[];
  correctAnswer?: string;
  analysis?: string;
  hint?: string;
  methodSteps?: string[];
  commonErrors?: string[];
  diagnosis?: string;
  errorType?: string;
  dueAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface QuestionList {
  total: number;
  questions: QuestionRecord[];
}

export interface EditableMistake extends QuestionRecord {
  correctAnswer?: string;
  analysis?: string;
  errorType?: string;
}

export interface CreateMistakePayload {
  subject: QuestionSubject;
  questionType?: QuestionType;
  question: string;
  studentAnswer?: string;
  correctAnswer?: string;
  analysis?: string;
  knowledgePoint?: string;
  errorType?: string;
  attachmentIds?: number[];
  parts?: QuestionPartInput[];
}

export interface QuestionPartInput {
  partNo?: number;
  label?: string;
  prompt: string;
  studentAnswer: string;
  acceptedAnswers: string[];
  answerType: AnswerType;
}

export interface UpdateMistakePayload {
  subject?: QuestionSubject;
  questionType?: QuestionType;
  question?: string;
  studentAnswer?: string;
  correctAnswer?: string;
  analysis?: string;
  knowledgePoint?: string;
  errorType?: string;
  attachmentIds?: number[];
  parts?: QuestionPartInput[];
}

export interface UpdateMistakeResult {
  mistakeId: number;
  revision: number;
  changedFields: string[];
  learningReset: boolean;
  revisionBefore?: number;
  revisionAfter?: number;
  mistake: QuestionRecord;
}

export interface EditSession {
  token: string;
  expiresAt: string;
}

export function subjectLabel(subject: QuestionSubject) {
  return QUESTION_SUBJECTS.find((item) => item.value === subject)?.label || subject;
}

export function isSubject(value: string): value is QuestionSubject {
  return QUESTION_SUBJECTS.some((item) => item.value === value);
}

export async function listQuestions(
  subject: QuestionSubject,
  options: {
    category?: "all" | "mistake" | "normal";
    tag?: string;
    signal?: AbortSignal;
  } = {}
): Promise<QuestionList> {
  const params = new URLSearchParams();
  params.set("subject", subject);
  if (options.category && options.category !== "all") {
    params.set("category", options.category);
  }
  if (options.tag) params.set("tag", options.tag);
  return api<QuestionList>(`/questions?${params.toString()}`, {
    signal: options.signal
  });
}

export function getQuestion(id: number): Promise<QuestionRecord> {
  return api<QuestionRecord>(`/questions/${id}`);
}

export function createMistake(
  payload: CreateMistakePayload
): Promise<QuestionRecord> {
  return api<QuestionRecord>("/mistakes", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function requestEditSession(id: number): Promise<EditSession> {
  return api<EditSession>(`/mistakes/${id}/edit-session`, {
    method: "POST",
    body: JSON.stringify({ confirmed: true, context: "mistake-library" })
  });
}

export function getEditableMistake(
  id: number,
  token: string
): Promise<EditableMistake> {
  return api<EditableMistake>(`/mistakes/${id}/edit`, {
    headers: { "X-Edit-Session": token }
  });
}

export function updateMistake(
  id: number,
  payload: UpdateMistakePayload,
  idempotencyKey: string
): Promise<UpdateMistakeResult> {
  return api<UpdateMistakeResult>(`/mistakes/${id}`, {
    method: "PATCH",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(payload)
  });
}

export function deleteMistake(id: number): Promise<{ deleted: true }> {
  return api<{ deleted: true }>(`/mistakes/${id}`, { method: "DELETE" });
}

export function createIdempotencyKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `qb-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

async function readFailure(response: Response) {
  const payload = await response.json().catch(() => ({}));
  const error = new Error(
    typeof payload.error === "string" ? payload.error : "请求失败，请稍后重试"
  ) as Error & { status?: number; code?: string };
  error.status = response.status;
  error.code = typeof payload.code === "string" ? payload.code : undefined;
  return error;
}

export async function uploadQuestionImage(
  file: File,
  kind: "question" | "part" | "answer" | "draft" = "question"
): Promise<QuestionAttachment> {
  const response = await fetch(
    `${apiBase}/attachments?kind=${encodeURIComponent(kind)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": file.type,
        "X-Original-Name": encodeURIComponent(file.name || "question-image")
      },
      body: file
    }
  );
  if (!response.ok) throw await readFailure(response);
  return (await response.json()) as QuestionAttachment;
}

export function deleteAttachment(id: number): Promise<{ deleted: true }> {
  return api<{ deleted: true }>(`/attachments/${id}`, { method: "DELETE" });
}

export interface CropMeta {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: 0 | 90 | 180 | 270;
  sourceWidth: number;
  sourceHeight: number;
}

export async function saveAttachmentCrop(
  id: number,
  blob: Blob,
  meta: CropMeta
): Promise<QuestionAttachment> {
  const response = await fetch(`${apiBase}/attachments/${id}/crop`, {
    method: "POST",
    headers: {
      "Content-Type": "image/png",
      "X-Crop-X": String(meta.x),
      "X-Crop-Y": String(meta.y),
      "X-Crop-Width": String(meta.width),
      "X-Crop-Height": String(meta.height),
      "X-Crop-Rotation": String(meta.rotation),
      "X-Crop-Source-Width": String(meta.sourceWidth),
      "X-Crop-Source-Height": String(meta.sourceHeight)
    },
    body: blob
  });
  if (!response.ok) throw await readFailure(response);
  return (await response.json()) as QuestionAttachment;
}

export function resetAttachmentCrop(id: number): Promise<QuestionAttachment> {
  return api<QuestionAttachment>(`/attachments/${id}/crop`, { method: "DELETE" });
}

/* ---------- OCR / 扫描 ---------- */

export interface ScanRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OcrBlock {
  id: string;
  order?: number;
  text: string;
  bbox: [number, number, number, number];
  confidence: number | null;
  region: ScanRegion;
}

export interface OcrQuestion {
  id: string;
  questionNo: number;
  text: string;
  confidence: number | null;
  region: ScanRegion;
  pendingReasons: string[];
  sourceBlockIds: string[];
}

export interface OcrResult {
  subject: QuestionSubject;
  provider: string;
  engine: string;
  model: string;
  version: string;
  width: number;
  height: number;
  processingTimeMs?: number | null;
  blocks: OcrBlock[];
  questions?: OcrQuestion[];
}

export interface ScanImage {
  id?: number;
  attachmentId: number;
  role?: string;
  position?: number;
  mimeType?: string;
  byteSize?: number;
  width?: number;
  height?: number;
  url: string;
}

export interface ScanPart {
  partNo: number;
  label: string;
  prompt: string;
  studentAnswer: string;
  suggestedAnswer: string;
  answerType: AnswerType;
  confidence: number | null;
  pendingReasons: string[];
  answerSource: "system_suggested" | "user_confirmed";
}

export interface ScanCandidate {
  id: number;
  candidateNo: number;
  status: "ready" | "failed" | "excluded";
  completenessStatus: "complete" | "incomplete" | "unknown";
  suspectedWrong: boolean;
  answerPending: boolean;
  selected: boolean;
  manuallySelected: boolean;
  text: string;
  questionNo: number;
  analysisStage: "discovered" | "analyzed";
  questionType: QuestionType;
  options: Array<{
    position: number;
    label: string;
    text: string;
    sourceBlockIds?: string[];
    pendingReasons?: string[];
  }>;
  studentAnswer: string;
  suggestedAnswer: string;
  parts: ScanPart[];
  pendingReasons: string[];
  sourceBlocks: Array<Record<string, unknown>>;
  confidence: number | null;
  region: ScanRegion;
  recognitionError?: string;
  imageUrl: string;
  importedQuestionId: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface QuestionScan {
  id: number;
  subject: QuestionSubject;
  status: "ready" | "failed" | "expired";
  expired?: boolean;
  scanMode: "single" | "multi";
  analysisStage: "empty" | "discovered" | "partially_analyzed" | "analyzed";
  errorMessage?: string;
  candidateCount: number;
  selectedCount: number;
  analyzedCount: number;
  selectedDiscoveredCount: number;
  incompleteSelectedCount: number;
  images: ScanImage[];
  candidates: ScanCandidate[];
  canAnalyze: boolean;
  canImport: boolean;
  importStage: "ready";
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}

export interface ConfirmScanPayload {
  subject: QuestionSubject;
  scanMode: "single" | "multi";
  selections: Array<{
    groupId: string;
    questionNo: number;
    sourceBlockIds: string[];
    region: ScanRegion;
  }>;
  ocr: OcrResult;
}

export interface ConfirmScanResult {
  scan: QuestionScan;
  analyzedCount: number;
  failedCount: number;
  cachedCount: number;
  reOcrCount: number;
  results: Array<{
    groupId: string;
    status: "analyzed" | "failed";
    source: string;
    error?: string;
  }>;
}

export function getOcrBoxes(id: number, subject: QuestionSubject): Promise<OcrResult> {
  return api<OcrResult>(`/attachments/${id}/ocr-boxes`, {
    method: "POST",
    body: JSON.stringify({ subject })
  });
}

export function confirmScanBoxes(
  id: number,
  payload: ConfirmScanPayload
): Promise<ConfirmScanResult> {
  return api<ConfirmScanResult>(`/attachments/${id}/ocr-boxes/confirm`, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getScan(id: number): Promise<QuestionScan> {
  return api<QuestionScan>(`/questions/scans/${id}`);
}

export function updateScanSelection(
  id: number,
  action:
    | "select_all"
    | "select_wrong"
    | "clear_all"
    | "select_candidate"
    | "unselect_candidate",
  candidateId?: number
): Promise<QuestionScan> {
  return api<QuestionScan>(`/questions/scans/${id}/selection`, {
    method: "POST",
    body: JSON.stringify({ action, candidateId })
  });
}

export function analyzeScan(
  id: number,
  candidateIds: number[]
): Promise<{
  scan: QuestionScan;
  analyzedCount: number;
  failedCount: number;
  results: Array<Record<string, unknown>>;
}> {
  return api(`/questions/scans/${id}/analyze`, {
    method: "POST",
    body: JSON.stringify({ candidateIds })
  });
}

export function updateScanCandidate(
  id: number,
  candidateId: number,
  patch: Record<string, unknown>
): Promise<QuestionScan> {
  return api<QuestionScan>(`/questions/scans/${id}/candidates/${candidateId}`, {
    method: "PATCH",
    body: JSON.stringify(patch)
  });
}

export function importScan(
  id: number,
  body: {
    candidateIds: number[];
    confirmIncomplete?: boolean;
    tags?: string[];
  }
): Promise<{
  scan: QuestionScan;
  successCount: number;
  failedCount: number;
  results: Array<{
    candidateId: number;
    status: "imported" | "already_imported" | "failed";
    questionId?: number;
    tags: string[];
    error?: string;
  }>;
}> {
  return api(`/questions/scans/${id}/import`, {
    method: "POST",
    body: JSON.stringify(body)
  });
}
