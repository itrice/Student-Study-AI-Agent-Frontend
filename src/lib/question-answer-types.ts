export type AnswerType = "auto" | "text" | "number" | "fraction" | "percent" | "ratio";

export const ANSWER_TYPES: Array<{ value: AnswerType; label: string }> = [
  { value: "auto", label: "自动判断" },
  { value: "text", label: "文字" },
  { value: "number", label: "数值" },
  { value: "fraction", label: "分数" },
  { value: "percent", label: "百分数" },
  { value: "ratio", label: "比" }
];

export function answerTypeLabel(value: AnswerType | string | null | undefined) {
  return ANSWER_TYPES.find((item) => item.value === value)?.label || "自动判断";
}
