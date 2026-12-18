import { api, apiBinary } from "./api";

export type LearningKind = "math" | "dictation";
export type LearningSubject = "math" | "chinese" | "english";

export interface LearningPresentation {
  subject?: LearningSubject;
  question?: string;
  knowledgePoint?: string;
  hint?: string;
  answer?: string;
  analysis?: string;
  methodSteps?: string[];
  mode?: "listen_to_spell" | "listen_to_write";
  audioId?: string | null;
  audioExpiresAt?: string | null;
  phonetic?: string;
  meaning?: string;
  example?: string;
  exampleTranslation?: string;
}

export interface LearningTask {
  id: string;
  position: number;
  taskKind: string;
  contentType: "mistake" | "vocabulary";
  status: string;
  hintLevel: number;
  answerRevealed: boolean;
  presentation: LearningPresentation;
}

export interface LearningResult {
  correct: boolean;
  independent: boolean;
  confidence: "verified" | "self_reported";
  previousStage: string;
  nextStage: string;
  masteryReached: boolean;
  intervalDays: number;
  nextReviewAt: string;
  feedback: string;
}

export interface LearningSessionView {
  session: {
    id: string;
    kind: LearningKind;
    subject: LearningSubject;
    status: "active" | "paused" | "completed" | "expired" | "ended";
    policyVersion: string;
    timeBudgetSeconds: number;
    expiresAt: string;
    createdAt: string;
  };
  progress: {
    total: number;
    completed: number;
  };
  task: LearningTask | null;
  allowedActions: string[];
  completed: boolean;
  result?: LearningResult;
}

export interface LearningEventInput {
  eventId: string;
  kind:
    | "request_hint"
    | "reveal_answer"
    | "submit_answer"
    | "pause"
    | "resume"
    | "end_session";
  payload?: Record<string, unknown>;
}

const SESSION_STORAGE_PREFIX = "xiaoan.learning-session.v1";

export function learningSessionStorageKey(
  studentId: number,
  kind: LearningKind,
  subject: LearningSubject
): string {
  return `${SESSION_STORAGE_PREFIX}.${studentId}.${kind}.${subject}`;
}

export function readLearningSessionId(key: string): string {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem(key)?.trim() || "";
  } catch {
    return "";
  }
}

export function saveLearningSessionId(key: string, sessionId: string): void {
  if (typeof window === "undefined" || !sessionId) return;
  try {
    window.sessionStorage.setItem(key, sessionId);
  } catch {
    // 会话 ID 丢失只会导致重新创建会话，不影响已由服务端保存的证据。
  }
}

export function clearLearningSessionId(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // 忽略受限存储。
  }
}

export function createLearningEventId(prefix = "evt"): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${random}`;
}

export function isLearningKind(value: string | null): value is LearningKind {
  return value === "math" || value === "dictation";
}

export function isSubjectForKind(
  kind: LearningKind,
  subject: string | null
): subject is LearningSubject {
  if (kind === "math") return subject === "math";
  return subject === "english" || subject === "chinese";
}

export async function createLearningSession({
  kind,
  subject,
  requestId
}: {
  kind: LearningKind;
  subject: LearningSubject;
  requestId?: string;
}): Promise<LearningSessionView> {
  return api<LearningSessionView>("/learning/v2/sessions", {
    method: "POST",
    body: JSON.stringify({
      kind,
      subject,
      ...(requestId ? { requestId } : {})
    })
  });
}

export async function getLearningSession(
  sessionId: string
): Promise<LearningSessionView> {
  return api<LearningSessionView>(
    `/learning/v2/sessions/${encodeURIComponent(sessionId)}`
  );
}

export async function sendLearningEvent(
  sessionId: string,
  input: LearningEventInput
): Promise<LearningSessionView> {
  return api<LearningSessionView>(
    `/learning/v2/sessions/${encodeURIComponent(sessionId)}/events`,
    {
      method: "POST",
      body: JSON.stringify({
        eventId: input.eventId,
        kind: input.kind,
        payload: input.payload || {}
      })
    }
  );
}

export async function fetchLearningAudio(
  audioId: string,
  format: "mp3" | "ogg" = "mp3",
  signal?: AbortSignal
): Promise<Blob> {
  const response = await apiBinary(
    `/learning/v2/audio/${encodeURIComponent(audioId)}?format=${format}`,
    { signal }
  );
  return response.blob();
}
