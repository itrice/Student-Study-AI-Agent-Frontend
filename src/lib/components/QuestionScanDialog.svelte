<script lang="ts">
  import { tick, onDestroy } from "svelte";
  import {
    ANSWER_TYPES,
    CALCULATION_LAYOUTS,
    QUESTION_TYPES,
    analyzeScan,
    cancelScan,
    confirmScanCandidate,
    createManualScanCandidate,
    createScan,
    deleteAttachment,
    excludeScanCandidate,
    getScan,
    importScan,
    isScanRunning,
    calculationLayoutLabel,
    mergeScanCandidate,
    restoreScanCandidate,
    splitScanCandidate,
    updateScanCandidate,
    updateScanSelection,
    uploadQuestionImage,
    waitForScan,
    normalizedCalculationLayout,
    supportsCalculationLayout,
    type AnswerType,
    type CalculationLayout,
    type QuestionAttachment,
    type QuestionScan,
    type QuestionSubject,
    type QuestionType,
    type ScanCandidate,
    type ScanFailure,
    type ScanPart,
    type ScanRegion
  } from "../question-bank";
  import { MAX_TAG_LENGTH, normalizeTagName, validateTagName } from "../question-tags";
  import {
    candidateSolutionDraft,
    normalizedSolutionSteps
  } from "../question-solution";
  import CandidateBoxEditor, { type CandidateBoxItem } from "./CandidateBoxEditor.svelte";
  import QuestionCropDialog from "./QuestionCropDialog.svelte";

  interface Props {
    subject: QuestionSubject;
    onclose: () => void;
    onimported: (result: { scanId: number; importedCount: number }) => void;
  }

  let { subject, onclose, onimported }: Props = $props();

  type Step = "upload" | "processing" | "candidates";

  let step = $state<Step>("upload");
  let fileInput = $state<HTMLInputElement | null>(null);
  let imageUrl = $state("");
  let attachment = $state<QuestionAttachment | null>(null);
  let cropAttachment = $state<QuestionAttachment | null>(null);
  let busy = $state(false);
  let status = $state("");
  let error = $state("");
  let elapsedSeconds = $state(0);
  let retryCountdown = $state(0);
  let busyTimer: number | undefined;
  let retryTimer: number | undefined;
  let scan = $state<QuestionScan | null>(null);
  let scanStage = $state("");
  let scanPercent = $state(0);
  let cancelBusy = $state(false);
  let analyzeNote = $state("");
  let selectedCandidateId = $state<number | null>(null);
  let selectionBusy = $state<string | null>(null);
  let analyzeBusy = $state(false);
  let importBusy = $state(false);
  let importTags = $state<string[]>([]);
  let importTagDraft = $state("");
  let importGroupMode = $state<"auto" | "none" | "existing" | "new">("auto");
  let importGroupId = $state("");
  let importGroupTitle = $state("");
  let importGroupType = $state<"calculation_set" | "reading_set" | "general">(
    "calculation_set"
  );
  let importSummary = $state("");
  let importFailures = $state<
    Array<{ candidateId: number; status: string; error?: string; errorCode?: string }>
  >([]);
  let scanPolling = $state(false);
  let pollNote = $state("");
  let pollStopped = false;
  let confirmBusyId = $state(0);
  let bulkConfirmBusy = $state(false);
  let failureFocus = $state<ScanFailure | null>(null);
  let mergeMode = $state(false);
  let mergeIds = $state<number[]>([]);
  let splitOpen = $state(false);
  let splitRegions = $state<ScanRegion[]>([]);
  let splitDraft = $state<ScanRegion | null>(null);
  let splitBusy = $state(false);

  let candidateEdit = $state<{
    id: number;
    text: string;
    questionType: QuestionType;
    calculationLayout: CalculationLayout | null;
    studentAnswer: string;
    solutionThought: string;
    solutionSteps: Array<{
      key: string;
      text: string;
    }>;
    answer: string;
    options: Array<{
      key: string;
      label: string;
      text: string;
    }>;
    parts: Array<{
      key: string;
      partNo: number;
      label: string;
      prompt: string;
      studentAnswer: string;
      suggestedAnswer: string;
      answerType: AnswerType;
    }>;
  } | null>(null);

  let selectedCandidate = $derived(
    scan?.candidates.find((candidate) => candidate.id === selectedCandidateId) || null
  );
  let solutionPendingNow = $derived(Boolean(selectedCandidate?.solutionPending));
  let selectedCount = $derived(
    scan?.candidates.filter((candidate) => candidate.selected).length || 0
  );
  let confirmedCount = $derived(
    scan?.candidates.filter(
      (candidate) => reviewStatusOf(candidate) === "confirmed" && !candidate.importedQuestionId
    ).length || 0
  );
  let pendingConfirmCount = $derived(
    scan?.candidates.filter(
      (candidate) =>
        reviewStatusOf(candidate) === "pending" &&
        analysisStatusOf(candidate) === "succeeded" &&
        !candidate.importedQuestionId
    ).length || 0
  );
  let blockedTotal = $derived(
    scan?.candidates.reduce(
      (sum, candidate) => sum + (candidate.unresolvedBlockerCount ?? blockersOf(candidate).length),
      0
    ) || 0
  );
  let warnedTotal = $derived(
    scan?.candidates.reduce(
      (sum, candidate) => sum + (candidate.warningCount ?? warningsOf(candidate).length),
      0
    ) || 0
  );
  let importableCandidates = $derived(
    (scan?.candidates || []).filter(
      (candidate) =>
        candidate.selected &&
        canImportCandidate(candidate) &&
        !candidate.importedQuestionId
    )
  );
  let importableCount = $derived(importableCandidates.length);
  let discoveredSelected = $derived(
    scan?.candidates.filter(
      (candidate) =>
        candidate.selected &&
        candidate.status === "ready" &&
        analysisStatusOf(candidate) !== "succeeded" &&
        analysisStatusOf(candidate) !== "failed" &&
        !candidate.importedQuestionId
    ) || []
  );
  let scanProcessing = $derived(scanPolling || isScanRunning(scan));
  // 第 1 步勾选的题目：只要选中且未导入，就参与题框确认
  let regionsTargets = $derived(
    scan?.candidates.filter((candidate) => candidate.selected && !candidate.importedQuestionId) || []
  );
  let selectMode = $state<"box" | "list">("box");
  // 候选题有两个阶段：先只确认题框边界，确认后才进入题目内容分析
  let candidatePhase = $state<"regions" | "analysis">("regions");
  let regionBusyId = $state(0);
  let pageImageUrl = $derived(scan?.images?.[0]?.url || imageUrl || "");

  function buildBoxItems(): CandidateBoxItem[] {
    return (scan?.candidates || []).map((candidate) => ({
      id: candidate.id,
      no: candidate.candidateNo,
      label: `第 ${candidate.candidateNo} 题`,
      text: candidate.text,
      region: candidate.region,
      selected: candidate.selected,
      tone:
        reviewStatusOf(candidate) === "excluded"
          ? "muted"
          : analysisStatusOf(candidate) === "failed"
            ? "danger"
            : blockersOf(candidate).length
              ? "warn"
              : "ok",
      disabled:
        reviewStatusOf(candidate) === "excluded" || Boolean(candidate.importedQuestionId)
    }));
  }

  let boxItems = $derived(buildBoxItems());

  function handleBoxRegion(id: number, region: ScanRegion) {
    if (!scan) return;
    scan = {
      ...scan,
      candidates: scan.candidates.map((candidate) =>
        candidate.id === id ? { ...candidate, region } : candidate
      )
    };
  }

  function handleBoxToggle(id: number) {
    const candidate = scan?.candidates.find((item) => item.id === id);
    if (!candidate || selectionBusy) return;
    if (reviewStatusOf(candidate) === "excluded" || candidate.importedQuestionId) return;
    if (selectMode === "box") openCandidate(candidate);
    void selectCandidate(candidate, !candidate.selected);
  }

  async function commitBoxRegion(id: number, region: ScanRegion) {
    if (!scan || regionBusyId) return;
    const candidate = scan.candidates.find((item) => item.id === id);
    if (!candidate || typeof candidate.version !== "number") return;
    regionBusyId = id;
    error = "";
    try {
      scan = await updateScanCandidate(scan.id, id, {
        region,
        expectedVersion: candidate.version
      });
      const updated = scan.candidates.find((item) => item.id === id) || null;
      if (selectedCandidateId === id) syncEditor(updated);
      status = `已调整第 ${candidate.candidateNo} 题的题框范围，建议重新分析这道题。`;
    } catch (cause) {
      const failure = cause as { status?: number; code?: string; message?: string };
      if (failure.status === 409 || failure.code === "VERSION_CONFLICT") {
        await refreshScanAfterConflict();
        error = "题框版本已更新，已重新读取最新候选，请重新调整范围。";
      } else {
        error = failure.message || "保存题框范围失败，请重试。";
      }
    } finally {
      regionBusyId = 0;
    }
  }

  const TYPE_LABELS = Object.fromEntries(
    QUESTION_TYPES.map((item) => [item.value, item.label])
  ) as Record<string, string>;

  function subjectLabel(value: QuestionSubject | null) {
    return value === "chinese" ? "语文" : value === "english" ? "英语" : "数学";
  }

  function reviewStatusOf(candidate: ScanCandidate): "pending" | "confirmed" | "excluded" {
    if (candidate.reviewStatus) return candidate.reviewStatus;
    if (candidate.status === "excluded") return "excluded";
    return candidate.selected ? "confirmed" : "pending";
  }

  function analysisStatusOf(
    candidate: ScanCandidate
  ): "pending" | "running" | "succeeded" | "failed" {
    if (candidate.analysisStatus) return candidate.analysisStatus;
    if (candidate.analysisStage === "analyzed") return "succeeded";
    if (candidate.status === "failed") return "failed";
    return "pending";
  }

  function blockersOf(candidate: ScanCandidate): ScanFailure[] {
    return (candidate.failures || []).filter((failure) => failure.severity === "blocker");
  }

  function warningsOf(candidate: ScanCandidate): ScanFailure[] {
    return (candidate.failures || []).filter((failure) => failure.severity === "warning");
  }

  function canConfirmCandidate(candidate: ScanCandidate) {
    if (typeof candidate.canConfirm === "boolean") return candidate.canConfirm;
    return (
      reviewStatusOf(candidate) !== "excluded" &&
      analysisStatusOf(candidate) === "succeeded" &&
      !blockersOf(candidate).length &&
      !candidate.importedQuestionId
    );
  }

  function canImportCandidate(candidate: ScanCandidate) {
    if (typeof candidate.canImport === "boolean") return candidate.canImport;
    return (
      canConfirmCandidate(candidate) &&
      reviewStatusOf(candidate) === "confirmed" &&
      candidate.completenessStatus !== "incomplete"
    );
  }

  function candidateStatus(candidate: ScanCandidate) {
    if (candidate.importedQuestionId) return "已导入";
    if (reviewStatusOf(candidate) === "excluded") return "已排除";
    if (analysisStatusOf(candidate) === "failed") return "识别失败";
    if (analysisStatusOf(candidate) === "running") return "分析中";
    if (analysisStatusOf(candidate) === "pending") return "待分析";
    if (blockersOf(candidate).length) return `阻塞 ${blockersOf(candidate).length}`;
    if (reviewStatusOf(candidate) === "confirmed") return "已确认";
    return "待确认";
  }

  function statusTone(candidate: ScanCandidate) {
    if (candidate.importedQuestionId) return "success";
    if (reviewStatusOf(candidate) === "excluded") return "muted";
    if (analysisStatusOf(candidate) === "failed") return "danger";
    if (blockersOf(candidate).length) return "danger";
    if (analysisStatusOf(candidate) !== "succeeded") return "muted";
    if (reviewStatusOf(candidate) === "confirmed") return "ok";
    return "warn";
  }

  const FAILURE_CODE_LABELS: Record<string, string> = {
    VERSION_CONFLICT: "版本冲突",
    CANDIDATE_BLOCKED: "存在阻塞项",
    CANDIDATE_NOT_CONFIRMED: "候选题未确认",
    TAG_INVALID: "标签不合法",
    ALREADY_IMPORTED: "已导入",
    OCR_WRITING_UNDETECTED: "手写区域未完整识别"
  };

  function failureLabel(failure: ScanFailure) {
    return FAILURE_CODE_LABELS[failure.code] || failure.message || failure.code;
  }

  function failureTargetLabel(failure: ScanFailure) {
    const target = failure.target;
    if (!target) return "";
    if (target.partNo) return `问题 ${target.partNo}`;
    const field = String(target.field || "");
    const partMatch = field.match(/^parts\[(\d+)\]/);
    if (partMatch) return `问题 ${Number(partMatch[1]) + 1}`;
    const fieldLabels: Record<string, string> = {
      text: "题干",
      answer: "最终答案",
      solutionThought: "解题思路",
      solution_thought: "解题思路",
      solutionSteps: "解题步骤",
      solution_steps: "解题步骤",
      studentAnswer: "学生答案",
      student_answer: "学生答案",
      suggested_answer: "标准答案",
      suggestedAnswer: "标准答案",
      questionType: "题型",
      region: "原图区域",
      parts: "问题"
    };
    if (fieldLabels[field]) return fieldLabels[field];
    if (field.startsWith("parts[")) return "问题";
    if (target.scope === "candidate") return "整道候选题";
    if (target.scope === "part") return "问题";
    return "";
  }

  function focusFailure(failure: ScanFailure) {
    failureFocus = failure;
    const target = failure.target;
    if (!target) return;
    if (target.partNo) {
      const node = document.querySelector<HTMLElement>(
        `[data-scan-part="${target.partNo}"] textarea, [data-scan-part="${target.partNo}"] input`
      );
      node?.focus();
      node?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    if (target.field) {
      const node = document.querySelector<HTMLElement>(`[data-scan-field="${target.field}"]`);
      node?.focus();
      node?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }

  function revokeImage() {
    if (imageUrl.startsWith("blob:")) URL.revokeObjectURL(imageUrl);
  }

  function startBusyClock() {
    elapsedSeconds = 0;
    stopBusyClock();
    busyTimer = window.setInterval(() => {
      elapsedSeconds += 1;
    }, 1000);
  }

  function stopBusyClock() {
    if (busyTimer) {
      window.clearInterval(busyTimer);
      busyTimer = undefined;
    }
  }

  function startRetryCooldown(seconds: number) {
    retryCountdown = seconds;
    if (retryTimer) window.clearInterval(retryTimer);
    retryTimer = window.setInterval(() => {
      retryCountdown = Math.max(0, retryCountdown - 1);
      if (retryCountdown === 0 && retryTimer) {
        window.clearInterval(retryTimer);
        retryTimer = undefined;
      }
    }, 1000);
  }

  function gatewayFailure(status?: number) {
    return status === 504 || status === 503 || status === 502;
  }

  onDestroy(() => {
    stopBusyClock();
    if (retryTimer) window.clearInterval(retryTimer);
  });

  function resetToUpload(deleteRemote = true) {
    if (deleteRemote && attachment && !scan) {
      void deleteAttachment(attachment.id).catch(() => {});
    }
    revokeImage();
    imageUrl = "";
    attachment = null;
    cropAttachment = null;
    scan = null;
    scanStage = "";
    scanPercent = 0;
    analyzeNote = "";
    step = "upload";
    candidatePhase = "regions";
    error = "";
    status = "";
  }

  function chooseFile() {
    if (busy) return;
    fileInput?.click();
  }

  function describeScanFailure(cause: unknown) {
    const failure = cause as { status?: number; message?: string; code?: string };
    if (failure.code === "SCAN_POLL_TIMEOUT") {
      return "后台处理时间过长，已停止自动刷新。可以点“重新上传”换一张图，或稍后重新进入查看结果。";
    }
    if (failure.code === "MULTI_IMAGE_NOT_SUPPORTED") {
      return "首期只支持单页单图，请只上传一张作业页照片。";
    }
    if (failure.code === "SCAN_IMAGE_ALREADY_BOUND") {
      return "这张图片已经绑定过题目，扫描必须使用新上传的图片。";
    }
    if (failure.code === "IDEMPOTENCY_KEY_REQUIRED") {
      return "扫描任务缺少幂等键，请重试；若持续出现属于前端缺陷。";
    }
    if (gatewayFailure(failure.status)) {
      return `网关返回 ${failure.status}，服务端可能仍在处理，先不要重复点击。请稍后重试或重新上传。`;
    }
    return failure.message || "扫描处理失败，请重试或换一张图片。";
  }

  async function handleFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (subject !== "math") {
      error = "OCR 暂仅支持数学，语文和英语请使用手工录入。";
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      error = "仅支持 JPG、PNG 或 WebP 图片";
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      error = "单张图片不能超过 8 MB";
      return;
    }
    resetToUpload(true);
    revokeImage();
    imageUrl = URL.createObjectURL(file);
    step = "processing";
    busy = true;
    error = "";
    scanPercent = 0;
    scanStage = "upload";
    status = "正在上传图片…";
    startBusyClock();
    try {
      const uploaded = await uploadQuestionImage(file, "question");
      attachment = uploaded;
      cropAttachment = uploaded;
      step = "upload";
      status = "图片已上传，请确认裁剪范围。";
      error = "";
    } catch (cause) {
      error = describeScanFailure(cause);
      step = "upload";
    } finally {
      busy = false;
      stopBusyClock();
    }
  }

  function swapImageToAttachment(uploaded: QuestionAttachment) {
    revokeImage();
    imageUrl = uploaded.displayUrl || uploaded.url;
  }

  async function cancelPendingCrop() {
    const pending = cropAttachment;
    if (!pending) return;
    cropAttachment = null;
    try {
      await deleteAttachment(pending.id);
      attachment = null;
      revokeImage();
      imageUrl = "";
      step = "upload";
      status = "";
      error = "";
    } catch (cause) {
      attachment = pending;
      error =
        cause instanceof Error
          ? `附件清理失败：${cause.message}`
          : "附件清理失败，请重新选择图片。";
      step = "upload";
    }
  }

  async function runScan(uploaded: QuestionAttachment) {
    step = "processing";
    busy = true;
    error = "";
    scan = null;
    scanPercent = 0;
    scanStage = "upload";
    status = "正在创建扫描任务…";
    startBusyClock();
    try {
      await startScan(uploaded);
    } catch (cause) {
      step = "processing";
      error = describeScanFailure(cause);
    } finally {
      busy = false;
      stopBusyClock();
    }
  }

  function confirmCroppedImage(updated: QuestionAttachment) {
    attachment = updated;
    cropAttachment = null;
    swapImageToAttachment(updated);
    void runScan(updated);
  }

  function retryScan() {
    if (!attachment || busy) return;
    void runScan(attachment);
  }

  async function startScan(uploaded: QuestionAttachment) {
    status = "正在创建扫描任务…";
    scanStage = "queued";
    const created = await createScan({
      subject,
      attachmentIds: [uploaded.id],
      scanMode: "multi"
    });
    status = `扫描任务 #${created.scanId} 已创建，后台处理中…`;
    scanStage = created.status;
    const result = await trackScan(created.scanId, created.statusUrl);
    if (!result || result.status === "failed" || result.status === "cancelled") {
      step = "processing";
      return;
    }
    step = "candidates";
    await prepareCandidates(result);
  }

  /** 扫描完成后的默认动作：全选可选题 + 逐题分析，失败项留给用户处理。 */
  async function prepareCandidates(current: QuestionScan) {
    const selectable = current.candidates.filter(
      (candidate) =>
        reviewStatusOf(candidate) !== "excluded" && !candidate.importedQuestionId
    );
    if (!selectable.length) {
      error = "没有生成候选题，可关闭后换一张更清晰的图片，或手工补录。";
      return;
    }
    if (!current.selectedCount) {
      try {
        scan = await updateScanSelection(current.id, "select_all");
      } catch {
        /* 全选失败不阻断，用户仍可手动勾选 */
      }
    }
    // 第一步只确认题框边界，题目内容分析由用户确认后触发
    candidatePhase = "regions";
    status = `已识别出 ${current.candidateCount} 道题，先确认或调整题框，确认后再分析题干与答案。`;
  }

  /**
   * 逐题分析：后端 async 后返回 202 表示任务已创建，必须继续轮询到终态；
   * 同步实现（200）直接拿结果。两种模式共用同一套轮询与进度展示。
   */
  async function runAnalyze(scanId: number, ids: number[]) {
    if (!ids.length || analyzeBusy) return;
    analyzeBusy = true;
    error = "";
    pollStopped = false;
    let succeeded = 0;
    let failed = 0;
    let pendingUntracked = 0;
    try {
      for (let index = 0; index < ids.length; index += 1) {
        const candidateId = ids[index];
        analyzeNote = `正在分析第 ${index + 1}/${ids.length} 题…`;
        await tick();
        try {
          const outcome = await analyzeScan(scanId, [candidateId]);
          if (outcome.pending) {
            // 202：任务已创建，不能判定失败，也不能提前结束加载。
            scanPolling = true;
            analyzeNote = `第 ${index + 1}/${ids.length} 题已提交，后台分析中…`;
            const done = await waitForScan(scanId, {
              statusUrl: outcome.statusUrl,
              onUpdate: (next) => {
                scan = next;
                scanStage = next.stage || next.status;
                scanPercent = next.progress?.percent ?? scanPercent;
                const progress = next.progress;
                const counter =
                  progress?.current !== undefined && progress?.total !== undefined
                    ? ` ${progress.current}/${progress.total}`
                    : "";
                analyzeNote = `第 ${index + 1}/${ids.length} 题分析中：${stageLabel(next.stage || next.status)}${counter}（${scanPercent}%）`;
              },
              shouldStop: () => pollStopped
            });
            scanPolling = false;
            scan = done;
            scanStage = done.stage || done.status;
            scanPercent = done.progress?.percent ?? scanPercent;
            if (done.status === "cancelled") {
              pollNote = "";
              status = "扫描任务已取消。";
              break;
            }
            if (done.status === "failed") {
              failed += 1;
              error =
                done.errorMessage ||
                `第 ${index + 1} 题分析失败，可在候选详情里查看失败项后重试。`;
              break;
            }
            if (done.status === "expired") {
              failed += 1;
              error = "这次扫描已过期，请重新上传图片。";
              break;
            }
            const analyzed = done.candidates.find((item) => item.id === candidateId);
            const state = analyzed ? analysisStatusOf(analyzed) : "pending";
            if (state === "succeeded") succeeded += 1;
            else if (state === "failed") failed += 1;
            else pendingUntracked += 1;
          } else {
            scan = outcome.scan;
            if (outcome.failedCount) failed += 1;
            else succeeded += 1;
          }
        } catch (cause) {
          failed += 1;
          const failure = cause as { status?: number; code?: string };
          if (failure.code === "SCAN_POLL_TIMEOUT") {
            error = `第 ${index + 1} 题分析等待超时，后台可能仍在处理，可稍后在候选里刷新查看。`;
          } else if (gatewayFailure(failure.status)) {
            error = `第 ${index + 1} 题分析超时（网关 ${failure.status}），可稍后在候选里单独重试。`;
          }
        } finally {
          scanPolling = false;
        }
        const current = scan?.candidates.find((item) => item.id === selectedCandidateId) || null;
        syncEditor(current);
        if (pollStopped) break;
      }
      if (!selectedCandidateId) {
        const first = scan?.candidates[0] || null;
        selectedCandidateId = first?.id ?? null;
        syncEditor(first);
      }
      if (scan?.status !== "cancelled" && !pollStopped) {
        candidatePhase = "analysis";
        if (pendingUntracked) {
          status = `已提交 ${ids.length} 道分析，其中 ${pendingUntracked} 道仍在后台处理，可稍后刷新候选查看。`;
        } else if (failed) {
          status = `分析完成：成功 ${succeeded} 道，失败 ${failed} 道。失败项可查看原因后修正或补录。`;
        } else {
          status = `分析完成，共 ${succeeded} 道候选题，请逐题核对后确认。`;
        }
      }
      if (pollStopped) {
        pollNote = "已停止自动刷新，可重新打开候选查看最新结果。";
      }
    } finally {
      analyzeNote = "";
      analyzeBusy = false;
      scanPolling = false;
    }
  }

  async function cancelCurrentScan() {
    if (!scan || cancelBusy) return;
    cancelBusy = true;
    error = "";
    try {
      const latest = await cancelScan(scan.id);
      scan = latest;
      pollStopped = true;
      pollNote = "扫描任务已取消。";
      status = "扫描任务已取消，可重新上传图片开始新的扫描。";
    } catch (cause) {
      const failure = cause as { status?: number; message?: string };
      error = failure.message || "取消扫描失败，请稍后重试。";
    } finally {
      cancelBusy = false;
    }
  }

  async function trackScan(scanId: number, statusUrl?: string): Promise<QuestionScan | null> {
    pollStopped = false;
    scanPolling = true;
    pollNote = "正在后台处理：OCR → 题目分组 → 候选生成";
    try {
      const result = await waitForScan(scanId, {
        statusUrl,
        onUpdate: (next) => {
          scan = next;
          scanStage = next.stage || next.status;
          scanPercent = next.progress?.percent ?? 0;
          if (next.status === "queued" || next.status === "processing") {
            pollNote = `正在后台处理：${stageLabel(next.stage)}（${scanPercent}%）`;
          }
        },
        shouldStop: () => pollStopped
      });
      scan = result;
      scanStage = result.stage || result.status;
      scanPercent = result.progress?.percent ?? 100;
      if (result.status === "failed") {
        error = result.errorMessage || "扫描失败，请换一张更清晰的图片或改用手动录入。";
      } else if (result.status === "cancelled") {
        pollNote = "";
        status = "扫描任务已取消。";
      } else if (result.status === "expired") {
        pollNote = "";
        error = "这次扫描已过期，请重新上传图片。";
      } else if (result.status === "partial") {
        pollNote = "";
        status = `扫描完成（部分失败），共 ${result.candidateCount} 道候选题，请逐题检查失败原因。`;
      } else {
        pollNote = "";
      }
      return result;
    } catch (cause) {
      error = describeScanFailure(cause);
      return null;
    } finally {
      scanPolling = false;
    }
  }

  const STAGE_LABELS: Record<string, string> = {
    queued: "排队中",
    ocr: "文字识别",
    grouping: "题目分组",
    question_analysis: "题目分析",
    evidence_validation: "证据校验",
    content_validation: "内容校验",
    complete: "已完成"
  };

  function stageLabel(value?: string) {
    if (!value) return "处理中";
    return STAGE_LABELS[value] || value;
  }

  async function refreshScanAfterConflict() {
    if (!scan) return;
    try {
      scan = await getScan(scan.id);
      const current =
        scan.candidates.find((item) => item.id === selectedCandidateId) || null;
      syncEditor(current);
    } catch {
      /* 忽略刷新失败，保留原有提示 */
    }
  }

  function syncEditor(candidate: ScanCandidate | null) {
    if (!candidate) {
      candidateEdit = null;
      return;
    }
    const solution = candidateSolutionDraft(candidate);
    candidateEdit = {
      id: candidate.id,
      text: candidate.text || "",
      questionType: candidate.questionType || "general",
      calculationLayout: candidate.calculationLayout || null,
      studentAnswer: candidate.studentAnswer || "",
      solutionThought: solution.solutionThought,
      solutionSteps: solution.solutionSteps.map((step, index) => ({
        key: `${candidate.id}-solution-step-${index}`,
        text: step
      })),
      answer: solution.answer,
      options: (candidate.options || []).map((option, index) => ({
        key: `${candidate.id}-option-${index}`,
        label: option.label || String.fromCharCode(65 + index),
        text: option.text || ""
      })),
      parts: (candidate.parts || []).map((part: ScanPart, index: number) => ({
        key: `${candidate.id}-${part.partNo}-${index}`,
        partNo: part.partNo || index + 1,
        label: part.label || "",
        prompt: part.prompt || "",
        studentAnswer: part.studentAnswer || "",
        suggestedAnswer: part.suggestedAnswer || "",
        answerType: part.answerType || "auto"
      }))
    };
  }

  function openCandidate(candidate: ScanCandidate) {
    selectedCandidateId = candidate.id;
    syncEditor(candidate);
    importSummary = "";
    importFailures = [];
    failureFocus = null;
    splitOpen = false;
    splitRegions = [];
  }

  async function selectCandidate(candidate: ScanCandidate, next: boolean) {
    if (!scan || selectionBusy) return;
    selectionBusy = `candidate-${candidate.id}`;
    error = "";
    try {
      scan = await updateScanSelection(
        scan.id,
        next ? "select_candidate" : "unselect_candidate",
        candidate.id
      );
      if (selectedCandidateId === candidate.id) {
        syncEditor(scan.candidates.find((item) => item.id === candidate.id) || null);
      }
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "更新选择失败，请重试。";
    } finally {
      selectionBusy = null;
    }
  }

  function addPartToCandidate() {
    if (!candidateEdit) return;
    if (candidateEdit.parts.length >= 20) {
      error = "问题最多 20 个。";
      return;
    }
    candidateEdit = {
      ...candidateEdit,
      parts: [
        ...candidateEdit.parts,
        {
          key: `new-${Date.now()}-${candidateEdit.parts.length}`,
          partNo: candidateEdit.parts.length + 1,
          label: "",
          prompt: "",
          studentAnswer: "",
          suggestedAnswer: "",
          answerType: "auto"
        }
      ]
    };
  }

  function removeCandidatePart(index: number) {
    if (!candidateEdit) return;
    candidateEdit = {
      ...candidateEdit,
      parts: candidateEdit.parts.filter((_, partIndex) => partIndex !== index)
    };
  }

  function addCandidateSolutionStep() {
    if (!candidateEdit || candidateEdit.solutionSteps.length >= 50) return;
    candidateEdit = {
      ...candidateEdit,
      solutionSteps: [
        ...candidateEdit.solutionSteps,
        {
          key: `new-solution-step-${Date.now()}-${candidateEdit.solutionSteps.length}`,
          text: ""
        }
      ]
    };
  }

  function removeCandidateSolutionStep(index: number) {
    if (!candidateEdit) return;
    candidateEdit = {
      ...candidateEdit,
      solutionSteps: candidateEdit.solutionSteps.filter(
        (_, stepIndex) => stepIndex !== index
      )
    };
  }

  function moveCandidateSolutionStep(index: number, direction: -1 | 1) {
    if (!candidateEdit) return;
    const target = index + direction;
    if (target < 0 || target >= candidateEdit.solutionSteps.length) return;
    const steps = [...candidateEdit.solutionSteps];
    [steps[index], steps[target]] = [steps[target], steps[index]];
    candidateEdit = { ...candidateEdit, solutionSteps: steps };
  }

  function addCandidateOption() {
    if (!candidateEdit) return;
    if (candidateEdit.options.length >= 12) {
      error = "选项最多 12 个。";
      return;
    }
    candidateEdit = {
      ...candidateEdit,
      options: [
        ...candidateEdit.options,
        {
          key: `option-${Date.now()}-${candidateEdit.options.length}`,
          label: String.fromCharCode(65 + candidateEdit.options.length),
          text: ""
        }
      ]
    };
  }

  function removeCandidateOption(index: number) {
    if (!candidateEdit) return;
    candidateEdit = {
      ...candidateEdit,
      options: candidateEdit.options.filter((_, optionIndex) => optionIndex !== index)
    };
  }

  function changeCandidateType(next: QuestionType) {
    if (!candidateEdit) return;
    candidateEdit = {
      ...candidateEdit,
      questionType: next,
      calculationLayout: supportsCalculationLayout(next)
        ? candidateEdit.calculationLayout
        : null
    };
  }

  function changeCandidateLayout(next: CalculationLayout | null) {
    if (!candidateEdit) return;
    candidateEdit = {
      ...candidateEdit,
      calculationLayout: next
    };
  }

  async function saveCandidate() {
    if (!scan || !candidateEdit || !selectedCandidate || busy) return;
    const candidate = selectedCandidate;
    const parts = candidateEdit.parts.length
      ? candidateEdit.parts.map((part, index) => ({
          partNo: index + 1,
          label: part.label,
          prompt: part.prompt,
          studentAnswer: part.studentAnswer,
          suggestedAnswer: part.suggestedAnswer,
          answerType: part.answerType,
          answerSource: "user_confirmed" as const
        }))
      : undefined;
    const choice =
      candidateEdit.questionType === "single_choice" ||
      candidateEdit.questionType === "multiple_choice";
    const options = candidateEdit.options
      .filter((option) => option.label.trim() || option.text.trim())
      .map((option, index) => ({
        position: index + 1,
        label: option.label.trim() || String.fromCharCode(65 + index),
        text: option.text.trim()
      }));
    busy = true;
    error = "";
    try {
      scan = await updateScanCandidate(scan.id, candidate.id, {
        text: candidateEdit.text,
        questionType: candidateEdit.questionType,
        calculationLayout: normalizedCalculationLayout(
          candidateEdit.questionType,
          candidateEdit.calculationLayout
        ),
        studentAnswer: candidateEdit.studentAnswer,
        answer: candidateEdit.answer,
        solutionThought: candidateEdit.solutionThought,
        solutionSteps: normalizedSolutionSteps(candidateEdit.solutionSteps),
        options: choice ? options : [],
        parts,
        expectedVersion: candidate.version ?? 0
      });
      syncEditor(scan.candidates.find((item) => item.id === candidate.id) || null);
      status = "候选题目已更新，确认状态已恢复为待确认，需要重新确认后才能导入。";
    } catch (cause) {
      const failure = cause as { status?: number; message?: string; code?: string };
      if (failure.status === 409 || failure.code === "VERSION_CONFLICT") {
        await refreshScanAfterConflict();
        error = "这道候选题已在其他地方被修改，已重新读取最新内容，请核对后再保存。";
      } else {
        error = failure.message || "候选题目保存失败，请重试。";
      }
    } finally {
      busy = false;
    }
  }

  async function toggleExclude(candidate: ScanCandidate) {
    if (!scan || busy) return;
    busy = true;
    error = "";
    try {
      const version = candidate.version ?? 0;
      const next =
        reviewStatusOf(candidate) === "excluded"
          ? await restoreScanCandidate(scan.id, candidate.id, version)
          : await excludeScanCandidate(scan.id, candidate.id, version);
      scan = next;
      const current = scan.candidates.find((item) => item.id === candidate.id) || null;
      if (selectedCandidateId === candidate.id) syncEditor(current);
    } catch (cause) {
      const failure = cause as { status?: number; message?: string; code?: string };
      if (failure.status === 409 || failure.code === "VERSION_CONFLICT") {
        await refreshScanAfterConflict();
        error = "候选题状态已变化，已重新读取最新内容。";
      } else {
        error = failure.message || "更新候选状态失败。";
      }
    } finally {
      busy = false;
    }
  }

  async function confirmCandidate(candidate: ScanCandidate) {
    if (!scan || confirmBusyId) return;
    confirmBusyId = candidate.id;
    error = "";
    try {
      scan = await confirmScanCandidate(scan.id, candidate.id, candidate.version ?? 0);
      if (selectedCandidateId === candidate.id) {
        syncEditor(scan.candidates.find((item) => item.id === candidate.id) || null);
      }
      status = "候选题已确认，可以导入。";
    } catch (cause) {
      const failure = cause as { status?: number; message?: string; code?: string };
      if (failure.status === 409 || failure.code === "VERSION_CONFLICT") {
        await refreshScanAfterConflict();
        error = "候选题已被修改，已重新读取最新内容，请重新确认。";
      } else if (failure.code === "CANDIDATE_BLOCKED" || failure.status === 422) {
        error = "这道候选题还有未解决的阻塞项，先处理阻塞项再确认。";
      } else {
        error = failure.message || "确认候选题失败，请重试。";
      }
    } finally {
      confirmBusyId = 0;
    }
  }

  async function confirmAllPending() {
    if (!scan || bulkConfirmBusy) return;
    const pending = scan.candidates.filter(
      (candidate) =>
        reviewStatusOf(candidate) === "pending" &&
        canConfirmCandidate(candidate) &&
        !candidate.importedQuestionId
    );
    if (!pending.length) {
      error = "没有可确认的候选题；存在阻塞项的候选题需要先处理。";
      return;
    }
    bulkConfirmBusy = true;
    error = "";
    let confirmed = 0;
    let failed = 0;
    try {
      for (const candidate of pending) {
        try {
          scan = await confirmScanCandidate(scan.id, candidate.id, candidate.version ?? 0);
          confirmed += 1;
        } catch {
          failed += 1;
        }
      }
      if (selectedCandidateId) {
        syncEditor(scan.candidates.find((item) => item.id === selectedCandidateId) || null);
      }
      status = failed
        ? `已确认 ${confirmed} 道，${failed} 道失败（可能存在阻塞项或已被修改）。`
        : `已确认 ${confirmed} 道候选题。`;
    } finally {
      bulkConfirmBusy = false;
    }
  }

  function toggleMerge(candidate: ScanCandidate) {
    mergeIds = mergeIds.includes(candidate.id)
      ? mergeIds.filter((id) => id !== candidate.id)
      : [...mergeIds, candidate.id];
  }

  async function mergeSelected() {
    if (!scan || mergeIds.length < 2) {
      error = "并题至少需要选择两道候选题。";
      return;
    }
    const targets = scan.candidates.filter((candidate) => mergeIds.includes(candidate.id));
    const primary = [...targets].sort((left, right) => left.candidateNo - right.candidateNo)[0];
    const others = targets.filter((candidate) => candidate.id !== primary.id);
    busy = true;
    error = "";
    try {
      scan = await mergeScanCandidate(
        scan.id,
        primary.id,
        primary.version ?? 0,
        others.map((candidate) => candidate.id)
      );
      mergeIds = [];
      mergeMode = false;
      selectedCandidateId = primary.id;
      syncEditor(scan.candidates.find((item) => item.id === primary.id) || null);
      status = "并题完成，合并后的候选题需要重新确认。";
    } catch (cause) {
      const failure = cause as { status?: number; message?: string; code?: string };
      if (failure.status === 409 || failure.code === "VERSION_CONFLICT") {
        await refreshScanAfterConflict();
        error = "候选题已被修改，已重新读取最新内容，请重新选择并题。";
      } else {
        error = failure.message || "并题失败，请确认这两道题来自同一次扫描。";
      }
    } finally {
      busy = false;
    }
  }

  function openSplit() {
    if (!selectedCandidate) return;
    splitOpen = true;
    splitRegions = [];
    splitDraft = null;
    failureFocus = null;
  }

  function splitPointerDown(event: PointerEvent) {
    if (!selectedCandidate) return;
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (!box.width || !box.height) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    splitDraft = {
      x: (event.clientX - box.left) / box.width,
      y: (event.clientY - box.top) / box.height,
      width: 0,
      height: 0
    };
  }

  function splitPointerMove(event: PointerEvent) {
    if (!splitDraft) return;
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (!box.width || !box.height) return;
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    splitDraft = {
      x: Math.min(splitDraft.x, x),
      y: Math.min(splitDraft.y, y),
      width: Math.abs(x - splitDraft.x),
      height: Math.abs(y - splitDraft.y)
    };
  }

  function splitPointerUp() {
    if (!splitDraft) return;
    const draft = splitDraft;
    splitDraft = null;
    if (draft.width < 0.05 || draft.height < 0.03) return;
    splitRegions = [...splitRegions, draft];
  }

  async function submitSplit() {
    if (!scan || !selectedCandidate) return;
    if (splitRegions.length < 2) {
      error = "请至少框出两道子题的答题区域。";
      return;
    }
    const base = selectedCandidate.region;
    const absolute = splitRegions.map((region) => ({
      x: base.x + region.x * base.width,
      y: base.y + region.y * base.height,
      width: region.width * base.width,
      height: region.height * base.height
    }));
    splitBusy = true;
    error = "";
    try {
      scan = await splitScanCandidate(
        scan.id,
        selectedCandidate.id,
        selectedCandidate.version ?? 0,
        absolute
      );
      splitOpen = false;
      splitRegions = [];
      selectedCandidateId = scan.candidates[0]?.id ?? null;
      syncEditor(scan.candidates[0] ?? null);
      status = "拆题完成，拆出的候选题需要逐题确认。";
    } catch (cause) {
      const failure = cause as { status?: number; message?: string; code?: string };
      if (failure.status === 409 || failure.code === "VERSION_CONFLICT") {
        await refreshScanAfterConflict();
        error = "候选题已被修改，已重新读取最新内容，请重新框选。";
      } else {
        error = failure.message || "拆题失败，请重试。";
      }
    } finally {
      splitBusy = false;
    }
  }

  async function analyzeSelected() {
    if (!scan || analyzeBusy || !discoveredSelected.length) return;
    importSummary = "";
    await runAnalyze(
      scan.id,
      discoveredSelected.map((candidate) => candidate.id)
    );
  }

  /** 第一步确认题框后，才进入第二步的题目内容分析。 */
  async function confirmRegionsAndAnalyze() {
    if (!scan) return;
    const ids = (discoveredSelected.length ? discoveredSelected : regionsTargets).map(
      (candidate) => candidate.id
    );
    if (!ids.length) {
      error = "请先勾选需要录入的题目。";
      return;
    }
    if (
      importGroupMode === "existing" &&
      (!/^\d+$/.test(importGroupId.trim()) || Number(importGroupId) < 1)
    ) {
      error = "请输入有效的现有题组编号。";
      return;
    }
    if (importGroupMode === "new" && !importGroupTitle.trim()) {
      error = "新建题组需要填写标题。";
      return;
    }
    error = "";
    importSummary = "";
    await runAnalyze(scan.id, ids);
  }

  function addImportTag() {
    const value = importTagDraft;
    const problem = validateTagName(value);
    if (problem) {
      error = problem;
      return;
    }
    if (importTags.length >= 5) {
      error = "导入标签最多 5 个。";
      return;
    }
    const normalized = normalizeTagName(value);
    if (importTags.some((tag) => tag.toLowerCase() === normalized.toLowerCase())) {
      error = "这个标签已经添加了。";
      return;
    }
    importTags = [...importTags, normalized];
    importTagDraft = "";
    error = "";
  }

  function handleImportTagKeydown(event: KeyboardEvent) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    addImportTag();
  }

  async function importSelected() {
    if (!scan || importBusy) return;
    const targets = importableCandidates;
    const ids = targets.map((candidate) => candidate.id);
    if (!ids.length) {
      const unconfirmed = scan.candidates.filter(
        (candidate) => reviewStatusOf(candidate) === "pending" && candidate.selected
      ).length;
      error = unconfirmed
        ? "所选候选题还没有确认，先逐题确认后才能导入。"
        : "没有可导入的候选题：请确认所选候选题，并处理其中的阻塞项。";
      return;
    }
    const expectedVersions: Record<string, number> = {};
    for (const candidate of targets) {
      expectedVersions[String(candidate.id)] = candidate.version ?? 0;
    }
    importBusy = true;
    error = "";
    importSummary = "";
    importFailures = [];
    try {
      const result = await importScan(scan.id, {
        candidateIds: ids,
        expectedVersions,
        tags: importTags,
        ...(importGroupMode === "existing"
          ? { questionGroupId: Number(importGroupId) }
          : importGroupMode === "new"
            ? {
                createGroup: true,
                groupTitle: importGroupTitle.trim(),
                groupType: importGroupType
              }
            : importGroupMode === "none"
              ? { createGroup: false }
              : {})
      });
      if (result.failedCount === 0) {
        onimported({ scanId: scan.id, importedCount: result.successCount });
        return;
      }
      scan = result.scan;
      importSummary = `导入完成：成功 ${result.successCount} 道，失败 ${result.failedCount} 道。失败项保留在候选中，可修正后重新导入。`;
      importFailures = result.results
        .filter((item) => item.status === "failed")
        .map((item) => ({
          candidateId: item.candidateId,
          status: item.status,
          errorCode: item.errorCode,
          error: item.error
        }));
      const current =
        scan.candidates.find((item) => item.id === selectedCandidateId) ||
        scan.candidates.find((item) => !item.importedQuestionId) ||
        null;
      selectedCandidateId = current?.id ?? null;
      syncEditor(current);
    } catch (cause) {
      const failure = cause as { message?: string; code?: string; status?: number };
      if (failure.status === 409 || failure.code === "VERSION_CONFLICT") {
        await refreshScanAfterConflict();
        error = "候选题版本已变化（可能在其他页面修改过），已重新读取最新内容，请核对后重新导入。";
      } else if (failure.code === "CANDIDATE_NOT_CONFIRMED") {
        error = "还有候选题未确认，确认后才能导入。";
      } else if (failure.code === "CANDIDATE_BLOCKED") {
        error = "所选候选题存在未解决的阻塞项，先处理阻塞项再导入。";
      } else {
        error = failure.message || "导入失败，请检查选择后重试。";
      }
    } finally {
      importBusy = false;
    }
  }

  /** 从候选的 OCR 证据块中汇总写作类型（印刷/手写）与置信度。 */
  function candidateWritingInfo(candidate: ScanCandidate) {
    const blocks = (candidate.sourceBlocks || []) as Array<{
      writingType?: string;
      writingTypeConfidence?: number | null;
      segments?: unknown[];
    }>;
    const types = blocks
      .map((block) => block.writingType)
      .filter((value): value is string => Boolean(value) && value !== "unknown");
    const handwritten = types.includes("handwritten") || types.includes("mixed");
    const confidenceValues = blocks
      .map((block) => block.writingTypeConfidence)
      .filter((value): value is number => typeof value === "number");
    return {
      known: types.length > 0,
      handwritten,
      label: types.includes("handwritten")
        ? "手写"
        : types.includes("mixed")
          ? "印刷 + 手写"
          : types.includes("printed")
            ? "印刷"
            : "未判定",
      confidence: confidenceValues.length ? Math.min(...confidenceValues) : null
    };
  }

  function close() {
    if (busy || importBusy) return;
    if (attachment && !scan) {
      void deleteAttachment(attachment.id).catch(() => {});
    }
    revokeImage();
    onclose();
  }
</script>

{#snippet scanProgressCard(overlay: boolean)}
  {#if scan}
    <div class="scan-progress" class:is-overlay={overlay} role="status">
      <span class="spinner" aria-hidden="true"></span>
      <div>
        <strong>{pollNote || analyzeNote || "正在后台分析候选题…"}</strong>
        <p>
          阶段 {stageLabel(scanStage || scan.stage)}
          · 已完成 {scanPercent}%
          {#if scan.progress?.current !== undefined && scan.progress?.total !== undefined}
            · {scan.progress.current}/{scan.progress.total}
          {/if}
          · 已分析 {scan.analyzedCount ?? 0} / {scan.candidateCount ?? 0} 道
        </p>
        {#if overlay}
          <div
            class="overlay-track"
            role="progressbar"
            aria-valuemin="0"
            aria-valuemax="100"
            aria-valuenow={scanPercent}
          >
            <div class="overlay-bar" style:width={`${scanPercent}%`}></div>
          </div>
        {/if}
      </div>
      <button
        type="button"
        class={overlay ? "overlay-button" : "secondary-button compact"}
        disabled={cancelBusy}
        onclick={cancelCurrentScan}
      >{cancelBusy ? "取消中…" : "取消任务"}</button>
    </div>
  {/if}
{/snippet}

<div class="scan-backdrop" role="presentation">
  <section class="scan-dialog" role="dialog" aria-modal="true" aria-labelledby="scan-title">
    <header class="scan-head">
      <div>
        <p class="scan-kicker">拍照录入{subject ? ` · ${subjectLabel(subject)}` : ""}</p>
        <h2 id="scan-title">
          {step === "candidates" ? "候选题目确认" : "拍照 / 图片 OCR"}
        </h2>
      </div>
      <button type="button" class="icon-button" aria-label="关闭拍照录入" onclick={close}>×</button>
    </header>

    <div class="scan-body">
      {#if step === "upload"}
        <button type="button" class="upload-zone" onclick={chooseFile}>
          <span class="upload-mark" aria-hidden="true">＋</span>
          <strong>选择或拍摄一张作业页</strong>
          <span>一次只处理一张图片，支持 JPG / PNG / WebP，最大 8 MB</span>
        </button>
        {#if error}<p class="scan-error" role="alert">{error}</p>{/if}
        <p class="scan-footnote">图片只用于内部 OCR；题目文字和坐标会进入候选分析，不会直接创建正式题目。</p>
      {:else if step === "processing"}
        <div class="box-toolbar">
          <div>
            <h3>后台正在识别这张作业页</h3>
            <p>
              {status || "正在上传图片…"}
              {#if busy && elapsedSeconds > 0}
                <span class="elapsed">已等待 {elapsedSeconds}s</span>
              {/if}
            </p>
          </div>
          <div class="box-toolbar-actions">
            <button
              type="button"
              class="secondary-button compact"
              disabled={busy}
              onclick={() => resetToUpload(true)}
            >换一张图</button>
          </div>
        </div>

        <div class="processing-stage">
          {#if imageUrl}
            <div class="processing-canvas">
              <img src={imageUrl} alt="待识别作业页" />
              <div class="processing-overlay" role="status" aria-live="polite">
                {#if scanProcessing}<span class="spinner" aria-hidden="true"></span>{/if}
                <strong>{pollNote || (scan ? stageLabel(scan.stage) : "正在上传图片…")}</strong>
                {#if scan}
                  <p>
                    {stageLabel(scan.stage)} · {scanPercent}%
                    {#if scan.progress?.current !== undefined && scan.progress?.total !== undefined}
                      · {scan.progress.current}/{scan.progress.total}
                    {/if}
                  </p>
                  <div
                    class="overlay-track"
                    role="progressbar"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    aria-valuenow={scanPercent}
                  >
                    <div class="overlay-bar" style:width={`${scanPercent}%`}></div>
                  </div>
                {:else}
                  <p>{status || "正在上传图片…"}</p>
                  <div class="overlay-track"><div class="overlay-bar indeterminate"></div></div>
                {/if}
                {#if scan && scanProcessing}
                  <div class="overlay-actions">
                    <button
                      type="button"
                      class="overlay-button"
                      disabled={cancelBusy}
                      onclick={cancelCurrentScan}
                    >{cancelBusy ? "取消中…" : "取消任务"}</button>
                  </div>
                {/if}
              </div>
            </div>
          {:else}
            <div class="processing-placeholder" role="status">
              <span class="spinner" aria-hidden="true"></span>
              <strong>{status || "正在上传图片…"}</strong>
            </div>
          {/if}
        </div>

        {#if error}
          <p class="scan-error" role="alert">{error}</p>
          <div class="error-actions">
            {#if attachment}
              <button
                type="button"
                class="primary-button compact"
                disabled={busy}
                onclick={retryScan}
              >重试识别</button>
            {/if}
            <button
              type="button"
              class="secondary-button compact"
              disabled={busy}
              onclick={() => resetToUpload(true)}
            >重新选择图片</button>
          </div>
        {/if}
      {:else if step === "candidates" && scan}
        <div class="scan-meta">
          <div>
            <span class="scan-chip">扫描 #{scan.id}</span>
            <span class="scan-chip">学科 {subjectLabel(scan.subject)}</span>
            <span class="scan-chip">{scan.candidateCount} 道候选</span>
            <span class="scan-chip">
              {candidatePhase === "regions" ? "第 1 步 · 确认题框" : "第 2 步 · 核对题干"}
            </span>
            {#if candidatePhase === "regions"}
              <span class="scan-chip">已选 {selectedCount} 道</span>
            {:else}
              <span class="scan-chip">已确认 {confirmedCount} 道</span>
              <span class="scan-chip">可导入 {scan.importableCount ?? importableCount} 道</span>
            {/if}
            {#if candidatePhase === "analysis" && blockedTotal}
              <span class="scan-chip danger">阻塞 {blockedTotal}</span>
            {/if}
            {#if candidatePhase === "analysis" && warnedTotal}
              <span class="scan-chip warn">提醒 {warnedTotal}</span>
            {/if}
          </div>
          <span class="scan-expiry">
            有效至 {new Date(scan.expiresAt).toLocaleString("zh-CN", {
              month: "numeric",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit"
            })}
          </span>
        </div>

        {#if scanProcessing && candidatePhase === "analysis"}
          {@render scanProgressCard(false)}
        {/if}

        {#if scan.status === "failed" && scan.errorMessage}
          <p class="scan-error" role="alert">{scan.errorMessage}</p>
        {/if}

        {#if status && !scanProcessing}
          <p class="scan-hint" role="status">{status}</p>
        {/if}
        {#if pollNote && !scanProcessing}
          <p class="scan-hint" role="status">{pollNote}</p>
        {/if}

        {#if candidatePhase === "analysis"}
          <div class="candidate-toolbar">
            <div class="candidate-bulk">
              <button
                type="button"
                class="text-button"
                disabled={analyzeBusy}
                onclick={() => (candidatePhase = "regions")}
              >返回调整题框</button>
              <button
                type="button"
                class="text-button"
                disabled={analyzeBusy || !discoveredSelected.length}
                onclick={analyzeSelected}
              >{analyzeBusy ? "分析中…" : `重新分析题目${discoveredSelected.length ? `（${discoveredSelected.length}）` : ""}`}</button>
            </div>
            <div class="candidate-bulk">
              <button
                type="button"
                class="secondary-button compact"
                disabled={bulkConfirmBusy || !pendingConfirmCount || scanProcessing}
                onclick={confirmAllPending}
              >{bulkConfirmBusy ? "确认中…" : `确认全部待确认（${pendingConfirmCount}）`}</button>
            </div>
          </div>
        {/if}

        {#if candidatePhase === "regions"}
          <div class="select-mode-bar">
            <span>选题方式</span>
            <div class="select-mode-group" role="group" aria-label="选题方式">
              <button
                type="button"
                class:active={selectMode === "box"}
                onclick={() => (selectMode = "box")}
              >框选题</button>
              <button
                type="button"
                class:active={selectMode === "list"}
                onclick={() => (selectMode = "list")}
              >列表选题</button>
            </div>
            <span class="select-mode-tip">
              {selectMode === "box"
                ? "勾选题框右下角复选框选中，拖动题框与四角可调整范围"
                : "勾选列表左侧方框选择题目"}
            </span>
          </div>

          {#if selectMode === "box"}
            <section class="box-select" aria-label="确认题框范围">
              {#if pageImageUrl}
                <div class="box-select-stage" class:is-processing={scanProcessing}>
                  <CandidateBoxEditor
                    imageUrl={pageImageUrl}
                    imageAlt="作业页原图"
                    items={boxItems}
                    disabled={Boolean(selectionBusy) || Boolean(regionBusyId) || scanProcessing}
                    onregion={handleBoxRegion}
                    oncommit={commitBoxRegion}
                    ontoggle={handleBoxToggle}
                    onfocusitem={(id) => {
                      const target = scan?.candidates.find((candidate) => candidate.id === id);
                      if (target) openCandidate(target);
                    }}
                  />
                  {#if scanProcessing}
                    {@render scanProgressCard(true)}
                  {/if}
                </div>
              {:else}
                <p class="scan-hint">这次扫描没有原图，请切换到列表选题。</p>
              {/if}
              <p class="box-hint">
                已选 {selectedCount} / {scan.candidateCount} 道；确认题框后才会分析题干与答案。
                {#if regionBusyId}正在保存题框范围…{/if}
              </p>
            </section>
          {/if}
        {/if}

        {#if candidatePhase === "analysis" || selectMode === "list"}
          <div
            class="candidate-layout"
            class:box-mode={candidatePhase === "regions" && selectMode === "box"}
          >
          {#if candidatePhase === "analysis" || selectMode === "list"}
          <aside class="candidate-list" aria-label="候选题目列表">
            {#each scan.candidates as candidate (candidate.id)}
              <article
                class="candidate-item"
                class:active={candidate.id === selectedCandidateId}
                class:excluded={candidate.status === "excluded"}
              >
                <label class="candidate-check" onpointerdown={(event) => event.stopPropagation()}>
                  {#if mergeMode}
                    <input
                      type="checkbox"
                      checked={mergeIds.includes(candidate.id)}
                      disabled={Boolean(candidate.importedQuestionId)}
                      aria-label={`选择候选 ${candidate.candidateNo} 参与并题`}
                      onchange={() => toggleMerge(candidate)}
                    />
                  {:else}
                    <input
                      type="checkbox"
                      checked={candidate.selected}
                      disabled={reviewStatusOf(candidate) === "excluded" || Boolean(candidate.importedQuestionId) || Boolean(selectionBusy)}
                      aria-label={`选择候选 ${candidate.candidateNo}`}
                      onchange={(event) =>
                        selectCandidate(candidate, (event.currentTarget as HTMLInputElement).checked)}
                    />
                  {/if}
                </label>
                <button
                  type="button"
                  class="candidate-main"
                  onclick={() => openCandidate(candidate)}
                >
                  <span class="candidate-thumb">
                    {#if candidate.imageUrl}
                      <img src={candidate.imageUrl} alt={`候选 ${candidate.candidateNo} 裁剪图`} />
                    {:else}
                      <span class="thumb-fallback">题</span>
                    {/if}
                  </span>
                  <span class="candidate-copy">
                    <span class="candidate-headline">
                      <strong>第 {candidate.candidateNo} 题</strong>
                      <em class={`status-tag ${statusTone(candidate)}`}>{candidateStatus(candidate)}</em>
                    </span>
                    <span class="candidate-text">
                      {candidatePhase === "analysis"
                        ? candidate.text || "（未识别到题干）"
                        : candidate.region
                          ? "已框出题目范围，确认后分析题干"
                          : "（未识别到题干）"}
                    </span>
                    <span class="candidate-sub">
                      {TYPE_LABELS[candidate.questionType] || candidate.questionType}
                      {#if supportsCalculationLayout(candidate.questionType) && candidate.calculationLayout}
                        <span>· {calculationLayoutLabel(candidate.calculationLayout)}</span>
                      {/if}
                      {#if candidate.suspectedWrong}<span class="wrong-mark">疑似错题</span>{/if}
                      {#if candidate.importedQuestionId}<span>已导入 #{candidate.importedQuestionId}</span>{/if}
                      {#if blockersOf(candidate).length}
                        <span class="wrong-mark">阻塞 {blockersOf(candidate).length}</span>
                      {/if}
                      {#if warningsOf(candidate).length}
                        <span class="warn-mark">提醒 {warningsOf(candidate).length}</span>
                      {/if}
                      {#if candidate.solutionPending}
                        <span class="solution-mark">解题待补</span>
                      {/if}
                    </span>
                  </span>
                </button>
              </article>
            {:else}
              <div class="candidate-empty">没有生成候选题，可关闭后换一张更清晰的图片。</div>
            {/each}
          </aside>
          {/if}

          <section class="candidate-detail" aria-label="候选详情">
            {#if candidatePhase !== "analysis"}
              <div class="candidate-empty">
                先确认题框范围，再点底部“分析已选题目”进入题干与答案核对。
              </div>
            {:else if selectedCandidate && candidateEdit}
              <div class="detail-head">
                <div>
                  <h3>第 {selectedCandidate.candidateNo} 题</h3>
                  <p>
                    {candidateStatus(selectedCandidate)}
                    {#if selectedCandidate.confidence !== null}
                      · 置信度 {Math.round((selectedCandidate.confidence || 0) * 100)}%
                    {/if}
                    {#if typeof selectedCandidate.version === "number"}
                      · v{selectedCandidate.version}
                    {/if}
                  </p>
                </div>
                <div class="detail-head-actions">
                  <button
                    type="button"
                    class="text-button"
                    onclick={() => {
                      mergeMode = !mergeMode;
                      mergeIds = [];
                    }}
                  >{mergeMode ? "退出并题" : "并题"}</button>
                  <button
                    type="button"
                    class="text-button"
                    disabled={busy || Boolean(selectedCandidate.importedQuestionId)}
                    onclick={openSplit}
                  >拆题</button>
                  <button
                    type="button"
                    class="text-button danger"
                    disabled={busy || Boolean(selectedCandidate.importedQuestionId)}
                    onclick={() => toggleExclude(selectedCandidate)}
                  >{reviewStatusOf(selectedCandidate) === "excluded" ? "恢复候选" : "排除候选"}</button>
                </div>
              </div>

              {#if solutionPendingNow}
                <div class="solution-pending" role="status">
                  <strong>解题思路或步骤待补充</strong>
                  <span>可在下方编辑后保存候选，不会影响学生掌握状态。</span>
                </div>
              {/if}

              {#if mergeMode}
                <div class="merge-bar">
                  <span>已选 {mergeIds.length} 道候选题参与并题</span>
                  <button
                    type="button"
                    class="primary-button compact"
                    disabled={busy || mergeIds.length < 2}
                    onclick={mergeSelected}
                  >合并所选候选题</button>
                </div>
              {/if}

              {#if selectedCandidate.imageUrl}
                <div class="candidate-preview-wrap">
                  <img
                    class="candidate-preview"
                    src={selectedCandidate.imageUrl}
                    alt={`候选 ${selectedCandidate.candidateNo}`}
                  />
                  {#if failureFocus?.target?.region}
                    <span
                      class="failure-region"
                      style={`left:${(failureFocus.target.region.x - selectedCandidate.region.x) / (selectedCandidate.region.width || 1) * 100}%;top:${(failureFocus.target.region.y - selectedCandidate.region.y) / (selectedCandidate.region.height || 1) * 100}%;width:${failureFocus.target.region.width / (selectedCandidate.region.width || 1) * 100}%;height:${failureFocus.target.region.height / (selectedCandidate.region.height || 1) * 100}%`}
                    ></span>
                  {/if}
                </div>
              {/if}

              {#if splitOpen}
                <section class="split-panel" aria-label="拆题框选">
                  <header>
                    <div>
                      <h4>拆题：在下方候选图片上框出每道子题</h4>
                      <p>已框 {splitRegions.length} 块，至少 2 块。框选后可逐块调整，确认后拆成独立候选题。</p>
                    </div>
                    <div class="split-actions">
                      <button
                        type="button"
                        class="text-button"
                        onclick={() => (splitRegions = splitRegions.slice(0, -1))}
                        disabled={!splitRegions.length || splitBusy}
                      >撤销上一块</button>
                      <button
                        type="button"
                        class="secondary-button compact"
                        onclick={() => {
                          splitOpen = false;
                          splitRegions = [];
                        }}
                      >取消</button>
                      <button
                        type="button"
                        class="primary-button compact"
                        disabled={splitBusy || splitRegions.length < 2}
                        onclick={submitSplit}
                      >{splitBusy ? "拆分中…" : "确认拆题"}</button>
                    </div>
                  </header>
                  {#if selectedCandidate.imageUrl}
                    <div
                      class="split-stage"
                      role="presentation"
                      onpointerdown={splitPointerDown}
                      onpointermove={splitPointerMove}
                      onpointerup={splitPointerUp}
                    >
                      <img src={selectedCandidate.imageUrl} alt={`候选 ${selectedCandidate.candidateNo} 拆题区域`} />
                      {#each splitRegions as region, index}
                        <span
                          class="split-box"
                          style={`left:${region.x * 100}%;top:${region.y * 100}%;width:${region.width * 100}%;height:${region.height * 100}%`}
                        >{index + 1}</span>
                      {/each}
                      {#if splitDraft}
                        <span
                          class="split-box draft"
                          style={`left:${splitDraft.x * 100}%;top:${splitDraft.y * 100}%;width:${splitDraft.width * 100}%;height:${splitDraft.height * 100}%`}
                        ></span>
                      {/if}
                    </div>
                  {/if}
                </section>
              {/if}

              {#if selectedCandidate.pendingReasons.length}
                <div class="pending-reasons">
                  {#each selectedCandidate.pendingReasons as reason}
                    <span>{reason}</span>
                  {/each}
                </div>
              {/if}

              {@const writing = candidateWritingInfo(selectedCandidate)}
              <div class="ocr-signals-inline" aria-label="OCR 书写类型信号">
                <span class={`signal-tag ${writing.handwritten ? "warn" : writing.known ? "ok" : ""}`}>
                  书写类型：{writing.label}
                  {#if writing.confidence !== null}
                    · {Math.round(writing.confidence * 100)}%
                  {/if}
                </span>
                {#if writing.handwritten}
                  <span class="signal-warn">检测到手写内容，请确认手写答案没有被漏识别</span>
                {/if}
                {#if !writing.known}
                  <span class="signal-meta">服务端未给出书写类型判定，按印刷+人工核对处理</span>
                {/if}
                {#if selectedCandidate.warningCount}
                  <span class="signal-meta">提醒 {selectedCandidate.warningCount} 项</span>
                {/if}
                {#if selectedCandidate.unresolvedBlockerCount}
                  <span class="signal-reason">阻塞 {selectedCandidate.unresolvedBlockerCount} 项</span>
                {/if}
              </div>

              {#if selectedCandidate.recognitionError}
                <p class="scan-error" role="alert">识别失败原因：{selectedCandidate.recognitionError}</p>
              {/if}

              {#if selectedCandidate.failures?.length}
                <section class="failure-panel" aria-label="候选题失败项">
                  <header>
                    <h4>识别与校验问题</h4>
                    <p>阻塞项必须处理后才能确认；提醒项可以确认后继续，但请人工核对。</p>
                  </header>
                  <ul>
                    {#each selectedCandidate.failures as failure}
                      <li class={`failure-item ${failure.severity}`}>
                        <button type="button" class="failure-main" onclick={() => focusFailure(failure)}>
                          <span class={`failure-severity ${failure.severity}`}>
                            {failure.severity === "blocker" ? "阻塞" : "提醒"}
                          </span>
                          <strong>{failureLabel(failure)}</strong>
                          {#if failureTargetLabel(failure)}
                            <span class="failure-target">· {failureTargetLabel(failure)}</span>
                          {/if}
                          {#if failure.message && failure.message !== failureLabel(failure)}
                            <span class="failure-message">{failure.message}</span>
                          {/if}
                          {#if failure.resolution}
                            <span class="failure-resolution">处理建议：{failure.resolution}</span>
                          {/if}
                        </button>
                      </li>
                    {/each}
                  </ul>
                </section>
              {/if}

              <label class="field">
                <span>题干</span>
                <textarea
                  data-scan-field="text"
                  bind:value={candidateEdit.text}
                  rows="4"
                  maxlength="5000"
                ></textarea>
              </label>

              {#if selectedCandidate.groupTitle}
                <p class="candidate-group-note">
                  题组：{selectedCandidate.groupTitle}
                  {#if selectedCandidate.groupPosition}
                    · 第 {selectedCandidate.groupPosition} 题
                  {/if}
                </p>
              {/if}

              <div
                class="field-row"
                class:three={supportsCalculationLayout(candidateEdit.questionType)}
              >
                <label class="field">
                  <span>题型</span>
                  <select
                    value={candidateEdit.questionType}
                    onchange={(event) =>
                      changeCandidateType(
                        event.currentTarget.value as QuestionType
                      )}
                  >
                    {#each QUESTION_TYPES as type}
                      <option value={type.value}>{type.label}</option>
                    {/each}
                  </select>
                </label>
                {#if supportsCalculationLayout(candidateEdit.questionType)}
                  <label class="field">
                    <span>计算形式</span>
                    <select
                      value={candidateEdit.calculationLayout ?? ""}
                      onchange={(event) =>
                        changeCandidateLayout(
                          (event.currentTarget.value as CalculationLayout) || null
                        )}
                    >
                      <option value="">未选择</option>
                      {#each CALCULATION_LAYOUTS as layout}
                        <option value={layout.value}>{layout.label}</option>
                      {/each}
                    </select>
                  </label>
                {/if}
                <label class="field">
                  <span>学生答案</span>
                  <textarea
                    data-scan-field="studentAnswer"
                    bind:value={candidateEdit.studentAnswer}
                    rows="2"
                    maxlength="2000"
                  ></textarea>
                </label>
              </div>

              <label class="field">
                <span>解题思路</span>
                <textarea
                  data-scan-field="solutionThought"
                  bind:value={candidateEdit.solutionThought}
                  rows="3"
                  maxlength="3000"
                  placeholder="概括这道题的解题思路"
                ></textarea>
              </label>

              <div
                class="field solution-steps-field"
                data-scan-field="solutionSteps"
                tabindex="-1"
              >
                <div class="solution-steps-head">
                  <div>
                    <span>解题步骤</span>
                    <small>按实际解题顺序排列</small>
                  </div>
                  <button
                    type="button"
                    class="text-button"
                    disabled={busy || candidateEdit.solutionSteps.length >= 50}
                    onclick={addCandidateSolutionStep}
                  >添加步骤</button>
                </div>
                {#if candidateEdit.solutionSteps.length}
                  <ol class="solution-step-list">
                    {#each candidateEdit.solutionSteps as step, index (step.key)}
                      <li>
                        <span class="solution-step-no">{index + 1}</span>
                        <textarea
                          data-scan-field={index === 0 ? "solutionSteps" : undefined}
                          bind:value={step.text}
                          rows="2"
                          maxlength="2000"
                          aria-label={`解题步骤 ${index + 1}`}
                        ></textarea>
                        <div class="solution-step-actions">
                          <button
                            type="button"
                            class="text-button"
                            disabled={busy || index === 0}
                            onclick={() => moveCandidateSolutionStep(index, -1)}
                          >上移</button>
                          <button
                            type="button"
                            class="text-button"
                            disabled={busy || index === candidateEdit.solutionSteps.length - 1}
                            onclick={() => moveCandidateSolutionStep(index, 1)}
                          >下移</button>
                          <button
                            type="button"
                            class="text-button danger"
                            disabled={busy}
                            onclick={() => removeCandidateSolutionStep(index)}
                          >删除</button>
                        </div>
                      </li>
                    {/each}
                  </ol>
                {:else}
                  <p class="parts-empty">还没有解题步骤。</p>
                {/if}
              </div>

              <label class="field">
                <span>最终答案</span>
                <textarea
                  data-scan-field="answer"
                  bind:value={candidateEdit.answer}
                  rows="2"
                  maxlength="2000"
                  placeholder="最终答案汇总；各问题答案在下方分别维护"
                ></textarea>
              </label>

              {#if candidateEdit.questionType === "single_choice" || candidateEdit.questionType === "multiple_choice"}
                <section class="detail-parts" aria-label="候选选择题选项">
                  <header>
                    <div>
                      <h4>选项</h4>
                      <p>选项独立保存，不拼接进题干。</p>
                    </div>
                    <button
                      type="button"
                      class="text-button"
                      disabled={busy || candidateEdit.options.length >= 12}
                      onclick={addCandidateOption}
                    >添加选项</button>
                  </header>
                  {#each candidateEdit.options as option, index (option.key)}
                    <div class="candidate-option-row">
                      <input
                        bind:value={option.label}
                        maxlength="8"
                        aria-label={`第 ${index + 1} 个选项标号`}
                      />
                      <input
                        bind:value={option.text}
                        maxlength="2000"
                        aria-label={`选项 ${option.label || index + 1}`}
                      />
                      <button
                        type="button"
                        class="text-button danger"
                        disabled={busy}
                        onclick={() => removeCandidateOption(index)}
                      >删除</button>
                    </div>
                  {/each}
                </section>
              {/if}

              <section class="detail-parts">
                <header>
                  <div>
                    <h4>问题</h4>
                    <p>逐题修正问题与答案；保存后会回到待确认。</p>
                  </div>
                  <button
                    type="button"
                    class="text-button"
                    disabled={busy || candidateEdit.parts.length >= 20}
                    onclick={addPartToCandidate}
                  >添加问题</button>
                </header>
                {#each candidateEdit.parts as part, index (part.key)}
                  <article class="candidate-part" data-scan-part={index + 1}>
                    <div class="candidate-part-head">
                      <strong>问题 {index + 1}</strong>
                      <button
                        type="button"
                        class="text-button danger"
                        disabled={busy}
                        onclick={() => removeCandidatePart(index)}
                      >删除</button>
                    </div>
                    <div class="field-row three">
                      <label class="field">
                        <span>名称</span>
                        <input bind:value={part.label} maxlength="50" />
                      </label>
                      <label class="field">
                        <span>答案类型</span>
                        <select bind:value={part.answerType}>
                          {#each ANSWER_TYPES as type}
                            <option value={type.value}>{type.label}</option>
                          {/each}
                        </select>
                      </label>
                      <label class="field">
                        <span>学生答案</span>
                        <input bind:value={part.studentAnswer} maxlength="2000" />
                      </label>
                    </div>
                    <label class="field">
                      <span>问题题干 / 提示</span>
                      <textarea bind:value={part.prompt} rows="2" maxlength="2000"></textarea>
                    </label>
                    <label class="field">
                      <span>标准答案</span>
                      <textarea bind:value={part.suggestedAnswer} rows="2" maxlength="2000"></textarea>
                    </label>
                  </article>
                {:else}
                  <p class="parts-empty">暂无问题；多题扫描需要先逐题分析。</p>
                {/each}
              </section>

              <div class="detail-actions">
                <button
                  type="button"
                  class="secondary-button compact"
                  disabled={busy}
                  onclick={saveCandidate}
                >{busy ? "保存中…" : "保存候选修改"}</button>
                <button
                  type="button"
                  class="primary-button compact"
                  disabled={
                    confirmBusyId === selectedCandidate.id ||
                    !canConfirmCandidate(selectedCandidate) ||
                    reviewStatusOf(selectedCandidate) === "confirmed" ||
                    Boolean(selectedCandidate.importedQuestionId)
                  }
                  onclick={() => confirmCandidate(selectedCandidate)}
                >{confirmBusyId === selectedCandidate.id
                    ? "确认中…"
                    : reviewStatusOf(selectedCandidate) === "confirmed"
                      ? "已确认"
                      : blockersOf(selectedCandidate).length
                        ? "存在阻塞项，无法确认"
                        : "确认这道候选题"}</button>
              </div>
              {#if reviewStatusOf(selectedCandidate) !== "confirmed" && !blockersOf(selectedCandidate).length}
                <p class="confirm-hint">修改题干或问题后需要重新确认；未确认的候选题不能导入。</p>
              {/if}
            {:else}
              <div class="candidate-empty">在左侧选择一道候选查看详情。</div>
            {/if}
          </section>
        </div>
        {/if}

        {#if importSummary}
          <div class="import-summary" role="status">
            <strong>{importSummary}</strong>
            {#if importFailures.length}
              <ul>
                {#each importFailures as failure}
                  <li>
                    候选 #{failure.candidateId}：
                    {failure.errorCode
                      ? FAILURE_CODE_LABELS[failure.errorCode] || failure.errorCode
                      : failure.error || "导入失败"}
                    {#if failure.error && failure.errorCode}（{failure.error}）{/if}
                  </li>
                {/each}
              </ul>
            {/if}
          </div>
        {/if}
        {#if error}<p class="scan-error" role="alert">{error}</p>{/if}
      {/if}
    </div>

    {#if step === "candidates" && scan}
      <footer class="scan-foot">
        {#if candidatePhase === "regions"}
          <div class="import-tags">
            <span class="import-hint">
              第 1 步 · 确认题框：已选 {selectedCount} / {scan.candidateCount} 道题。
              确认后进入第 2 步分析题干与答案。
            </span>
          </div>
          <div class="import-actions">
            <button type="button" class="secondary-button compact" onclick={close}>关闭</button>
            <button
              type="button"
              class="primary-button compact"
              disabled={analyzeBusy || !regionsTargets.length || scanProcessing}
              onclick={confirmRegionsAndAnalyze}
            >{analyzeBusy ? "分析中…" : `分析已选题目（${regionsTargets.length}）`}</button>
          </div>
        {:else}
          <div class="import-tags">
            <span class="import-label">导入标签</span>
            <div class="tag-chip-list">
              {#each importTags as tag}
                <span class="tag-chip">
                  {tag}
                  <button
                    type="button"
                    aria-label={`移除导入标签 ${tag}`}
                    onclick={() => (importTags = importTags.filter((item) => item !== tag))}
                  >×</button>
                </span>
              {/each}
            </div>
            <input
              bind:value={importTagDraft}
              type="text"
              maxlength={MAX_TAG_LENGTH}
              placeholder="输入后回车，最多 5 个"
              disabled={importBusy || importTags.length >= 5}
              onkeydown={handleImportTagKeydown}
            />
            <label class="import-group-mode">
              <span>题组</span>
              <select bind:value={importGroupMode}>
                <option value="auto">自动处理</option>
                <option value="none">不加入题组</option>
                <option value="existing">加入现有题组</option>
                <option value="new">新建题组</option>
              </select>
            </label>
            {#if importGroupMode === "existing"}
              <input
                bind:value={importGroupId}
                type="number"
                min="1"
                step="1"
                inputmode="numeric"
                placeholder="题组编号"
                aria-label="现有题组编号"
              />
            {:else if importGroupMode === "new"}
              <input
                bind:value={importGroupTitle}
                maxlength="200"
                placeholder="题组标题"
                aria-label="新题组标题"
              />
              <select bind:value={importGroupType} aria-label="新题组类型">
                <option value="calculation_set">计算题组</option>
                <option value="reading_set">阅读题组</option>
                <option value="general">普通题组</option>
              </select>
            {/if}
            {#if pendingConfirmCount > 0}
              <span class="import-hint">还有 {pendingConfirmCount} 道待确认，确认后才能导入。</span>
            {/if}
            {#if blockedTotal > 0}
              <span class="import-hint danger">有 {blockedTotal} 个阻塞项未处理。</span>
            {/if}
          </div>
          <div class="import-actions">
            <button type="button" class="secondary-button compact" onclick={close}>关闭</button>
            <button
              type="button"
              class="primary-button compact"
              disabled={importBusy || !importableCount || scanProcessing}
              onclick={importSelected}
            >{importBusy ? "导入中…" : `导入已确认（${importableCount}）`}</button>
          </div>
        {/if}
      </footer>
    {/if}
  </section>
</div>

{#if cropAttachment}
  <QuestionCropDialog
    attachment={cropAttachment}
    confirmLabel="保存裁剪并识别"
    oncancel={cancelPendingCrop}
    onsaved={confirmCroppedImage}
  />
{/if}

<input
  bind:this={fileInput}
  class="visually-hidden"
  type="file"
  accept="image/jpeg,image/png,image/webp"
  capture="environment"
  onchange={handleFile}
/>

<style>
  .scan-backdrop {
    position: fixed;
    z-index: 105;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 18px;
    background: rgba(24, 31, 28, 0.44);
  }

  .scan-dialog {
    display: flex;
    width: min(100%, 1120px);
    max-height: 94dvh;
    flex-direction: column;
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--card);
    box-shadow: 0 28px 70px rgba(24, 31, 28, 0.3);
  }

  .scan-head {
    display: flex;
    flex: none;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    padding: 17px 20px 11px;
    border-bottom: 1px solid var(--line);
  }

  .scan-kicker {
    margin: 0 0 2px;
    color: var(--ink-soft);
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.1em;
  }

  .scan-head h2 {
    margin: 0;
    font-family: var(--display);
    font-size: 1.35rem;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  .icon-button {
    flex: none;
    width: 34px;
    height: 34px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    color: var(--ink-soft);
    background: var(--card);
    font-size: 1rem;
    cursor: pointer;
  }

  .scan-body {
    display: flex;
    min-height: 0;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    overflow-y: auto;
    padding: 14px 20px 16px;
  }

  .upload-zone {
    display: flex;
    min-height: 380px;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    border: 1px dashed var(--line-strong);
    border-radius: var(--radius-lg);
    color: var(--ink);
    background:
      radial-gradient(circle at 50% 30%, rgba(143, 208, 255, 0.14), transparent 36%),
      #fffdf9;
    cursor: pointer;
  }

  .upload-zone:hover {
    border-color: var(--math-ink);
  }

  .upload-mark {
    display: grid;
    width: 62px;
    height: 62px;
    place-items: center;
    margin-bottom: 8px;
    border-radius: 999px;
    color: var(--math-ink);
    background: var(--math-pale);
    font-size: 2rem;
    line-height: 1;
  }

  .upload-zone strong {
    font-size: 1rem;
  }

  .upload-zone span:last-child {
    color: var(--ink-soft);
    font-size: 0.78rem;
  }

  .scan-footnote {
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.72rem;
    text-align: center;
  }

  .box-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
  }

  .box-toolbar h3 {
    margin: 0;
    font-size: 1rem;
  }

  .box-toolbar p {
    max-width: 520px;
    margin: 2px 0 0;
    color: var(--ink-soft);
    font-size: 0.74rem;
  }

  .box-toolbar-actions {
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
  }

  .selected-count {
    color: var(--ink-soft);
    font-size: 0.74rem;
  }

  .elapsed {
    margin-left: 6px;
    color: var(--ink-soft);
    font-variant-numeric: tabular-nums;
  }

  .box-loading {
    display: flex;
    min-height: 280px;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    color: var(--ink-soft);
  }

  .spinner {
    width: 25px;
    height: 25px;
    border: 3px solid var(--math-pale);
    border-top-color: var(--math-ink);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  .scan-error {
    margin: 0;
    padding: 8px 10px;
    border-radius: var(--radius-sm);
    color: #a34a3b;
    background: var(--error-pale);
    font-size: 0.76rem;
  }

  .error-actions {
    display: flex;
    justify-content: flex-end;
  }

  .scan-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .scan-meta > div {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }

  .scan-chip {
    display: inline-flex;
    min-height: 24px;
    align-items: center;
    padding: 0 9px;
    border-radius: var(--radius-pill);
    color: var(--ink-soft);
    background: var(--paper-deep);
    font-size: 0.7rem;
  }

  .scan-expiry {
    color: var(--ink-soft);
    font-size: 0.7rem;
  }

  .candidate-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding-top: 8px;
    border-top: 1px solid var(--line);
  }

  .candidate-bulk {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
  }

  .text-button {
    min-height: 30px;
    padding: 0 7px;
    border: 0;
    border-radius: 6px;
    color: var(--ink-soft);
    background: transparent;
    font-size: 0.74rem;
    cursor: pointer;
  }

  .text-button:hover {
    color: var(--ink);
    background: var(--paper-deep);
  }

  .text-button.danger {
    color: #a34a3b;
  }

  .text-button:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .candidate-layout {
    display: grid;
    min-height: 0;
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    gap: 12px;
  }

  .candidate-layout.box-mode {
    grid-template-columns: minmax(0, 1fr);
  }

  .select-mode-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
    font-size: 0.82rem;
    color: var(--ink-soft);
  }

  .select-mode-group {
    display: inline-flex;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 999px;
  }

  .select-mode-group button {
    padding: 3px 12px;
    border: 0;
    background: transparent;
    color: var(--ink-soft);
    font-size: 0.8rem;
    cursor: pointer;
  }

  .select-mode-group button.active {
    background: var(--ink);
    color: #fff;
  }

  .select-mode-tip {
    font-size: 0.78rem;
  }

  .box-select {
    margin-bottom: 10px;
  }

  .box-select-stage {
    position: relative;
  }

  .box-select-stage.is-processing::after {
    position: absolute;
    z-index: 6;
    inset: 0;
    border-radius: var(--radius-md);
    background: rgba(16, 24, 20, 0.46);
    backdrop-filter: blur(1.5px);
    -webkit-backdrop-filter: blur(1.5px);
    content: "";
    cursor: wait;
  }

  .box-hint {
    margin: 6px 2px 0;
    color: var(--ink-soft);
    font-size: 0.78rem;
  }

  .candidate-list {
    display: flex;
    min-height: 0;
    max-height: 54dvh;
    flex-direction: column;
    gap: 7px;
    overflow-y: auto;
    padding-right: 4px;
  }

  .candidate-item {
    display: flex;
    gap: 7px;
    padding: 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: #fffdf9;
  }

  .candidate-item.active {
    border-color: rgba(31, 111, 166, 0.32);
    box-shadow: inset 0 0 0 2px rgba(143, 208, 255, 0.16);
  }

  .candidate-item.excluded {
    opacity: 0.56;
  }

  .candidate-check {
    display: flex;
    align-items: center;
    padding-left: 2px;
  }

  .candidate-check input {
    width: 18px;
    height: 18px;
    accent-color: var(--math-ink);
  }

  .candidate-main {
    display: flex;
    min-width: 0;
    flex: 1;
    align-items: flex-start;
    gap: 8px;
    padding: 0;
    border: 0;
    background: transparent;
    text-align: left;
    cursor: pointer;
  }

  .candidate-thumb {
    display: grid;
    flex: none;
    width: 54px;
    height: 48px;
    overflow: hidden;
    place-items: center;
    border-radius: 7px;
    background: var(--paper-deep);
  }

  .candidate-thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .thumb-fallback {
    color: var(--ink-soft);
    font-size: 0.8rem;
  }

  .candidate-copy {
    display: flex;
    min-width: 0;
    flex: 1;
    flex-direction: column;
    gap: 2px;
  }

  .candidate-headline {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .candidate-headline strong {
    font-size: 0.8rem;
  }

  .status-tag {
    flex: none;
    padding: 1px 6px;
    border-radius: 999px;
    font-size: 0.62rem;
    font-style: normal;
  }

  .status-tag.ok { color: var(--success-ink); background: var(--success-pale); }
  .status-tag.warn { color: #a06a14; background: var(--notice-pale); }
  .status-tag.danger { color: #a34a3b; background: var(--error-pale); }
  .status-tag.muted { color: var(--ink-soft); background: var(--paper-deep); }

  .candidate-text {
    display: -webkit-box;
    overflow: hidden;
    color: var(--ink);
    font-size: 0.72rem;
    line-height: 1.45;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .candidate-sub {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    color: var(--ink-soft);
    font-size: 0.65rem;
  }

  .wrong-mark {
    color: #a06a14;
  }

  .solution-mark {
    color: #8a5a06;
  }

  .candidate-empty {
    display: grid;
    min-height: 120px;
    place-items: center;
    padding: 16px;
    border: 1px dashed var(--line);
    border-radius: var(--radius-md);
    color: var(--ink-soft);
    font-size: 0.78rem;
    text-align: center;
  }

  .candidate-detail {
    display: flex;
    min-height: 0;
    max-height: 54dvh;
    flex-direction: column;
    gap: 9px;
    overflow-y: auto;
    padding: 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: #fffdf9;
  }

  .detail-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
  }

  .detail-head h3 {
    margin: 0;
    font-size: 0.9rem;
  }

  .detail-head p {
    margin: 2px 0 0;
    color: var(--ink-soft);
    font-size: 0.7rem;
  }

  .solution-pending {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 8px 10px;
    border: 1px solid rgba(179, 120, 24, 0.24);
    border-radius: var(--radius-sm);
    color: #78500d;
    background: var(--notice-pale);
    font-size: 0.72rem;
  }

  .solution-pending strong {
    font-size: 0.76rem;
  }

  .candidate-group-note {
    margin: 0;
    padding: 7px 9px;
    border-radius: var(--radius-sm);
    color: var(--ink-soft);
    background: var(--paper-deep);
    font-size: 0.74rem;
  }

  .candidate-preview {
    width: 100%;
    max-height: 180px;
    object-fit: contain;
    border: 1px solid var(--line);
    border-radius: 7px;
    background: #fff;
  }

  .pending-reasons {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .pending-reasons span {
    padding: 2px 6px;
    border-radius: 5px;
    color: #a06a14;
    background: var(--notice-pale);
    font-size: 0.65rem;
  }

  .field-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 8px;
  }

  .field-row.three {
    grid-template-columns: 0.8fr 0.8fr 1.1fr;
  }

  .field {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 3px;
  }

  .field > span {
    color: var(--ink-soft);
    font-size: 0.7rem;
    font-weight: 600;
  }

  .field input,
  .field select,
  .field textarea {
    width: 100%;
    min-height: 34px;
    padding: 6px 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    color: var(--ink);
    background: #fff;
    font-size: 0.8rem;
    resize: vertical;
  }

  .field select {
    appearance: none;
    padding-right: 26px;
    background-image:
      linear-gradient(45deg, transparent 50%, var(--ink-soft) 50%),
      linear-gradient(135deg, var(--ink-soft) 50%, transparent 50%);
    background-position:
      calc(100% - 14px) 14px,
      calc(100% - 9px) 14px;
    background-size: 5px 5px, 5px 5px;
    background-repeat: no-repeat;
  }

  .field input:focus,
  .field select:focus,
  .field textarea:focus {
    border-color: rgba(31, 111, 166, 0.45);
    outline: 3px solid rgba(143, 208, 255, 0.2);
    outline-offset: 1px;
  }

  .solution-steps-field {
    gap: 6px;
  }

  .solution-steps-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 10px;
  }

  .solution-steps-head > div {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .solution-steps-head span {
    color: var(--ink-soft);
    font-size: 0.7rem;
    font-weight: 600;
  }

  .solution-steps-head small {
    color: var(--ink-soft);
    font-size: 0.63rem;
  }

  .solution-step-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .solution-step-list li {
    display: grid;
    grid-template-columns: 24px minmax(0, 1fr);
    align-items: start;
    gap: 6px;
  }

  .solution-step-no {
    display: grid;
    width: 24px;
    height: 24px;
    place-items: center;
    margin-top: 5px;
    border-radius: 999px;
    color: var(--math-ink);
    background: var(--math-pale);
    font-size: 0.68rem;
    font-weight: 700;
  }

  .solution-step-list textarea {
    width: 100%;
    min-width: 0;
    padding: 6px 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: #fff;
    font: inherit;
    font-size: 0.78rem;
    resize: vertical;
  }

  .solution-step-actions {
    display: flex;
    grid-column: 2;
    justify-content: flex-end;
    gap: 4px;
  }

  .detail-parts {
    display: flex;
    flex-direction: column;
    gap: 7px;
    padding-top: 8px;
    border-top: 1px solid var(--line);
  }

  .detail-parts > header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .detail-parts h4 {
    margin: 0;
    font-size: 0.8rem;
  }

  .detail-parts header p {
    margin: 1px 0 0;
    color: var(--ink-soft);
    font-size: 0.65rem;
  }

  .candidate-option-row {
    display: grid;
    grid-template-columns: 64px minmax(0, 1fr) auto;
    align-items: center;
    gap: 7px;
  }

  .candidate-option-row input {
    width: 100%;
    min-width: 0;
    min-height: 36px;
    padding: 0 9px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    color: var(--ink);
    background: var(--card);
  }

  .candidate-part {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 7px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #fff;
  }

  .candidate-part-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .candidate-part-head strong {
    font-size: 0.73rem;
  }

  .parts-empty {
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.7rem;
  }

  .detail-actions {
    display: flex;
    justify-content: flex-end;
  }

  .import-summary {
    padding: 9px 10px;
    border-radius: var(--radius-sm);
    color: var(--math-ink);
    background: var(--math-pale);
    font-size: 0.75rem;
  }

  .import-summary ul {
    margin: 4px 0 0;
    padding-left: 18px;
  }

  .scan-foot {
    display: flex;
    flex: none;
    align-items: flex-end;
    justify-content: space-between;
    gap: 14px;
    padding: 10px 20px 14px;
    border-top: 1px solid var(--line);
  }

  .import-tags {
    display: flex;
    min-width: 0;
    flex: 1;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .import-label {
    color: var(--ink-soft);
    font-size: 0.7rem;
    font-weight: 700;
  }

  .tag-chip-list {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .tag-chip {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 2px 5px 2px 8px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--paper-deep);
    font-size: 0.68rem;
  }

  .tag-chip button {
    width: 16px;
    height: 16px;
    padding: 0;
    border: 0;
    color: var(--ink-soft);
    background: transparent;
    cursor: pointer;
  }

  .import-tags input[type="text"] {
    width: 150px;
    min-height: 30px;
    padding: 0 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: #fff;
    font-size: 0.72rem;
  }

  .import-group-mode {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--ink-soft);
    font-size: 0.7rem;
    font-weight: 700;
  }

  .import-tags select,
  .import-tags input[type="number"] {
    min-height: 30px;
    padding: 0 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    color: var(--ink);
    background: var(--card);
    font-size: 0.72rem;
  }

  .import-tags input[type="number"] {
    width: 110px;
  }

  .import-actions {
    display: flex;
    flex: none;
    gap: 7px;
  }

  .compact {
    min-height: 36px;
    padding: 0 13px;
    font-size: 0.8rem;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  @media (max-width: 900px) {
    .candidate-layout {
      grid-template-columns: 1fr;
    }

    .candidate-list {
      max-height: 40dvh;
    }

    .candidate-detail {
      max-height: none;
    }
  }

  @media (max-width: 620px) {
    .scan-backdrop {
      place-items: end stretch;
      padding: 0;
    }

    .scan-dialog {
      width: 100%;
      max-height: 96dvh;
      border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    }

    .scan-head,
    .scan-body,
    .scan-foot {
      padding-right: 14px;
      padding-left: 14px;
    }

    .box-toolbar {
      align-items: flex-start;
      flex-direction: column;
    }

    .box-toolbar-actions {
      width: 100%;
      flex-wrap: wrap;
    }

    .scan-progress.is-overlay {
      top: 8px;
      right: 8px;
      left: 8px;
      align-items: flex-start;
      gap: 9px;
      padding: 9px 10px;
    }

    .scan-progress.is-overlay button {
      min-height: 32px;
      padding-inline: 10px;
    }

    .field-row,
    .field-row.three {
      grid-template-columns: 1fr;
    }

    .scan-foot {
      align-items: stretch;
      flex-direction: column;
    }

    .import-tags input[type="text"] {
      width: 100%;
    }

    .import-group-mode,
    .import-tags select,
    .import-tags input[type="number"] {
      width: 100%;
    }

    .import-actions {
      justify-content: flex-end;
    }
  }

  .ocr-signals-inline {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: var(--card);
    font-size: 0.76rem;
  }

  .processing-stage {
    display: flex;
    justify-content: center;
  }

  .processing-canvas {
    position: relative;
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: var(--paper-deep);
  }

  .processing-canvas img {
    display: block;
    width: auto;
    max-width: 100%;
    max-height: 52dvh;
    object-fit: contain;
  }

  .processing-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 16px;
    background: rgba(16, 24, 20, 0.52);
    color: #fff;
    text-align: center;
    backdrop-filter: blur(1.5px);
  }

  .processing-overlay strong {
    font-size: 0.92rem;
    font-weight: 800;
  }

  .processing-overlay p {
    margin: 0;
    color: rgba(255, 255, 255, 0.86);
    font-size: 0.74rem;
  }

  .overlay-track {
    width: min(300px, 68%);
    height: 6px;
    margin-top: 2px;
    overflow: hidden;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.26);
  }

  .overlay-bar {
    height: 100%;
    border-radius: 999px;
    background: #fff;
    transition: width 360ms ease;
  }

  .overlay-bar.indeterminate {
    width: 38%;
    animation: overlay-slide 1.25s ease-in-out infinite;
  }

  @keyframes overlay-slide {
    from { transform: translateX(-100%); }
    to { transform: translateX(280%); }
  }

  .overlay-actions {
    display: flex;
    gap: 8px;
    margin-top: 4px;
  }

  .overlay-button {
    padding: 4px 12px;
    border: 1px solid rgba(255, 255, 255, 0.62);
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.16);
    color: #fff;
    font-size: 0.74rem;
    font-weight: 600;
    cursor: pointer;
  }

  .processing-placeholder {
    display: grid;
    min-height: 200px;
    width: 100%;
    place-items: center;
    gap: 8px;
    border: 1px dashed var(--line);
    border-radius: var(--radius-sm);
    background: var(--paper-deep);
    color: var(--ink-soft);
  }

  .scan-hint {
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.76rem;
  }

  .scan-chip.live {
    color: var(--math-ink);
    background: var(--math-pale);
  }

  .signal-tag {
    padding: 1px 7px;
    border-radius: 999px;
    font-size: 0.68rem;
    font-weight: 700;
  }

  .signal-tag.ok {
    color: var(--ink-soft);
    background: var(--line);
  }

  .signal-tag.warn {
    color: var(--danger, #b4341f);
    background: #fdece6;
  }

  .signal-meta,
  .signal-reason {
    color: var(--ink-soft);
    font-size: 0.72rem;
  }

  .signal-warn {
    flex-basis: 100%;
    color: var(--danger, #b4341f);
    font-size: 0.72rem;
    font-weight: 600;
  }

  .scan-progress {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: var(--math-pale);
  }

  .scan-progress > div {
    min-width: 0;
    flex: 1;
  }

  .scan-progress.is-overlay {
    position: absolute;
    z-index: 8;
    top: 50%;
    left: 50%;
    display: flex;
    width: min(calc(100% - 32px), 380px);
    max-width: 380px;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 0;
    border: 0;
    border-radius: 0;
    color: #fff;
    background: transparent;
    box-shadow: none;
    text-align: center;
    transform: translate(-50%, -50%);
  }

  .scan-progress.is-overlay > div {
    display: grid;
    width: min(300px, 86%);
    justify-items: center;
    gap: 6px;
  }

  .scan-progress.is-overlay strong {
    font-size: 0.92rem;
    font-weight: 800;
  }

  .scan-progress.is-overlay p {
    margin: 0;
    color: rgba(255, 255, 255, 0.86);
    font-size: 0.74rem;
  }

  .scan-progress.is-overlay .overlay-track {
    width: min(300px, 100%);
    margin-top: 2px;
  }

  .scan-progress.is-overlay .overlay-button {
    margin-top: 4px;
    min-height: auto;
    padding: 4px 12px;
  }

  .scan-progress p {
    margin: 2px 0 0;
    color: var(--ink-soft);
    font-size: 0.76rem;
  }

  .scan-chip.danger {
    color: #b4341f;
    background: #fdece6;
  }

  .scan-chip.warn {
    color: #8a5a06;
    background: #fdf3df;
  }

  .warn-mark {
    color: #8a5a06;
  }

  .detail-head-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .merge-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 10px;
    border: 1px dashed var(--math-ink);
    border-radius: var(--radius-sm);
    background: var(--math-pale);
    font-size: 0.78rem;
  }

  .candidate-preview-wrap {
    position: relative;
  }

  .failure-region {
    position: absolute;
    border: 2px solid #d95c3d;
    border-radius: 4px;
    background: rgba(217, 92, 61, 0.12);
    pointer-events: none;
  }

  .failure-panel {
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    padding: 10px 12px;
  }

  .failure-panel header h4 {
    margin: 0;
    font-size: 0.86rem;
  }

  .failure-panel header p {
    margin: 3px 0 8px;
    color: var(--ink-soft);
    font-size: 0.74rem;
  }

  .failure-panel ul {
    display: grid;
    margin: 0;
    padding: 0;
    gap: 6px;
    list-style: none;
  }

  .failure-main {
    display: flex;
    width: 100%;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 7px 9px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: var(--card);
    color: inherit;
    font-size: 0.76rem;
    text-align: left;
    cursor: pointer;
  }

  .failure-item.blocker .failure-main {
    border-color: #e4b6a8;
    background: #fdf6f3;
  }

  .failure-severity {
    padding: 1px 7px;
    border-radius: 999px;
    font-size: 0.66rem;
    font-weight: 700;
  }

  .failure-severity.blocker {
    color: #fff;
    background: #b4341f;
  }

  .failure-severity.warning {
    color: #7a5207;
    background: #fbe7b8;
  }

  .failure-target {
    color: var(--ink-soft);
  }

  .failure-message,
  .failure-resolution {
    flex-basis: 100%;
    color: var(--ink-soft);
    font-size: 0.72rem;
  }

  .split-panel {
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    padding: 10px 12px;
    background: var(--card);
  }

  .split-panel header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
  }

  .split-panel header h4 {
    margin: 0;
    font-size: 0.86rem;
  }

  .split-panel header p {
    margin: 3px 0 0;
    color: var(--ink-soft);
    font-size: 0.74rem;
  }

  .split-actions {
    display: flex;
    gap: 6px;
  }

  .split-stage {
    position: relative;
    touch-action: none;
    user-select: none;
    cursor: crosshair;
  }

  .split-stage img {
    width: 100%;
    border-radius: var(--radius-sm);
  }

  .split-box {
    position: absolute;
    display: grid;
    place-items: center;
    border: 2px solid #2f7a5c;
    border-radius: 4px;
    background: rgba(47, 122, 92, 0.12);
    color: #2f7a5c;
    font-size: 0.72rem;
    font-weight: 700;
    pointer-events: none;
  }

  .split-box.draft {
    border-style: dashed;
    background: rgba(47, 122, 92, 0.06);
  }

  .confirm-hint {
    margin: 6px 0 0;
    color: var(--ink-soft);
    font-size: 0.72rem;
  }

  .import-hint {
    color: var(--ink-soft);
    font-size: 0.72rem;
  }

  .import-hint.danger {
    color: #b4341f;
  }

  @media (max-width: 620px) {
    .scan-progress.is-overlay {
      top: 50%;
      right: auto;
      left: 50%;
      width: calc(100% - 16px);
      transform: translate(-50%, -50%);
    }
  }
</style>
