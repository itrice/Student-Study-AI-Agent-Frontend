export const DOUBLE_READ_ROUNDS = 2;
export const DOUBLE_READ_GAP_MS = 2000;

export interface ReadRoundResult {
  ok: boolean;
  cancelled?: boolean;
  message?: string;
}

export interface DoubleReadOptions {
  playOnce: (round: number) => Promise<ReadRoundResult>;
  waitGap: (milliseconds: number, nextRound: number) => Promise<boolean>;
  rounds?: number;
  gapMs?: number;
}

export interface DoubleReadResult extends ReadRoundResult {
  rounds: number;
}

/**
 * 同一字词/单词连续朗读两遍，两遍之间固定间隔。
 * 取消（waitGap 返回 false 或任一遍返回 cancelled）立即结束，不会继续下一遍。
 */
export async function runDoubleRead(
  options: DoubleReadOptions
): Promise<DoubleReadResult> {
  const rounds = options.rounds ?? DOUBLE_READ_ROUNDS;
  const gapMs = options.gapMs ?? DOUBLE_READ_GAP_MS;
  let roundsStarted = 0;

  for (let round = 1; round <= rounds; round += 1) {
    if (round > 1) {
      const continued = await options.waitGap(gapMs, round);
      if (!continued) {
        return { ok: false, cancelled: true, rounds: roundsStarted };
      }
    }
    roundsStarted = round;
    const result = await options.playOnce(round);
    if (result.cancelled) {
      return { ok: false, cancelled: true, message: result.message, rounds: round };
    }
    if (!result.ok) {
      return { ok: false, message: result.message, rounds: round };
    }
  }

  return { ok: true, rounds: roundsStarted };
}
