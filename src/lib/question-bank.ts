import { api, apiBase, apiDetailed } from "./api";
import type { QuestionSubject } from "./question-tags";
import {
  type CalculationLayout,
  type QuestionGroupType,
  type QuestionType
} from "./question-types";

export type { QuestionSubject };
export {
  CALCULATION_LAYOUTS,
  QUESTION_GROUP_TYPE_LABELS,
  QUESTION_TYPES,
  calculationLayoutLabel,
  groupQuestionRecords,
  isChoiceQuestion,
  normalizedCalculationLayout,
  questionTypeLabel,
  supportsCalculationLayout,
  type CalculationLayout,
  type GroupedQuestionRecord,
  type QuestionGroupBucket,
  type QuestionGroupType,
  type QuestionType
} from "./question-types";

export const QUESTION_SUBJECTS: Array<{
  value: QuestionSubject;
  label: string;
  shortLabel: string;
}> = [
  { value: "math", label: "数学", shortLabel: "数学" },
  { value: "chinese", label: "语文", shortLabel: "语文" },
  { value: "english", label: "英语", shortLabel: "英语" }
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

export interface QuestionOption {
  id?: number;
  partId?: number | null;
  position: number;
  label: string;
  text: string;
  imageAttachmentId?: number | null;
  isCorrect?: boolean;
  sourceBlockIds?: string[];
  pendingReasons?: string[];
}

export interface QuestionRecord {
  id: number;
  subject: QuestionSubject;
  question: string;
  studentAnswer?: string;
  knowledgePoint?: string;
  questionType?: QuestionType;
  calculationLayout?: CalculationLayout | null;
  options?: QuestionOption[];
  groupId?: number | null;
  groupPosition?: number | null;
  groupTitle?: string | null;
  groupType?: QuestionGroupType | null;
  completenessStatus?: "confirmed" | "incomplete" | "unknown";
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

export interface QuestionGroup {
  id: number;
  subject: QuestionSubject;
  title: string;
  groupType: QuestionGroupType;
  sourceAttachmentId?: number | null;
  questionCount: number;
  questions: QuestionRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface EditableMistake extends QuestionRecord {
  correctAnswer?: string;
  analysis?: string;
  errorType?: string;
}

export interface CreateMistakePayload {
  subject: QuestionSubject;
  questionType?: QuestionType;
  calculationLayout?: CalculationLayout | null;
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
  calculationLayout?: CalculationLayout | null;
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
    questionType?: QuestionType;
    grouped?: boolean;
    signal?: AbortSignal;
  } = {}
): Promise<QuestionList> {
  const params = new URLSearchParams();
  params.set("subject", subject);
  if (options.category && options.category !== "all") {
    params.set("category", options.category);
  }
  if (options.tag) params.set("tag", options.tag);
  if (options.questionType) params.set("questionType", options.questionType);
  if (options.grouped !== undefined) {
    params.set("grouped", String(options.grouped));
  }
  return api<QuestionList>(`/questions?${params.toString()}`, {
    signal: options.signal
  });
}

export function getQuestion(id: number): Promise<QuestionRecord> {
  return api<QuestionRecord>(`/questions/${id}`);
}

export function getQuestionGroup(id: number): Promise<QuestionGroup> {
  return api<QuestionGroup>(`/question-groups/${id}`);
}

export function createQuestionGroup(payload: {
  subject: QuestionSubject;
  title?: string;
  groupType?: QuestionGroupType;
  sourceAttachmentId?: number | null;
}): Promise<QuestionGroup> {
  return api<QuestionGroup>("/question-groups", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function updateQuestionGroup(
  id: number,
  payload: { title?: string; groupType?: QuestionGroupType }
): Promise<QuestionGroup> {
  return api<QuestionGroup>(`/question-groups/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
}

export function deleteQuestionGroup(id: number): Promise<{ deleted: true }> {
  return api<{ deleted: true }>(`/question-groups/${id}`, {
    method: "DELETE"
  });
}

export function addQuestionGroupItems(
  id: number,
  questionIds: number[]
): Promise<QuestionGroup> {
  return api<QuestionGroup>(`/question-groups/${id}/items`, {
    method: "POST",
    body: JSON.stringify({ questionIds })
  });
}

export function removeQuestionGroupItem(
  groupId: number,
  questionId: number
): Promise<{ removed: true }> {
  return api<{ removed: true }>(
    `/question-groups/${groupId}/items/${questionId}`,
    { method: "DELETE" }
  );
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
  writingType?: "printed" | "handwritten" | "mixed" | "unknown";
  writingTypeConfidence?: number | null;
  segments?: Array<Record<string, unknown>>;
  pageNo?: number;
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
  origin?: "printed" | "handwritten" | "model" | "user";
  suggestedAnswerOrigin?: "model" | "user";
  answerReviewStatus?: "pending" | "confirmed";
}

export interface ScanFailureTarget {
  level?: string;
  field?: string;
  partNo?: number;
  blockId?: string;
  region?: ScanRegion;
  [key: string]: unknown;
}

export interface ScanFailure {
  code: string;
  severity: "blocker" | "warning";
  retryable?: boolean;
  message: string;
  resolution?: string;
  target?: ScanFailureTarget;
  resolvedBy?: number | null;
  resolvedAt?: string | null;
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
  calculationLayout?: CalculationLayout | null;
  options: QuestionOption[];
  groupId?: number | null;
  groupPosition?: number | null;
  groupTitle?: string | null;
  groupType?: QuestionGroupType | null;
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
  analysisStatus?: "pending" | "running" | "succeeded" | "failed";
  reviewStatus?: "pending" | "confirmed" | "excluded";
  version?: number;
  pageNo?: number;
  failures?: ScanFailure[];
  unresolvedBlockerCount?: number;
  warningCount?: number;
  canConfirm?: boolean;
  canImport?: boolean;
  importedAt?: string | null;
  importBatchId?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ScanProgress {
  candidates?: number;
  stage?: string;
  ocr?: number;
  analyzed?: number;
  total?: number;
  percent?: number;
  updatedAt?: string;
  [key: string]: unknown;
}

export type ScanStatus =
  | "queued"
  | "processing"
  | "ready"
  | "partial"
  | "failed"
  | "cancelled"
  | "expired";

export type ScanStage =
  | "queued"
  | "ocr"
  | "grouping"
  | "question_analysis"
  | "evidence_validation"
  | "content_validation"
  | "complete";

export interface QuestionScan {
  id: number;
  subject: QuestionSubject;
  status: ScanStatus;
  stage?: ScanStage;
  expired?: boolean;
  scanMode: "single" | "multi";
  analysisStage: "empty" | "discovered" | "partially_analyzed" | "analyzed";
  errorMessage?: string;
  candidateCount: number;
  selectedCount: number;
  analyzedCount: number;
  selectedDiscoveredCount: number;
  incompleteSelectedCount: number;
  confirmedCount?: number;
  importableCount?: number;
  blockedCount?: number;
  progress?: ScanProgress;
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

export async function confirmScanBoxes(
  id: number,
  payload: ConfirmScanPayload
): Promise<{
  scan: QuestionScan | null;
  scanId: number | null;
  status: number;
  analyzedCount: number;
  failedCount: number;
}> {
  const result = await apiDetailed<ConfirmScanResult>(`/attachments/${id}/ocr-boxes/confirm`, {
    method: "POST",
    body: JSON.stringify(payload)
  });
  const normalized = await resolveScanResponse(result.data);
  return {
    scan: normalized.scan,
    scanId: normalized.scanId,
    status: result.status,
    analyzedCount: result.data?.analyzedCount ?? 0,
    failedCount: result.data?.failedCount ?? 0
  };
}

export function getScan(id: number): Promise<QuestionScan> {
  return api<QuestionScan>(`/questions/scans/${id}`);
}

/**
 * 创建扫描任务。服务端为异步：202 + { scanId, status, statusUrl }，
 * 默认使用 Idempotency-Key 防止重复建单。
 */
export async function createScan(
  body: {
    subject: QuestionSubject;
    attachmentIds: number[];
    scanMode?: "single" | "multi";
  },
  idempotencyKey: string = createIdempotencyKey()
): Promise<{ scanId: number; status: ScanStatus; statusUrl?: string; httpStatus: number }> {
  const result = await apiDetailed<{ scanId?: number; status?: ScanStatus; statusUrl?: string }>(
    "/questions/scans",
    {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(body)
    }
  );
  const scanId = result.data?.scanId;
  if (typeof scanId !== "number") {
    throw Object.assign(new Error("扫描任务创建失败：服务端没有返回 scanId。"), {
      code: "SCAN_ID_MISSING",
      status: result.status
    });
  }
  return {
    scanId,
    status: result.data?.status ?? "queued",
    statusUrl: result.data?.statusUrl,
    httpStatus: result.status
  };
}

export function cancelScan(id: number): Promise<QuestionScan> {
  return api<QuestionScan>(`/questions/scans/${id}/cancel`, { method: "POST" });
}

export const SCAN_POLL_INTERVAL_MS = 1500;
export const SCAN_POLL_TIMEOUT_MS = 10 * 60 * 1000;

/** 终态：ready/partial/failed/cancelled/expired 都不再后台处理。 */
export const SCAN_TERMINAL_STATUSES: ScanStatus[] = [
  "ready",
  "partial",
  "failed",
  "cancelled",
  "expired"
];

export function isScanTerminal(status: ScanStatus | undefined | null) {
  return Boolean(status && SCAN_TERMINAL_STATUSES.includes(status));
}

export function isScanRunning(scan: QuestionScan | null | undefined) {
  return scan?.status === "queued" || scan?.status === "processing";
}

/** statusUrl 可能是绝对地址、带 apiBase 的路径或裸路径，统一换算成 api() 需要的相对路径。 */
function scanStatusPath(id: number, statusUrl?: string) {
  if (!statusUrl) return `/questions/scans/${id}`;
  let value = statusUrl;
  if (/^https?:\/\//i.test(value)) {
    const parsed = new URL(value);
    value = `${parsed.pathname}${parsed.search}`;
  }
  if (value.startsWith(`${apiBase}/`)) value = value.slice(apiBase.length);
  return value.startsWith("/") ? value : `/${value}`;
}

export async function fetchScanStatus(
  id: number,
  statusUrl?: string
): Promise<QuestionScan> {
  return api<QuestionScan>(scanStatusPath(id, statusUrl));
}

export async function waitForScan(
  id: number,
  options: {
    statusUrl?: string;
    intervalMs?: number;
    timeoutMs?: number;
    onUpdate?: (scan: QuestionScan) => void;
    shouldStop?: () => boolean;
  } = {}
): Promise<QuestionScan> {
  const intervalMs = options.intervalMs ?? SCAN_POLL_INTERVAL_MS;
  const timeoutMs = options.timeoutMs ?? SCAN_POLL_TIMEOUT_MS;
  const startedAt = Date.now();
  let latest = await fetchScanStatus(id, options.statusUrl);
  options.onUpdate?.(latest);
  while (isScanRunning(latest)) {
    if (options.shouldStop?.()) return latest;
    if (Date.now() - startedAt > timeoutMs) {
      throw Object.assign(new Error("扫描处理时间过长，请稍后重新进入查看结果。"), {
        code: "SCAN_POLL_TIMEOUT"
      });
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
    latest = await fetchScanStatus(id, options.statusUrl);
    options.onUpdate?.(latest);
  }
  return latest;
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

export type AnalyzeScanOutcome =
  | {
      /** 202：任务已创建，分析仍在后台进行，需要通过 statusUrl / 扫描详情轮询。 */
      pending: true;
      httpStatus: number;
      status?: ScanStatus;
      statusUrl?: string;
    }
  | {
      /** 200：同步完成，直接带回最新扫描体与逐题结果。 */
      pending: false;
      httpStatus: number;
      scan: QuestionScan;
      analyzedCount: number;
      failedCount: number;
      results: Array<Record<string, unknown>>;
    };

/**
 * 提交候选分析。契约将来会改为异步：202 表示任务已创建、不能当失败处理，
 * 必须继续轮询扫描详情（或 statusUrl）直到 ready/partial/failed/cancelled。
 */
export async function analyzeScan(
  id: number,
  candidateIds: number[],
  idempotencyKey: string = createIdempotencyKey()
): Promise<AnalyzeScanOutcome> {
  const result = await apiDetailed<{
    scan?: QuestionScan;
    analyzedCount?: number;
    failedCount?: number;
    results?: Array<Record<string, unknown>>;
    status?: ScanStatus;
    statusUrl?: string;
  }>(`/questions/scans/${id}/analyze`, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ candidateIds })
  });
  if (result.status === 202 || !result.data?.scan) {
    return {
      pending: true,
      httpStatus: result.status,
      status: result.data?.status,
      statusUrl: result.data?.statusUrl
    };
  }
  return {
    pending: false,
    httpStatus: result.status,
    scan: result.data.scan,
    analyzedCount: result.data.analyzedCount ?? 0,
    failedCount: result.data.failedCount ?? 0,
    results: result.data.results ?? []
  };
}

/** 候选操作统一返回「最新扫描体」：服务端返回的是候选对象，这里补一次读取。 */
async function afterCandidateAction(scanId: number, request: Promise<unknown>) {
  await request;
  return getScan(scanId);
}

export function updateScanCandidate(
  id: number,
  candidateId: number,
  patch: Record<string, unknown> & { expectedVersion: number }
): Promise<QuestionScan> {
  return afterCandidateAction(
    id,
    api(`/questions/scans/${id}/candidates/${candidateId}`, {
      method: "PATCH",
      body: JSON.stringify(patch)
    })
  );
}

export function confirmScanCandidate(
  id: number,
  candidateId: number,
  expectedVersion: number
): Promise<QuestionScan> {
  return afterCandidateAction(
    id,
    api(`/questions/scans/${id}/candidates/${candidateId}/confirm`, {
      method: "POST",
      body: JSON.stringify({ expectedVersion })
    })
  );
}

export function excludeScanCandidate(
  id: number,
  candidateId: number,
  expectedVersion: number
): Promise<QuestionScan> {
  return afterCandidateAction(
    id,
    api(`/questions/scans/${id}/candidates/${candidateId}/exclude`, {
      method: "POST",
      body: JSON.stringify({ expectedVersion })
    })
  );
}

export function restoreScanCandidate(
  id: number,
  candidateId: number,
  expectedVersion: number
): Promise<QuestionScan> {
  return afterCandidateAction(
    id,
    api(`/questions/scans/${id}/candidates/${candidateId}/restore`, {
      method: "POST",
      body: JSON.stringify({ expectedVersion })
    })
  );
}

export function splitScanCandidate(
  id: number,
  candidateId: number,
  expectedVersion: number,
  regions: ScanRegion[]
): Promise<QuestionScan> {
  return afterCandidateAction(
    id,
    api(`/questions/scans/${id}/candidates/${candidateId}/split`, {
      method: "POST",
      body: JSON.stringify({ expectedVersion, regions })
    })
  );
}

export function mergeScanCandidate(
  id: number,
  candidateId: number,
  expectedVersion: number,
  candidateIds: number[]
): Promise<QuestionScan> {
  return afterCandidateAction(
    id,
    api(`/questions/scans/${id}/candidates/${candidateId}/merge`, {
      method: "POST",
      body: JSON.stringify({ expectedVersion, candidateIds })
    })
  );
}

export interface CreateManualCandidateInput {
  text: string;
  questionType?: QuestionType;
  calculationLayout?: CalculationLayout | null;
  questionGroupId?: number | null;
  questionNo?: number;
  studentAnswer?: string;
  suggestedAnswer?: string;
  parts?: Array<{
    partNo?: number;
    label?: string;
    prompt: string;
    studentAnswer: string;
    suggestedAnswer: string;
    answerType: AnswerType;
  }>;
  region?: ScanRegion;
}

export function createManualScanCandidate(
  id: number,
  body: CreateManualCandidateInput
): Promise<QuestionScan> {
  return afterCandidateAction(
    id,
    api(`/questions/scans/${id}/candidates`, {
      method: "POST",
      body: JSON.stringify(body)
    })
  );
}

/** 服务端可能在 202 / 200 中直接返回扫描体，也可能只返回 scanId，这里统一取扫描体。 */
export async function resolveScanResponse(
  payload: unknown
): Promise<{ scan: QuestionScan | null; scanId: number | null }> {
  const value = payload as Record<string, unknown> | null;
  if (!value) return { scan: null, scanId: null };
  const nested = value.scan as QuestionScan | undefined;
  if (nested?.id) return { scan: nested, scanId: nested.id };
  if (typeof value.id === "number" && "candidates" in value) {
    return { scan: value as unknown as QuestionScan, scanId: value.id as number };
  }
  const scanId =
    typeof value.scanId === "number"
      ? value.scanId
      : typeof value.id === "number"
        ? (value.id as number)
        : null;
  return { scan: null, scanId };
}

export function importScan(
  id: number,
  body: {
    candidateIds: number[];
    expectedVersions: Record<string, number>;
    tags?: string[];
    questionGroupId?: number;
    createGroup?: boolean;
    groupTitle?: string;
    groupType?: QuestionGroupType;
  }
): Promise<{
  scan: QuestionScan;
  successCount: number;
  failedCount: number;
  batchId?: number;
  replayed?: boolean;
  results: Array<{
    candidateId: number;
    status: "imported" | "already_imported" | "failed";
    questionId?: number;
    errorCode?: string;
    tags: string[];
    error?: string;
  }>;
}> {
  return api(`/questions/scans/${id}/import`, {
    method: "POST",
    headers: { "Idempotency-Key": `scan-import-${id}-${createRequestKey()}` },
    body: JSON.stringify(body)
  });
}

function createRequestKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
