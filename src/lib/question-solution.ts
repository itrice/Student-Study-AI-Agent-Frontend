export interface CandidateSolutionSource {
  answer?: unknown;
  suggestedAnswer?: unknown;
  solutionThought?: unknown;
  solutionSteps?: unknown;
}

export interface CandidateSolutionDraft {
  answer: string;
  solutionThought: string;
  solutionSteps: string[];
}

export function candidateSolutionDraft(
  candidate: CandidateSolutionSource
): CandidateSolutionDraft {
  return {
    answer: stringValue(candidate.answer) || stringValue(candidate.suggestedAnswer),
    solutionThought: stringValue(candidate.solutionThought),
    solutionSteps: Array.isArray(candidate.solutionSteps)
      ? candidate.solutionSteps.map(stringValue).filter(Boolean)
      : []
  };
}

export function normalizedSolutionSteps(
  steps: Array<{ text: string }>
): string[] {
  return steps.map((step) => step.text.trim()).filter(Boolean);
}

function stringValue(value: unknown) {
  return typeof value === "string" ? value : "";
}
