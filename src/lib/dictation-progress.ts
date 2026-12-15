export interface DictationProgressEntry {
  itemId: number;
  correct: boolean | null;
}

export interface DictationReview {
  itemId: number;
  result: "correct" | "incorrect";
}

export function markDictationHeard(
  heardIndexes: readonly number[],
  index: number,
  total: number
): number[] {
  if (!Number.isInteger(index) || index < 0 || index >= total) {
    return [...heardIndexes];
  }
  if (heardIndexes.includes(index)) return [...heardIndexes];
  return [...heardIndexes, index].sort((left, right) => left - right);
}

export function selectHeardDictationItems<T>(
  items: readonly T[],
  heardIndexes: readonly number[]
): T[] {
  const indexes = new Set(
    heardIndexes.filter(
      (index) => Number.isInteger(index) && index >= 0 && index < items.length
    )
  );
  return items.filter((_, index) => indexes.has(index));
}

export function prepareDictationReviews(
  items: readonly DictationProgressEntry[],
  heardIndexes: readonly number[]
): { reviews: DictationReview[]; unknownCount: number } {
  const heardItems = selectHeardDictationItems(items, heardIndexes);
  const markedItems = heardItems.filter((item) => item.correct !== null);
  return {
    reviews: markedItems.map((item) => ({
      itemId: item.itemId,
      result: item.correct ? "correct" : "incorrect"
    })),
    unknownCount: heardItems.length - markedItems.length
  };
}

export function hasUnheardDictationItems(
  total: number,
  heardIndexes: readonly number[]
): boolean {
  return new Set(
    heardIndexes.filter(
      (index) => Number.isInteger(index) && index >= 0 && index < total
    )
  ).size < total;
}
