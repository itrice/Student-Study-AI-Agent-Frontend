import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  FAMILY_SESSION_STORAGE_KEY,
  clearFamilyToken,
  getFamilyToken,
  readStoredFamilyToken,
  setFamilyToken,
  writeStoredFamilyToken
} from "../src/lib/auth-storage.ts";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem(key: string) {
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      values.set(key, value);
    },
    removeItem(key: string) {
      values.delete(key);
    }
  };
}

test("家庭会话只写入受控存储并在退出时彻底清除", () => {
  const storage = memoryStorage();
  writeStoredFamilyToken("  token-a  ", storage);
  assert.equal(
    readStoredFamilyToken(storage),
    "token-a",
    "读取时应去除首尾空白"
  );
  assert.equal(storage.getItem(FAMILY_SESSION_STORAGE_KEY), "token-a");

  setFamilyToken("token-b");
  assert.equal(getFamilyToken(), "token-b");
  clearFamilyToken();
  assert.equal(getFamilyToken(), "");
});

test("API 客户端统一附加家庭会话头", () => {
  const apiSource = readFileSync("src/lib/api.ts", "utf8");
  assert.match(apiSource, /headers\.set\("X-Family-Session", token\)/);
  assert.match(apiSource, /response\.status === 401/);
  assert.match(apiSource, /notifyAuthRequired\(\)/);
});

test("学习会话按孩子、领域和学科隔离恢复键", () => {
  const learningSource = readFileSync(
    "src/lib/learning-api.ts",
    "utf8"
  );
  assert.match(
    learningSource,
    /\$\{SESSION_STORAGE_PREFIX\}\.\$\{studentId\}\.\$\{kind\}\.\$\{subject\}/
  );
  assert.match(
    learningSource,
    /subject === "english" \|\| subject === "chinese"/
  );
});

test("Service Worker 不拦截私有 API 和听写音频", () => {
  const worker = readFileSync("static/service-worker.js", "utf8");
  assert.match(worker, /isApiRequest[\s\S]*return;/);
  assert.match(worker, /isVocabAudioRequest/);
  assert.match(worker, /PRIVATE_CACHE_CLEAR_MESSAGE/);
});
