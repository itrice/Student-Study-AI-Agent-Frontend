import { api, type ApiError } from "./api";
import {
  clearFamilyToken,
  getFamilyToken,
  setFamilyToken,
  subscribeAuthRequired
} from "./auth-storage";
import { clearPrivateBrowserCaches } from "./private-cache";

export interface FamilyStudent {
  id: number;
  name: string;
  grade: number;
  status?: string;
}

interface CurrentStudentResponse {
  currentStudent: FamilyStudent;
  currentStudentId: number;
  students: FamilyStudent[];
}

interface FamilyOverview {
  family: {
    id: number;
    name: string;
  };
  quota: {
    maxChildren: number;
  };
}

interface AuthResponse {
  family: FamilyOverview["family"];
  token: string;
}

export interface LoginInput {
  loginName: string;
  password: string;
}

export interface RegisterInput extends LoginInput {
  inviteCode: string;
  familyName: string;
  childName: string;
  childGrade: number;
}

type AuthStatus = "idle" | "loading" | "authenticated" | "anonymous";

export const authState = $state<{
  status: AuthStatus;
  family: FamilyOverview["family"] | null;
  currentStudent: FamilyStudent | null;
  students: FamilyStudent[];
  switchingStudent: boolean;
  error: string;
}>({
  status: "idle",
  family: null,
  currentStudent: null,
  students: [],
  switchingStudent: false,
  error: ""
});

function resetAuthState(error = ""): void {
  authState.status = "anonymous";
  authState.family = null;
  authState.currentStudent = null;
  authState.students = [];
  authState.switchingStudent = false;
  authState.error = error;
}

subscribeAuthRequired(() => {
  clearFamilyToken();
  resetAuthState("家庭会话已失效，请重新登录。");
  void clearPrivateBrowserCaches();
});

async function loadFamilyContext(): Promise<void> {
  const [current, overview] = await Promise.all([
    api<CurrentStudentResponse>("/family/current-student"),
    api<FamilyOverview>("/family")
  ]);
  authState.family = overview.family;
  authState.currentStudent = current.currentStudent;
  authState.students = current.students;
  authState.status = "authenticated";
  authState.error = "";
}

export async function initializeAuth(): Promise<void> {
  if (authState.status !== "idle") return;
  if (!getFamilyToken()) {
    resetAuthState();
    return;
  }
  authState.status = "loading";
  try {
    await loadFamilyContext();
  } catch {
    clearFamilyToken();
    resetAuthState();
  }
}

export async function loginFamily(input: LoginInput): Promise<void> {
  const result = await api<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(input)
  });
  setFamilyToken(result.token);
  authState.status = "loading";
  try {
    await loadFamilyContext();
  } catch (error) {
    clearFamilyToken();
    resetAuthState();
    throw error;
  }
}

export async function registerFamily(input: RegisterInput): Promise<void> {
  const result = await api<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(input)
  });
  setFamilyToken(result.token);
  authState.status = "loading";
  try {
    await loadFamilyContext();
  } catch (error) {
    clearFamilyToken();
    resetAuthState();
    throw error;
  }
}

export async function logoutFamily(): Promise<void> {
  try {
    if (getFamilyToken()) {
      await api("/auth/logout", { method: "POST", body: "{}" });
    }
  } catch {
    // 即使服务端不可达，也必须清除本机家庭会话和私有缓存。
  } finally {
    clearFamilyToken();
    resetAuthState();
    await clearPrivateBrowserCaches();
  }
}

export async function switchCurrentStudent(studentId: number): Promise<void> {
  if (authState.switchingStudent || authState.currentStudent?.id === studentId) {
    return;
  }
  authState.switchingStudent = true;
  authState.error = "";
  try {
    const result = await api<{
      currentStudentId: number;
      currentStudent: FamilyStudent;
    }>("/family/current-student", {
      method: "PUT",
      body: JSON.stringify({ studentId })
    });
    authState.currentStudent = result.currentStudent;
    authState.students = authState.students.map((student) =>
      student.id === result.currentStudentId
        ? result.currentStudent
        : student
    );
    await clearPrivateBrowserCaches();
  } catch (error) {
    const apiError = error as ApiError;
    authState.error = apiError.message || "切换孩子失败，请重试。";
    throw error;
  } finally {
    authState.switchingStudent = false;
  }
}
