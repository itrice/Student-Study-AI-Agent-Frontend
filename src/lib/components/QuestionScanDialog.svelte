<script lang="ts">
  import { tick, onDestroy } from "svelte";
  import QuestionBoxEditor from "./QuestionBoxEditor.svelte";
  import {
    ANSWER_TYPES,
    QUESTION_TYPES,
    analyzeScan,
    confirmScanBoxes,
    deleteAttachment,
    getOcrBoxes,
    importScan,
    updateScanCandidate,
    updateScanSelection,
    uploadQuestionImage,
    type AnswerType,
    type OcrQuestion,
    type OcrResult,
    type QuestionAttachment,
    type QuestionScan,
    type QuestionSubject,
    type QuestionType,
    type ScanCandidate,
    type ScanPart
  } from "../question-bank";
  import { MAX_TAG_LENGTH, normalizeTagName, validateTagName } from "../question-tags";

  interface Props {
    onclose: () => void;
    onimported: (result: { scanId: number; importedCount: number }) => void;
  }

  let { onclose, onimported }: Props = $props();

  type Step = "subject" | "upload" | "boxes" | "candidates";

  let step = $state<Step>("subject");
  let subject = $state<QuestionSubject | null>(null);
  let fileInput = $state<HTMLInputElement | null>(null);
  let imageUrl = $state("");
  let attachment = $state<QuestionAttachment | null>(null);
  let pendingFile = $state<File | null>(null);
  let ocr = $state<OcrResult | null>(null);
  let questions = $state<OcrQuestion[]>([]);
  let selectedIds = $state<string[]>([]);
  let busy = $state(false);
  let status = $state("");
  let error = $state("");
  let elapsedSeconds = $state(0);
  let retryCountdown = $state(0);
  let busyTimer: number | undefined;
  let retryTimer: number | undefined;
  let scan = $state<QuestionScan | null>(null);
  let selectedCandidateId = $state<number | null>(null);
  let selectionBusy = $state<string | null>(null);
  let analyzeBusy = $state(false);
  let importBusy = $state(false);
  let importTags = $state<string[]>([]);
  let importTagDraft = $state("");
  let importConfirmIncomplete = $state(false);
  let importSummary = $state("");
  let importFailures = $state<
    Array<{ candidateId: number; status: string; error?: string }>
  >([]);

  let candidateEdit = $state<{
    id: number;
    text: string;
    questionType: QuestionType;
    studentAnswer: string;
    suggestedAnswer: string;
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
  let selectedCount = $derived(
    scan?.candidates.filter((candidate) => candidate.selected).length || 0
  );
  let selectedReadyCount = $derived(
    scan?.candidates.filter(
      (candidate) =>
        candidate.selected &&
        candidate.status === "ready" &&
        candidate.analysisStage === "analyzed" &&
        !candidate.importedQuestionId
    ).length || 0
  );
  let discoveredSelected = $derived(
    scan?.candidates.filter(
      (candidate) =>
        candidate.selected &&
        candidate.status === "ready" &&
        candidate.analysisStage === "discovered" &&
        !candidate.importedQuestionId
    ) || []
  );
  let boxSelectedCount = $derived(selectedIds.length);
  let canImportIncomplete = $derived(
    (scan?.incompleteSelectedCount || 0) > 0 && !importConfirmIncomplete
  );

  const TYPE_LABELS = Object.fromEntries(
    QUESTION_TYPES.map((item) => [item.value, item.label])
  ) as Record<string, string>;

  function subjectLabel(value: QuestionSubject | null) {
    return value === "chinese" ? "语文" : value === "english" ? "英语" : "数学";
  }

  function candidateStatus(candidate: ScanCandidate) {
    if (candidate.status === "failed") return "识别失败";
    if (candidate.status === "excluded") return "已排除";
    if (candidate.importedQuestionId) return "已导入";
    if (candidate.completenessStatus === "incomplete") return "可能残缺";
    if (candidate.completenessStatus === "unknown") return "待确认完整度";
    return "内容完整";
  }

  function statusTone(candidate: ScanCandidate) {
    if (candidate.status === "failed") return "danger";
    if (candidate.status === "excluded") return "muted";
    if (candidate.importedQuestionId) return "success";
    if (candidate.completenessStatus === "incomplete") return "warn";
    return "ok";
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
    ocr = null;
    questions = [];
    selectedIds = [];
    pendingFile = null;
    step = "upload";
    error = "";
    status = "";
  }

  function chooseSubject(value: QuestionSubject) {
    if (value !== "math") {
      error = "语文和英语 OCR 暂未开放，请先使用数学。";
      return;
    }
    subject = value;
    step = "upload";
    error = "";
  }

  function chooseFile() {
    if (busy) return;
    fileInput?.click();
  }

  async function handleFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file || !subject) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      error = "仅支持 JPG、PNG 或 WebP 图片";
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      error = "单张图片不能超过 8 MB";
      return;
    }
    resetToUpload(true);
    pendingFile = file;
    revokeImage();
    imageUrl = URL.createObjectURL(file);
    step = "boxes";
    busy = true;
    error = "";
    startBusyClock();
    status = "图片已加载，正在识别文字和题目边界…";
    try {
      await uploadAndRecognize(file);
    } finally {
      busy = false;
      stopBusyClock();
    }
  }

  async function uploadAndRecognize(file: File) {
    if (!subject) return;
    let uploaded: QuestionAttachment | null = attachment;
    try {
      if (!uploaded) {
        uploaded = await uploadQuestionImage(file, "question");
        attachment = uploaded;
      }
      const result = await getOcrBoxes(uploaded.id, subject);
      ocr = result;
      questions = Array.isArray(result.questions) ? result.questions : [];
      selectedIds = questions.map((question) => question.id);
      status = questions.length
        ? `识别完成：${questions.length} 道题，${result.blocks?.length || 0} 个文字块。拖动题框可调整范围。`
        : "识别完成，但没有定位到完整题目。可调整后重新识别或换一张图片。";
      if (!questions.length) {
        error = "没有识别到题目，请换一张更清晰的作业页。";
      }
    } catch (cause) {
      const failure = cause as { status?: number; message?: string; code?: string };
      if (gatewayFailure(failure.status)) {
        error = "OCR 请求超时，服务端可能仍在处理，请稍等后点“重新识别这张图”。";
        startRetryCooldown(15);
      } else {
        error =
          failure.code === "QUESTION_SUBJECT_OCR_UNAVAILABLE"
            ? "当前学科暂未开放 OCR，请选择数学。"
            : failure.message || "OCR 识别失败，请重试或换一张图片。";
      }
      status = "";
      if (uploaded && !attachment) attachment = uploaded;
    }
  }

  async function retryRecognition() {
    if (!pendingFile || busy || !subject || retryCountdown > 0) return;
    busy = true;
    error = "";
    startBusyClock();
    try {
      await uploadAndRecognize(pendingFile);
    } finally {
      busy = false;
      stopBusyClock();
    }
  }

  function toggleBox(id: string) {
    selectedIds = selectedIds.includes(id)
      ? selectedIds.filter((value) => value !== id)
      : [...selectedIds, id];
  }

  function updateRegion(id: string, region: OcrQuestion["region"]) {
    questions = questions.map((question) =>
      question.id === id ? { ...question, region } : question
    );
  }

  async function confirmBoxes() {
    if (!attachment || !ocr || !subject || busy || retryCountdown > 0 || !selectedIds.length)
      return;
    const ordered = [...questions]
      .filter((question) => selectedIds.includes(question.id))
      .sort(
        (left, right) =>
          left.region.y - right.region.y || left.region.x - right.region.x
      );
    if (!ordered.length) {
      error = "请至少选中一道题。";
      return;
    }
    busy = true;
    error = "";
    startBusyClock();
    status = `正在分析 ${ordered.length} 个题框，未修改的题框会复用 OCR…`;
    try {
      const result = await confirmScanBoxes(attachment.id, {
        subject,
        scanMode: "multi",
        selections: ordered.map((question, index) => ({
          groupId: String(question.id),
          questionNo: question.questionNo || index + 1,
          sourceBlockIds: question.sourceBlockIds,
          region: question.region
        })),
        ocr: {
          subject: ocr.subject,
          provider: ocr.provider,
          engine: ocr.engine,
          model: ocr.model,
          version: ocr.version,
          width: ocr.width,
          height: ocr.height,
          processingTimeMs: ocr.processingTimeMs ?? null,
          blocks: (ocr.blocks || []).map((block) => ({
            id: String(block.id),
            order: block.order,
            text: block.text,
            bbox: block.bbox,
            confidence: block.confidence,
            region: block.region
          }))
        }
      });
      scan = result.scan;
      step = "candidates";
      selectedCandidateId = result.scan.candidates[0]?.id ?? null;
      status = result.failedCount
        ? `分析完成：成功 ${result.analyzedCount} 道，失败 ${result.failedCount} 道。`
        : `已分析 ${result.analyzedCount} 道题，请逐题核对后导入。`;
      if (result.failedCount) {
        error = "部分题框分析失败，请查看候选状态并继续处理。";
      }
      syncEditor(result.scan.candidates[0] ?? null);
      await tick();
    } catch (cause) {
      const failure = cause as { status?: number; message?: string; code?: string };
      if (gatewayFailure(failure.status)) {
        error =
          `分析请求超过了网关等待时间（${failure.status}），服务端可能仍在处理，` +
          "先不要重复点击。请等待倒计时结束后重试；仍超时的话，少勾几道题分次分析更稳。";
        startRetryCooldown(20);
        status = "分析超时，等待可重试。";
      } else if (failure.code === "SCAN_IMAGE_ALREADY_BOUND") {
        error = "这张图片已经绑定过题目，扫描必须使用新上传的图片。";
      } else {
        error = failure.message || "题框确认失败，请重试。";
      }
    } finally {
      busy = false;
      stopBusyClock();
    }
  }

  function syncEditor(candidate: ScanCandidate | null) {
    if (!candidate) {
      candidateEdit = null;
      return;
    }
    candidateEdit = {
      id: candidate.id,
      text: candidate.text || "",
      questionType: candidate.questionType || "general",
      studentAnswer: candidate.studentAnswer || "",
      suggestedAnswer: candidate.suggestedAnswer || "",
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

  async function bulkSelection(action: "select_all" | "select_wrong" | "clear_all") {
    if (!scan || selectionBusy) return;
    selectionBusy = action;
    error = "";
    try {
      scan = await updateScanSelection(scan.id, action);
      const current =
        scan.candidates.find((item) => item.id === selectedCandidateId) ||
        scan.candidates[0] ||
        null;
      selectedCandidateId = current?.id ?? null;
      syncEditor(current);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "批量选择失败，请重试。";
    } finally {
      selectionBusy = null;
    }
  }

  function addPartToCandidate() {
    if (!candidateEdit) return;
    if (candidateEdit.parts.length >= 20) {
      error = "小问最多 20 个。";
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
    busy = true;
    error = "";
    try {
      scan = await updateScanCandidate(scan.id, candidate.id, {
        text: candidateEdit.text,
        questionType: candidateEdit.questionType,
        studentAnswer: candidateEdit.studentAnswer,
        suggestedAnswer: candidateEdit.suggestedAnswer,
        parts
      });
      syncEditor(scan.candidates.find((item) => item.id === candidate.id) || null);
      status = "候选题目已更新。";
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "候选题目保存失败，请重试。";
    } finally {
      busy = false;
    }
  }

  async function toggleExclude(candidate: ScanCandidate) {
    if (!scan || busy) return;
    busy = true;
    error = "";
    try {
      scan = await updateScanCandidate(scan.id, candidate.id, {
        excluded: candidate.status !== "excluded"
      });
      const current = scan.candidates.find((item) => item.id === candidate.id) || null;
      if (selectedCandidateId === candidate.id) syncEditor(current);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "更新候选状态失败。";
    } finally {
      busy = false;
    }
  }

  async function analyzeSelected() {
    if (!scan || analyzeBusy || !discoveredSelected.length) return;
    analyzeBusy = true;
    error = "";
    importSummary = "";
    try {
      const result = await analyzeScan(
        scan.id,
        discoveredSelected.map((candidate) => candidate.id)
      );
      scan = result.scan;
      if (result.failedCount) {
        error = `逐题分析完成：成功 ${result.analyzedCount} 道，失败 ${result.failedCount} 道。失败的候选可继续调整或重新识别。`;
      } else {
        status = `逐题分析完成，共 ${result.analyzedCount} 道。`;
      }
      if (selectedCandidateId) {
        syncEditor(scan.candidates.find((item) => item.id === selectedCandidateId) || null);
      }
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "逐题分析失败，请重试。";
    } finally {
      analyzeBusy = false;
    }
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
    const ids = scan.candidates
      .filter(
        (candidate) =>
          candidate.selected &&
          candidate.status === "ready" &&
          candidate.analysisStage === "analyzed" &&
          !candidate.importedQuestionId
      )
      .map((candidate) => candidate.id);
    if (!ids.length) {
      error = "请先选择要导入的候选题目。";
      return;
    }
    if (canImportIncomplete) {
      error = "有疑似残缺题目，请勾选“确认残缺题目仍要导入”后再继续。";
      return;
    }
    importBusy = true;
    error = "";
    importSummary = "";
    importFailures = [];
    try {
      const result = await importScan(scan.id, {
        candidateIds: ids,
        confirmIncomplete: importConfirmIncomplete,
        tags: importTags
      });
      if (result.failedCount === 0) {
        onimported({ scanId: scan.id, importedCount: result.successCount });
        return;
      }
      scan = result.scan;
      importSummary = `导入完成：成功 ${result.successCount} 道，失败 ${result.failedCount} 道。失败项保留在候选中。`;
      importFailures = result.results.filter(
        (item) => item.status === "failed"
      ) as Array<{ candidateId: number; status: string; error?: string }>;
      const current =
        scan.candidates.find((item) => item.id === selectedCandidateId) ||
        scan.candidates.find((item) => !item.importedQuestionId) ||
        null;
      selectedCandidateId = current?.id ?? null;
      syncEditor(current);
    } catch (cause) {
      const failure = cause as { message?: string };
      error = failure.message || "导入失败，请检查选择后重试。";
    } finally {
      importBusy = false;
    }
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
      {#if step === "subject"}
        <div class="subject-step">
          <div class="subject-step-copy">
            <span class="step-number">1</span>
            <div>
              <h3>先选择这次要录入的学科</h3>
              <p>学科会随 OCR、题框确认和候选导入一起提交，创建后不能更改。</p>
            </div>
          </div>
          <div class="subject-grid">
            <button type="button" class="subject-choice math" onclick={() => chooseSubject("math")}>
              <strong>数学</strong>
              <span>OCR 已开放</span>
            </button>
            <button type="button" class="subject-choice" disabled>
              <strong>语文</strong>
              <span>OCR 暂未开放</span>
            </button>
            <button type="button" class="subject-choice" disabled>
              <strong>英语</strong>
              <span>OCR 暂未开放</span>
            </button>
          </div>
          {#if error}<p class="scan-error" role="alert">{error}</p>{/if}
        </div>
      {:else if step === "upload"}
        <button type="button" class="upload-zone" onclick={chooseFile}>
          <span class="upload-mark" aria-hidden="true">＋</span>
          <strong>选择或拍摄一张作业页</strong>
          <span>一次只处理一张图片，支持 JPG / PNG / WebP，最大 8 MB</span>
        </button>
        {#if error}<p class="scan-error" role="alert">{error}</p>{/if}
        <p class="scan-footnote">图片只用于内部 OCR；题目文字和坐标会进入候选分析，不会直接创建正式题目。</p>
      {:else if step === "boxes"}
        <div class="box-toolbar">
          <div>
            <h3>题目框确认</h3>
            <p>
              {status || "正在识别文字和题目边界…"}{#if busy && elapsedSeconds > 0}
                <span class="elapsed">已等待 {elapsedSeconds}s</span>
              {/if}
            </p>
          </div>
          <div class="box-toolbar-actions">
            <span class="selected-count">已选 {boxSelectedCount} 道</span>
            <button
              type="button"
              class="secondary-button compact"
              disabled={busy}
              onclick={() => resetToUpload(true)}
            >重新选择</button>
            <button
              type="button"
              class="primary-button compact"
              disabled={busy || !boxSelectedCount || retryCountdown > 0}
              onclick={confirmBoxes}
            >{busy
                ? "处理中…"
                : retryCountdown > 0
                  ? `等待 ${retryCountdown}s`
                  : "确认分析"}</button>
          </div>
        </div>

        {#if imageUrl}
          <QuestionBoxEditor
            imageUrl={imageUrl}
            imageAlt="待识别作业页"
            {questions}
            selectedIds={selectedIds}
            disabled={busy}
            onregion={updateRegion}
            ontoggle={toggleBox}
          />
        {/if}

        {#if busy && !questions.length}
          <div class="box-loading">
            <span class="spinner" aria-hidden="true"></span>
            <p>正在识别题目边界，请稍候…</p>
            {#if elapsedSeconds > 0}
              <p class="elapsed">已等待 {elapsedSeconds}s</p>
            {/if}
          </div>
        {/if}

        {#if error}
          <p class="scan-error" role="alert">{error}</p>
          {#if pendingFile}
            <div class="error-actions">
              <button
                type="button"
                class="secondary-button compact"
                disabled={busy || retryCountdown > 0}
                onclick={retryRecognition}
              >{retryCountdown > 0 ? `等待 ${retryCountdown}s` : "重新识别这张图"}</button>
            </div>
          {/if}
        {/if}
      {:else if step === "candidates" && scan}
        <div class="scan-meta">
          <div>
            <span class="scan-chip">扫描 #{scan.id}</span>
            <span class="scan-chip">学科 {subjectLabel(scan.subject)}</span>
            <span class="scan-chip">{scan.candidateCount} 道候选</span>
            <span class="scan-chip">已选 {scan.selectedCount} 道</span>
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

        <div class="candidate-toolbar">
          <div class="candidate-bulk">
            <button
              type="button"
              class="text-button"
              disabled={Boolean(selectionBusy)}
              onclick={() => bulkSelection("select_all")}
            >全选完整题</button>
            <button
              type="button"
              class="text-button"
              disabled={Boolean(selectionBusy)}
              onclick={() => bulkSelection("select_wrong")}
            >全部疑似错题</button>
            <button
              type="button"
              class="text-button"
              disabled={Boolean(selectionBusy)}
              onclick={() => bulkSelection("clear_all")}
            >取消全选</button>
          </div>
          <button
            type="button"
            class="secondary-button compact"
            disabled={analyzeBusy || !discoveredSelected.length}
            onclick={analyzeSelected}
          >{analyzeBusy ? "分析中…" : `逐题分析${discoveredSelected.length ? `（${discoveredSelected.length}）` : ""}`}</button>
        </div>

        <div class="candidate-layout">
          <aside class="candidate-list" aria-label="候选题目列表">
            {#each scan.candidates as candidate (candidate.id)}
              <article
                class="candidate-item"
                class:active={candidate.id === selectedCandidateId}
                class:excluded={candidate.status === "excluded"}
              >
                <label class="candidate-check" onpointerdown={(event) => event.stopPropagation()}>
                  <input
                    type="checkbox"
                    checked={candidate.selected}
                    disabled={candidate.status === "excluded" || Boolean(candidate.importedQuestionId) || Boolean(selectionBusy)}
                    aria-label={`选择候选 ${candidate.candidateNo}`}
                    onchange={(event) =>
                      selectCandidate(candidate, (event.currentTarget as HTMLInputElement).checked)}
                  />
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
                    <span class="candidate-text">{candidate.text || "（未识别到题干）"}</span>
                    <span class="candidate-sub">
                      {TYPE_LABELS[candidate.questionType] || candidate.questionType}
                      {#if candidate.suspectedWrong}<span class="wrong-mark">疑似错题</span>{/if}
                      {#if candidate.importedQuestionId}<span>已导入 #{candidate.importedQuestionId}</span>{/if}
                    </span>
                  </span>
                </button>
              </article>
            {:else}
              <div class="candidate-empty">没有生成候选题，可关闭后换一张更清晰的图片。</div>
            {/each}
          </aside>

          <section class="candidate-detail" aria-label="候选详情">
            {#if selectedCandidate && candidateEdit}
              <div class="detail-head">
                <div>
                  <h3>第 {selectedCandidate.candidateNo} 题</h3>
                  <p>
                    {candidateStatus(selectedCandidate)}
                    {#if selectedCandidate.confidence !== null}
                      · 置信度 {Math.round((selectedCandidate.confidence || 0) * 100)}%
                    {/if}
                  </p>
                </div>
                <button
                  type="button"
                  class="text-button danger"
                  disabled={busy || Boolean(selectedCandidate.importedQuestionId)}
                  onclick={() => toggleExclude(selectedCandidate)}
                >{selectedCandidate.status === "excluded" ? "恢复候选" : "排除候选"}</button>
              </div>

              {#if selectedCandidate.imageUrl}
                <img
                  class="candidate-preview"
                  src={selectedCandidate.imageUrl}
                  alt={`候选 ${selectedCandidate.candidateNo}`}
                />
              {/if}

              {#if selectedCandidate.pendingReasons.length}
                <div class="pending-reasons">
                  {#each selectedCandidate.pendingReasons as reason}
                    <span>{reason}</span>
                  {/each}
                </div>
              {/if}

              <label class="field">
                <span>题干</span>
                <textarea bind:value={candidateEdit.text} rows="4" maxlength="5000"></textarea>
              </label>

              <div class="field-row">
                <label class="field">
                  <span>题型</span>
                  <select bind:value={candidateEdit.questionType}>
                    {#each QUESTION_TYPES as type}
                      <option value={type.value}>{type.label}</option>
                    {/each}
                  </select>
                </label>
                <label class="field">
                  <span>学生答案</span>
                  <textarea bind:value={candidateEdit.studentAnswer} rows="2" maxlength="2000"></textarea>
                </label>
              </div>

              <label class="field">
                <span>标准答案</span>
                <textarea bind:value={candidateEdit.suggestedAnswer} rows="2" maxlength="2000"></textarea>
              </label>

              <section class="detail-parts">
                <header>
                  <div>
                    <h4>小问</h4>
                    <p>逐题分析后可直接修正，保存会标记为用户已修改。</p>
                  </div>
                  <button
                    type="button"
                    class="text-button"
                    disabled={busy || candidateEdit.parts.length >= 20}
                    onclick={addPartToCandidate}
                  >添加小问</button>
                </header>
                {#each candidateEdit.parts as part, index (part.key)}
                  <article class="candidate-part">
                    <div class="candidate-part-head">
                      <strong>小问 {index + 1}</strong>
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
                      <span>小问题干 / 提示</span>
                      <textarea bind:value={part.prompt} rows="2" maxlength="2000"></textarea>
                    </label>
                    <label class="field">
                      <span>标准答案</span>
                      <textarea bind:value={part.suggestedAnswer} rows="2" maxlength="2000"></textarea>
                    </label>
                  </article>
                {:else}
                  <p class="parts-empty">暂无小问；多题扫描需要先逐题分析。</p>
                {/each}
              </section>

              <div class="detail-actions">
                <button
                  type="button"
                  class="secondary-button compact"
                  disabled={busy}
                  onclick={saveCandidate}
                >{busy ? "保存中…" : "保存候选修改"}</button>
              </div>
            {:else}
              <div class="candidate-empty">在左侧选择一道候选查看详情。</div>
            {/if}
          </section>
        </div>

        {#if importSummary}
          <div class="import-summary" role="status">
            <strong>{importSummary}</strong>
            {#if importFailures.length}
              <ul>
                {#each importFailures as failure}
                  <li>候选 #{failure.candidateId}：{failure.error || "导入失败"}</li>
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
          {#if scan.incompleteSelectedCount > 0}
            <label class="incomplete-confirm">
              <input type="checkbox" bind:checked={importConfirmIncomplete} />
              确认残缺题目仍要导入（{scan.incompleteSelectedCount} 道）
            </label>
          {/if}
        </div>
        <div class="import-actions">
          <button type="button" class="secondary-button compact" onclick={close}>关闭</button>
          <button
            type="button"
            class="primary-button compact"
            disabled={importBusy || !selectedReadyCount || !scan.canImport || canImportIncomplete}
            onclick={importSelected}
          >{importBusy ? "导入中…" : `导入已选题（${selectedReadyCount}）`}</button>
        </div>
      </footer>
    {/if}
  </section>
</div>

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

  .subject-step {
    display: flex;
    min-height: 420px;
    flex-direction: column;
    justify-content: center;
    gap: 24px;
    padding: 12px;
  }

  .subject-step-copy {
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }

  .step-number {
    display: grid;
    flex: none;
    width: 28px;
    height: 28px;
    place-items: center;
    border-radius: 999px;
    color: var(--math-ink);
    background: var(--math-pale);
    font-size: 0.8rem;
    font-weight: 800;
  }

  .subject-step h3 {
    margin: 0;
    font-size: 1.08rem;
  }

  .subject-step p {
    margin: 4px 0 0;
    color: var(--ink-soft);
    font-size: 0.8rem;
  }

  .subject-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }

  .subject-choice {
    display: flex;
    min-height: 116px;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 4px;
    padding: 18px;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    color: var(--ink);
    background: #fffdf9;
    text-align: left;
    cursor: pointer;
  }

  .subject-choice.math {
    border-color: rgba(31, 111, 166, 0.28);
    background: var(--math-pale);
  }

  .subject-choice.math:hover {
    border-color: var(--math-ink);
  }

  .subject-choice:disabled {
    color: var(--ink-soft);
    background: var(--paper-deep);
    cursor: not-allowed;
    opacity: 0.76;
  }

  .subject-choice strong {
    font-size: 1.02rem;
  }

  .subject-choice span {
    color: var(--ink-soft);
    font-size: 0.76rem;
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

  .incomplete-confirm {
    display: flex;
    align-items: center;
    gap: 5px;
    color: #a06a14;
    font-size: 0.7rem;
  }

  .incomplete-confirm input {
    accent-color: var(--notice);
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

    .subject-step {
      min-height: 0;
    }

    .subject-grid {
      grid-template-columns: 1fr;
    }

    .subject-choice {
      min-height: 68px;
    }

    .box-toolbar {
      align-items: flex-start;
      flex-direction: column;
    }

    .box-toolbar-actions {
      width: 100%;
      flex-wrap: wrap;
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

    .import-actions {
      justify-content: flex-end;
    }
  }
</style>
