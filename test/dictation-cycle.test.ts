import assert from "node:assert/strict";
import test from "node:test";
import {
  DOUBLE_READ_GAP_MS,
  DOUBLE_READ_ROUNDS,
  runDoubleRead
} from "../src/lib/dictation-cycle.ts";

interface FakeClockLog {
  plays: number[];
  gaps: number[];
}

function createClock(
  log: FakeClockLog,
  behaviour: { cancelAtGap?: boolean; cancelAtRound?: number; failAtRound?: number } = {}
) {
  return {
    playOnce: async (round: number) => {
      log.plays.push(round);
      if (behaviour.cancelAtRound === round) return { ok: false, cancelled: true };
      if (behaviour.failAtRound === round) return { ok: false, message: "播放失败" };
      return { ok: true };
    },
    waitGap: async (milliseconds: number) => {
      log.gaps.push(milliseconds);
      return !behaviour.cancelAtGap;
    }
  };
}

test("双次朗读默认连读两遍，中间固定等待 2 秒", async () => {
  const log: FakeClockLog = { plays: [], gaps: [] };
  const result = await runDoubleRead(createClock(log));
  assert.equal(result.ok, true);
  assert.equal(result.rounds, 2);
  assert.deepEqual(log.plays, [1, 2]);
  assert.deepEqual(log.gaps, [DOUBLE_READ_GAP_MS]);
  assert.equal(DOUBLE_READ_ROUNDS, 2);
  assert.equal(DOUBLE_READ_GAP_MS, 2000);
});

test("第一遍失败时不再播放第二遍", async () => {
  const log: FakeClockLog = { plays: [], gaps: [] };
  const result = await runDoubleRead(createClock(log, { failAtRound: 1 }));
  assert.equal(result.ok, false);
  assert.equal(result.rounds, 1);
  assert.deepEqual(log.plays, [1]);
  assert.deepEqual(log.gaps, []);
});

test("两遍之间被取消时不播第二遍", async () => {
  const log: FakeClockLog = { plays: [], gaps: [] };
  const result = await runDoubleRead(createClock(log, { cancelAtGap: true }));
  assert.equal(result.ok, false);
  assert.equal(result.cancelled, true);
  assert.deepEqual(log.plays, [1]);
});

test("第一遍播放被取消时立即结束", async () => {
  const log: FakeClockLog = { plays: [], gaps: [] };
  const result = await runDoubleRead(createClock(log, { cancelAtRound: 1 }));
  assert.equal(result.cancelled, true);
  assert.deepEqual(log.plays, [1]);
  assert.deepEqual(log.gaps, []);
});

test("切换字词后重新开始完整双次朗读", async () => {
  const first: FakeClockLog = { plays: [], gaps: [] };
  const second: FakeClockLog = { plays: [], gaps: [] };
  await runDoubleRead(createClock(first));
  await runDoubleRead(createClock(second));
  assert.deepEqual(first.plays, [1, 2]);
  assert.deepEqual(second.plays, [1, 2]);
});

test("核对页单次播放只朗读一遍且不等待第二遍间隔", async () => {
  const log: FakeClockLog = { plays: [], gaps: [] };
  const clock = createClock(log);
  const result = await runDoubleRead({ ...clock, rounds: 1 });
  assert.equal(result.ok, true);
  assert.equal(result.rounds, 1);
  assert.deepEqual(log.plays, [1]);
  assert.deepEqual(log.gaps, []);
});
