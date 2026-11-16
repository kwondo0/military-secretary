"use client";

import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Dumbbell,
  Flag,
  FolderHeart,
  LayoutDashboard,
  ListTodo,
  LockKeyhole,
  LogOut,
  PenLine,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { FormEvent } from "react";
import { EMPTY_WORKSPACE } from "@/lib/workspace";
import type { ActivityRecord, AssetItem, DiaryEntry, Profile, ScheduleItem, WorkspaceData } from "@/lib/workspace";

type Section = "dashboard" | "schedule" | "growth" | "service" | "assets" | "diary";
type Modal = "schedule" | "record" | "service" | "asset" | "diary" | null;
type RecordKind = "study" | "exercise";

const STORAGE_KEY = "military-secretary.workspace.v1";
const EMPTY_DATA = EMPTY_WORKSPACE;
type WorkspaceSnapshot = {
  data: WorkspaceData;
  notice: string;
  storageIssue: boolean;
};
const EMPTY_SNAPSHOT: WorkspaceSnapshot = {
  data: EMPTY_DATA,
  notice: "",
  storageIssue: false,
};
let workspaceSnapshot: WorkspaceSnapshot | undefined;
const workspaceListeners = new Set<() => void>();
const weekdays = ["일", "월", "화", "수", "목", "금", "토"];

const sections: { id: Section; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "대시보드", icon: LayoutDashboard },
  { id: "schedule", label: "일정 · 할 일", icon: ListTodo },
  { id: "growth", label: "자기계발", icon: BookOpen },
  { id: "service", label: "복무 관리", icon: Flag },
  { id: "assets", label: "자산 관리", icon: Wallet },
  { id: "diary", label: "나의 기록", icon: FolderHeart },
];

function todayString() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

function dateFromString(value: string) {
  return new Date(`${value}T00:00:00`);
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

function formatDate(value: string, options?: Intl.DateTimeFormatOptions) {
  if (!value) return "날짜 미설정";
  return dateFromString(value).toLocaleDateString(
    "ko-KR",
    options ?? { month: "long", day: "numeric", weekday: "short" },
  );
}

function daysBetween(from: string, to: string) {
  if (!from || !to) return 0;
  return Math.round((dateFromString(to).getTime() - dateFromString(from).getTime()) / 86_400_000);
}

function isDateValue(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function createId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function isWorkspaceData(value: unknown): value is WorkspaceData {
  if (!value || typeof value !== "object") return false;
  const data = value as Record<string, unknown>;
  if (!data.profile || typeof data.profile !== "object") return false;
  const profile = data.profile as Record<string, unknown>;
  const assets = data.assets ?? [];
  const diary = data.diary ?? [];
  return (
    typeof profile.nickname === "string" &&
    isDateValue(profile.enlistmentDate) &&
    isDateValue(profile.dischargeDate) &&
    Array.isArray(data.schedules) &&
    data.schedules.every(isScheduleItem) &&
    Array.isArray(data.records) &&
    data.records.every(isActivityRecord) &&
    Array.isArray(assets) &&
    assets.every(isAssetItem) &&
    Array.isArray(diary) &&
    diary.every(isDiaryEntry)
  );
}

function normalizeWorkspace(value: unknown): WorkspaceData | null {
  if (!isWorkspaceData(value)) return null;
  const data = value as WorkspaceData;
  return { ...data, assets: data.assets ?? [], diary: data.diary ?? [] };
}

function isScheduleItem(value: unknown): value is ScheduleItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.title === "string" &&
    isDateValue(item.date) &&
    (item.kind === "task" || item.kind === "event") &&
    typeof item.done === "boolean"
  );
}

function isActivityRecord(value: unknown): value is ActivityRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    (record.kind === "study" || record.kind === "exercise") &&
    typeof record.title === "string" &&
    typeof record.minutes === "number" &&
    Number.isInteger(record.minutes) &&
    record.minutes > 0 &&
    isDateValue(record.date) &&
    Boolean(record.date)
  );
}

function isAssetItem(value: unknown): value is AssetItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    (item.kind === "income" || item.kind === "expense") &&
    typeof item.category === "string" &&
    typeof item.amount === "number" &&
    Number.isSafeInteger(item.amount) &&
    item.amount > 0 &&
    isDateValue(item.date) &&
    Boolean(item.date) &&
    typeof item.note === "string"
  );
}

function isDiaryEntry(value: unknown): value is DiaryEntry {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.title === "string" &&
    typeof item.content === "string" &&
    typeof item.mood === "string" &&
    isDateValue(item.date) &&
    Boolean(item.date)
  );
}

function subscribeWorkspace(listener: () => void) {
  workspaceListeners.add(listener);
  return () => workspaceListeners.delete(listener);
}

function getWorkspaceSnapshot(): WorkspaceSnapshot {
  if (typeof window === "undefined") return EMPTY_SNAPSHOT;
  if (workspaceSnapshot) return workspaceSnapshot;

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      workspaceSnapshot = EMPTY_SNAPSHOT;
    } else {
      const parsed: unknown = JSON.parse(saved);
      const normalized = normalizeWorkspace(parsed);
      workspaceSnapshot = normalized
        ? { data: normalized, notice: "", storageIssue: false }
        : {
            data: EMPTY_DATA,
            notice: "저장된 데이터 형식이 올바르지 않습니다. 데이터 초기화 후 다시 시작해 주세요.",
            storageIssue: true,
          };
    }
  } catch {
    workspaceSnapshot = {
      data: EMPTY_DATA,
      notice: "브라우저 저장 공간을 읽을 수 없습니다. 브라우저 설정을 확인해 주세요.",
      storageIssue: true,
    };
  }
  return workspaceSnapshot;
}

function publishWorkspace(snapshot: WorkspaceSnapshot) {
  workspaceSnapshot = snapshot;
  workspaceListeners.forEach((listener) => listener());
}

function replaceWorkspaceData(data: WorkspaceData) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    publishWorkspace({ data, notice: "", storageIssue: false });
  } catch {
    publishWorkspace({
      data,
      notice: "브라우저 임시 저장에 실패했어요. 브라우저 저장 공간을 확인해 주세요.",
      storageIssue: true,
    });
  }
}

function saveWorkspace(data: WorkspaceData, successMessage = "변경 사항을 이 브라우저에 저장했어요.") {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    publishWorkspace({ data, notice: successMessage, storageIssue: false });
  } catch {
    publishWorkspace({
      data,
      notice: "저장에 실패했어요. 브라우저 저장 공간을 확인해 주세요.",
      storageIssue: true,
    });
  }
}

function dismissWorkspaceNotice() {
  const snapshot = getWorkspaceSnapshot();
  publishWorkspace({ ...snapshot, notice: "" });
}

function relativeDay(date: string) {
  const gap = daysBetween(todayString(), date);
  if (gap === 0) return "오늘";
  if (gap === 1) return "내일";
  if (gap === -1) return "어제";
  if (gap < -1) return `${Math.abs(gap)}일 전`;
  return formatDate(date, { month: "numeric", day: "numeric" });
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 11) return "좋은 아침이에요";
  if (hour < 18) return "오늘도 알차게 보내봐요";
  return "오늘 하루도 수고했어요";
}

let workspaceSaveQueue: Promise<void> = Promise.resolve();

export default function MilitarySecretary() {
  const snapshot = useSyncExternalStore(
    subscribeWorkspace,
    getWorkspaceSnapshot,
    () => EMPTY_SNAPSHOT,
  );
  const { data, notice, storageIssue } = snapshot;
  const [section, setSection] = useState<Section>("dashboard");
  const [modal, setModal] = useState<Modal>(null);
  const [scheduleDate, setScheduleDate] = useState(todayString());
  const [authMode, setAuthMode] = useState<"checking" | "local" | "database" | "login" | "setup">("checking");
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      try {
        const sessionResponse = await fetch("/api/auth/session", { cache: "no-store" });
        const session = await sessionResponse.json() as {
          mode: "local" | "database";
          authenticated: boolean;
          authConfigured: boolean;
        };
        if (!active) return;
        if (session.mode === "local") {
          setAuthMode("local");
          return;
        }
        if (!session.authConfigured) {
          setAuthMode("setup");
          return;
        }
        if (!session.authenticated) {
          setAuthMode("login");
          return;
        }

        const response = await fetch("/api/workspace", { cache: "no-store" });
        const result = await response.json() as { data?: unknown; empty?: boolean; error?: string };
        if (!response.ok) throw new Error(result.error || "저장된 데이터를 불러오지 못했습니다.");

        const localData = getWorkspaceSnapshot().data;
        if (result.empty) {
          const saveResponse = await fetch("/api/workspace", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(localData),
          });
          if (!saveResponse.ok) throw new Error("기존 브라우저 데이터를 MongoDB로 옮기지 못했습니다.");
        } else if (isWorkspaceData(result.data)) {
          replaceWorkspaceData(normalizeWorkspace(result.data) ?? EMPTY_DATA);
        } else {
          throw new Error("MongoDB에 저장된 데이터 형식이 올바르지 않습니다.");
        }
        setAuthMode("database");
      } catch (error) {
        if (!active) return;
        setAuthError(error instanceof Error ? error.message : "서버에 연결하지 못했습니다.");
        setAuthMode("login");
      }
    };
    void initialize();
    return () => { active = false; };
  }, []);

  const saveData = (next: WorkspaceData) => {
    saveWorkspace(next, authMode === "database" ? "MongoDB에 저장했어요." : "변경 사항을 이 브라우저에 저장했어요.");
    if (authMode !== "database") return;

    workspaceSaveQueue = workspaceSaveQueue.then(async () => {
      try {
        const response = await fetch("/api/workspace", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(next),
        });
        if (!response.ok) {
          const result = await response.json() as { error?: string };
          throw new Error(result.error || "MongoDB에 저장하지 못했습니다.");
        }
      } catch (error) {
        const current = getWorkspaceSnapshot();
        publishWorkspace({
          ...current,
          notice: `${error instanceof Error ? error.message : "MongoDB 저장에 실패했습니다."} 브라우저에는 임시 저장했어요.`,
          storageIssue: current.storageIssue,
        });
      }
    });
  };

  const upcomingSchedules = useMemo(
    () =>
      [...data.schedules]
        .filter((item) => (item.kind === "task" && !item.done) || (item.kind === "event" && item.date >= todayString()))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [data.schedules],
  );
  const currentMonthRecords = useMemo(() => {
    const month = todayString().slice(0, 7);
    return data.records.filter((record) => record.date.startsWith(month));
  }, [data.records]);

  const serviceDays = daysBetween(data.profile.enlistmentDate, data.profile.dischargeDate);
  const elapsedDays = daysBetween(data.profile.enlistmentDate, todayString());
  const remainingDays = data.profile.dischargeDate
    ? Math.max(0, daysBetween(todayString(), data.profile.dischargeDate))
    : null;
  const progress =
    serviceDays > 0 ? Math.min(100, Math.max(0, (elapsedDays / serviceDays) * 100)) : 0;

  const addSchedule = (title: string, date: string, kind: "task" | "event") => {
    saveData({
      ...data,
      schedules: [...data.schedules, { id: createId(), title, date, kind, done: false }].sort(
        (a, b) => a.date.localeCompare(b.date),
      ),
    });
  };

  const addRecord = (kind: RecordKind, title: string, minutes: number, date: string) => {
    saveData({
      ...data,
      records: [{ id: createId(), kind, title, minutes, date }, ...data.records],
    });
  };

  const addAsset = (kind: AssetItem["kind"], category: string, amount: number, date: string, note: string) => {
    saveData({
      ...data,
      assets: [{ id: createId(), kind, category, amount, date, note }, ...data.assets],
    });
  };

  const addDiaryEntry = (title: string, content: string, mood: string, date: string) => {
    saveData({
      ...data,
      diary: [{ id: createId(), title, content, mood, date }, ...data.diary],
    });
  };

  const toggleSchedule = (id: string) => {
    saveData({
      ...data,
      schedules: data.schedules.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item,
      ),
    });
  };

  const deleteSchedule = (id: string) => {
    saveData({ ...data, schedules: data.schedules.filter((item) => item.id !== id) });
  };

  const deleteRecord = (id: string) => {
    saveData({ ...data, records: data.records.filter((record) => record.id !== id) });
  };

  const deleteAsset = (id: string) => {
    saveData({ ...data, assets: data.assets.filter((item) => item.id !== id) });
  };

  const deleteDiaryEntry = (id: string) => {
    saveData({ ...data, diary: data.diary.filter((entry) => entry.id !== id) });
  };

  const openSchedule = (date = todayString()) => {
    setScheduleDate(date);
    setModal("schedule");
  };

  const saveProfile = (profile: Profile) => saveData({ ...data, profile });

  const resetData = () => {
    saveData(EMPTY_DATA);
  };

  const handleLogin = async (password: string) => {
    setAuthError("");
    try {
      const loginResponse = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const loginResult = await loginResponse.json() as { error?: string };
      if (!loginResponse.ok) throw new Error(loginResult.error || "로그인하지 못했습니다.");
      const response = await fetch("/api/workspace", { cache: "no-store" });
      const result = await response.json() as { data?: unknown; empty?: boolean; error?: string };
      if (!response.ok) throw new Error(result.error || "저장된 데이터를 불러오지 못했습니다.");
      if (result.empty) {
        const currentData = getWorkspaceSnapshot().data;
        const saveResponse = await fetch("/api/workspace", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(currentData),
        });
        if (!saveResponse.ok) throw new Error("브라우저 데이터를 MongoDB로 옮기지 못했습니다.");
      } else {
        const remoteData = normalizeWorkspace(result.data);
        if (!remoteData) throw new Error("MongoDB에 저장된 데이터 형식이 올바르지 않습니다.");
        replaceWorkspaceData(remoteData);
      }
      setAuthMode("database");
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "로그인하지 못했습니다.");
    }
  };

  const handleLogout = async () => {
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("로그아웃하지 못했습니다.");
      setAuthError("");
      setAuthMode("login");
      setSection("dashboard");
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "로그아웃하지 못했습니다.");
    }
  };

  if (authMode === "checking") {
    return <div className="route-fallback">군 비서를 준비하고 있어요...</div>;
  }
  if (authMode === "login" || authMode === "setup") {
    return <LoginPage mode={authMode} error={authError} onLogin={handleLogin} />;
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(event) => event.preventDefault()}>
          <span className="brand-mark"><ShieldCheck size={21} strokeWidth={2.2} /></span>
          <span><strong>군 비서</strong><small>MY SERVICE, MY GROWTH</small></span>
        </a>

        <div className="side-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="주 메뉴">
          {sections.map(({ id, label, icon: Icon }) => (
            <button
              className={`nav-link ${section === id ? "active" : ""}`}
              key={id}
              onClick={() => setSection(id)}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-spacer" />
        <div className="privacy-note">
          <div className="privacy-icon"><LockKeyhole size={16} /></div>
          <strong>{authMode === "database" ? "MongoDB에 동기화돼요" : "내 기기에만 저장돼요"}</strong>
          <p>{authMode === "database" ? "비밀번호로 보호된 개인 저장 공간입니다." : "MongoDB 설정 전까지 이 브라우저에 저장합니다."}</p>
        </div>
        <div className="sidebar-footer">
          <span className="online-dot" /><span>{authMode === "database" ? "개인용 동기화" : "개인용"}</span><span className="version">v1.0</span>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>군 비서</span><ChevronRight size={14} />
            <strong>{sections.find((item) => item.id === section)?.label}</strong>
          </div>
          <div className="topbar-right">
            <span className="today-label">
              <CalendarDays size={15} />
              {new Date().toLocaleDateString("ko-KR", {
                year: "numeric", month: "long", day: "numeric", weekday: "short",
              })}
            </span>
            <button className="profile-chip" onClick={() => setModal("service")} title="복무 정보 수정">
              <span className="avatar">{data.profile.nickname.slice(0, 1) || "나"}</span>
              <span>{data.profile.nickname || "내 프로필"}</span><ChevronDown size={14} />
            </button>
            {authMode === "database" ? (
              <button
                className="icon-button"
                onClick={() => void handleLogout()}
                aria-label="로그아웃"
                title="로그아웃"
              >
                <LogOut size={16} />
              </button>
            ) : null}
          </div>
        </header>

        <div className="content-wrap">
          <>
            {notice ? (
              <div className={`notice ${storageIssue ? "notice-error" : ""}`} role="status">
                <span>{notice}</span>
                <button aria-label="알림 닫기" onClick={dismissWorkspaceNotice}><X size={15} /></button>
                {storageIssue ? <button className="notice-reset" onClick={resetData}>데이터 초기화</button> : null}
              </div>
            ) : null}
            {authError ? (
              <div className="notice notice-error" role="alert">
                <span>{authError}</span>
                <button aria-label="오류 알림 닫기" onClick={() => setAuthError("")}><X size={15} /></button>
              </div>
            ) : null}

            {section === "dashboard" ? (
              <Dashboard
                data={data}
                progress={progress}
                remainingDays={remainingDays}
                schedules={upcomingSchedules}
                records={currentMonthRecords}
                onNavigate={setSection}
                onAdd={(type) => type === "schedule" ? openSchedule() : setModal(type)}
                onToggle={toggleSchedule}
                onSetService={() => setModal("service")}
              />
            ) : null}
            {section === "schedule" ? (
              <SchedulePage
                schedules={data.schedules}
                onAdd={openSchedule}
                onToggle={toggleSchedule}
                onDelete={deleteSchedule}
              />
            ) : null}
            {section === "growth" ? (
              <GrowthPage records={data.records} onAdd={() => setModal("record")} onDelete={deleteRecord} />
            ) : null}
            {section === "service" ? (
              <ServicePage profile={data.profile} progress={progress} remainingDays={remainingDays} onEdit={() => setModal("service")} />
            ) : null}
            {section === "assets" ? <AssetsPage items={data.assets} onAdd={() => setModal("asset")} onDelete={deleteAsset} /> : null}
            {section === "diary" ? <DiaryPage entries={data.diary} onAdd={() => setModal("diary")} onDelete={deleteDiaryEntry} /> : null}
          </>
        </div>
      </main>

      <nav className="mobile-nav" aria-label="모바일 주 메뉴">
        {sections.map(({ id, label, icon: Icon }) => (
          <button className={section === id ? "active" : ""} key={id} onClick={() => setSection(id)}>
            <Icon size={19} /><span>{label.split(" · ")[0]}</span>
          </button>
        ))}
      </nav>

      {modal ? (
        <EntryModal
          type={modal}
          initialDate={modal === "schedule" ? scheduleDate : undefined}
          profile={data.profile}
          onClose={() => setModal(null)}
          onSchedule={addSchedule}
          onRecord={addRecord}
          onProfile={saveProfile}
          onAsset={addAsset}
          onDiary={addDiaryEntry}
        />
      ) : null}
    </div>
  );
}

function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>
      {action}
    </div>
  );
}

function Dashboard({
  data,
  progress,
  remainingDays,
  schedules,
  records,
  onNavigate,
  onAdd,
  onToggle,
  onSetService,
}: {
  data: WorkspaceData;
  progress: number;
  remainingDays: number | null;
  schedules: ScheduleItem[];
  records: ActivityRecord[];
  onNavigate: (section: Section) => void;
  onAdd: (modal: Exclude<Modal, null>) => void;
  onToggle: (id: string) => void;
  onSetService: () => void;
}) {
  const todoCount = schedules.filter((item) => item.kind === "task" && !item.done).length;
  const studyMinutes = records.filter((record) => record.kind === "study").reduce((sum, record) => sum + record.minutes, 0);
  const exerciseMinutes = records.filter((record) => record.kind === "exercise").reduce((sum, record) => sum + record.minutes, 0);
  const chartDays = getLastSevenDays();
  const maxMinutes = Math.max(60, ...chartDays.map((day) =>
    records.filter((record) => record.date === day.date).reduce((sum, record) => sum + record.minutes, 0),
  ));

  return (
    <>
      <PageHeading
        eyebrow="PERSONAL COMMAND CENTER"
        title={`${greeting()}${data.profile.nickname ? `, ${data.profile.nickname}님` : ""} 👋`}
        description="복무부터 오늘의 작은 목표까지, 내 페이스대로 관리해요."
        action={<button className="button button-primary" onClick={() => onAdd("schedule")}><Plus size={17} /> 새 일정</button>}
      />

      <section className="hero-card">
        <div className="hero-copy">
          <span className="hero-kicker"><Sparkles size={14} /> MY SERVICE JOURNEY</span>
          {remainingDays === null ? (
            <>
              <h2>나의 복무 여정을 시작해볼까요?</h2>
              <p>입대일과 전역 예정일을 등록하면 진행률을 한눈에 확인할 수 있어요.</p>
              <button className="button button-light" onClick={onSetService}>복무 정보 입력 <ArrowRight size={16} /></button>
            </>
          ) : (
            <>
              <div className="hero-count">
                <span className="d-day-label">전역까지</span><strong>D-{remainingDays}</strong>
                <span className="hero-percent">{Math.round(progress)}% 완료</span>
              </div>
              <p>
                {formatDate(data.profile.enlistmentDate, { year: "numeric", month: "long", day: "numeric" })}
                {" 입대 · "}
                {formatDate(data.profile.dischargeDate, { year: "numeric", month: "long", day: "numeric" })}
                {" 전역 예정"}
              </p>
              <div className="progress-track hero-progress"><span style={{ width: `${progress}%` }} /></div>
            </>
          )}
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" />
          <div className="hero-star star-one">✦</div><div className="hero-star star-two">✧</div>
          <div className="hero-flag"><Flag size={38} strokeWidth={1.4} /></div>
          <div className="hero-date"><span>남은 복무</span><strong>{remainingDays === null ? "—" : `${remainingDays}일`}</strong></div>
        </div>
      </section>

      <div className="stat-grid">
        <StatCard icon={CheckCheck} label="남은 할 일" value={`${todoCount}`} unit="개" note="완료하고 가볍게 비워봐요" color="mint" onClick={() => onNavigate("schedule")} />
        <StatCard icon={BookOpen} label="이번 달 공부" value={`${Math.floor(studyMinutes / 60)}`} unit="시간" note={studyMinutes % 60 ? `${studyMinutes % 60}분도 차곡차곡` : "꾸준함이 실력이 돼요"} color="lavender" onClick={() => onNavigate("growth")} />
        <StatCard icon={Dumbbell} label="이번 달 운동" value={`${Math.floor(exerciseMinutes / 60)}`} unit="시간" note={exerciseMinutes ? `${exerciseMinutes}분 운동했어요` : "오늘의 움직임을 기록해요"} color="peach" onClick={() => onNavigate("growth")} />
      </div>

      <div className="dashboard-grid">
        <section className="panel schedule-panel">
          <div className="panel-heading">
            <div><h2>다가오는 일정</h2><p>잊지 않도록 미리 챙겨봐요</p></div>
            <button className="text-button" onClick={() => onNavigate("schedule")}>전체 보기 <ArrowRight size={15} /></button>
          </div>
          {schedules.length ? (
            <div className="mini-schedule-list">
              {schedules.slice(0, 4).map((item) => <ScheduleRow item={item} key={item.id} onToggle={onToggle} compact />)}
            </div>
          ) : (
            <EmptyState
              icon={CalendarDays}
              title="아직 등록된 일정이 없어요"
              detail="개인 일정이나 할 일을 기록해 보세요."
              action={<button className="subtle-button" onClick={() => onAdd("schedule")}>일정 추가</button>}
            />
          )}
        </section>

        <section className="panel activity-panel">
          <div className="panel-heading">
            <div><h2>이번 주 활동</h2><p>공부와 운동을 꾸준히 쌓아가요</p></div>
            <button className="icon-button" aria-label="자기계발 페이지 보기" onClick={() => onNavigate("growth")}><ArrowRight size={17} /></button>
          </div>
          <div className="chart-legend"><span><i className="legend-study" /> 공부</span><span><i className="legend-exercise" /> 운동</span></div>
          <div className="week-chart" aria-label="최근 7일 공부 및 운동 시간 그래프">
            {chartDays.map((day) => {
              const study = records.filter((record) => record.date === day.date && record.kind === "study").reduce((sum, record) => sum + record.minutes, 0);
              const exercise = records.filter((record) => record.date === day.date && record.kind === "exercise").reduce((sum, record) => sum + record.minutes, 0);
              return (
                <div className="chart-day" key={day.date}>
                  <div className="bar-stack">
                    <span className="bar-study" style={{ height: `${Math.max(study ? 7 : 0, (study / maxMinutes) * 100)}%` }} title={`공부 ${study}분`} />
                    <span className="bar-exercise" style={{ height: `${Math.max(exercise ? 7 : 0, (exercise / maxMinutes) * 100)}%` }} title={`운동 ${exercise}분`} />
                  </div>
                  <span className={day.date === todayString() ? "today" : ""}>{day.label}</span>
                </div>
              );
            })}
          </div>
          <button className="chart-add-link" onClick={() => onAdd("record")}><Plus size={14} /> 오늘 기록 추가하기</button>
        </section>
      </div>

      <div className="quick-actions">
        <span className="quick-title">빠른 기록</span>
        <button onClick={() => onAdd("schedule")}><CalendarDays size={16} /> 일정 추가</button>
        <button onClick={() => onAdd("record")}><Activity size={16} /> 공부 · 운동 기록</button>
        <button onClick={onSetService}><Pencil size={16} /> 복무 정보 수정</button>
      </div>
    </>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  unit,
  note,
  color,
  onClick,
}: {
  icon: typeof CheckCheck;
  label: string;
  value: string;
  unit: string;
  note: string;
  color: string;
  onClick: () => void;
}) {
  return (
    <button className="stat-card" onClick={onClick}>
      <span className={`stat-icon ${color}`}><Icon size={19} /></span>
      <span className="stat-label">{label}</span><span className="stat-value">{value}<small>{unit}</small></span>
      <span className="stat-note">{note}</span><ArrowUpRight className="stat-arrow" size={16} />
    </button>
  );
}

function EmptyState({
  icon: Icon,
  title,
  detail,
  action,
}: {
  icon: typeof CalendarDays;
  title: string;
  detail: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon size={20} /></span>
      <strong>{title}</strong><p>{detail}</p>{action}
    </div>
  );
}

function ScheduleRow({
  item,
  onToggle,
  compact = false,
  onDelete,
}: {
  item: ScheduleItem;
  onToggle: (id: string) => void;
  compact?: boolean;
  onDelete?: (id: string) => void;
}) {
  return (
    <div className={`schedule-row ${item.done ? "is-done" : ""}`}>
      {item.kind === "task" ? (
        <button className={`task-check ${item.done ? "checked" : ""}`} aria-label={item.done ? "할 일 미완료로 표시" : "할 일 완료로 표시"} onClick={() => onToggle(item.id)}>
          {item.done ? <Check size={13} /> : null}
        </button>
      ) : <span className="event-marker"><CalendarDays size={15} /></span>}
      <div className="schedule-info"><strong>{item.title}</strong><span>{item.kind === "event" ? "일정" : "할 일"} · {relativeDay(item.date)}</span></div>
      {!compact ? <span className="schedule-date">{formatDate(item.date)}</span> : null}
      {onDelete ? <button className="row-delete" aria-label="삭제" onClick={() => onDelete(item.id)}><Trash2 size={15} /></button> : null}
    </div>
  );
}

function SchedulePage({
  schedules,
  onAdd,
  onToggle,
  onDelete,
}: {
  schedules: ScheduleItem[];
  onAdd: (date: string) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [displayedMonth, setDisplayedMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(todayString());
  const [filter, setFilter] = useState<"all" | "todo" | "done">("all");
  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth(), 1);
    const firstDay = new Date(firstOfMonth);
    firstDay.setDate(firstDay.getDate() - firstOfMonth.getDay());
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(firstDay);
      date.setDate(firstDay.getDate() + index);
      return date;
    });
  }, [displayedMonth]);
  const schedulesByDate = useMemo(
    () => schedules.reduce<Map<string, ScheduleItem[]>>((byDate, item) => {
      const items = byDate.get(item.date) ?? [];
      items.push(item);
      byDate.set(item.date, items);
      return byDate;
    }, new Map()),
    [schedules],
  );
  const selectedDateSchedules = (schedulesByDate.get(selectedDate) ?? [])
    .filter((item) =>
      filter === "all" ? true : filter === "done" ? item.kind === "task" && item.done : item.kind === "task" && !item.done,
    )
    .sort((a, b) => a.title.localeCompare(b.title));
  const openCount = schedules.filter((item) => item.kind === "task" && !item.done).length;
  const monthLabel = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long" }).format(displayedMonth);
  const selectedDateLabel = formatDate(selectedDate, { year: "numeric", month: "long", day: "numeric", weekday: "long" });

  const changeMonth = (amount: number) => {
    const nextMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() + amount, 1);
    setDisplayedMonth(nextMonth);
    setSelectedDate(dateKey(nextMonth));
  };

  const goToToday = () => {
    const today = new Date();
    setDisplayedMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDate(todayString());
  };

  const handleDateClick = (date: Date, isCurrentMonth: boolean) => {
    const key = dateKey(date);
    if (!isCurrentMonth) setDisplayedMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    setSelectedDate(key);
    onAdd(key);
  };

  return (
    <>
      <PageHeading
        eyebrow="PLAN YOUR DAYS"
        title="일정과 할 일"
        description={`달력에서 날짜를 눌러 일정을 추가해요. 아직 할 일 ${openCount}개가 남아 있어요.`}
        action={<button className="button button-primary" onClick={() => onAdd(selectedDate)}><Plus size={17} /> 선택 날짜에 추가</button>}
      />
      <section className="panel calendar-panel">
        <div className="calendar-toolbar">
          <div className="calendar-month-nav">
            <button className="icon-button" aria-label="이전 달" onClick={() => changeMonth(-1)}><ChevronLeft size={17} /></button>
            <h2>{monthLabel}</h2>
            <button className="icon-button" aria-label="다음 달" onClick={() => changeMonth(1)}><ChevronRight size={17} /></button>
          </div>
          <button className="button button-secondary calendar-today-button" onClick={goToToday}>오늘</button>
        </div>
        <div className="calendar-grid" role="grid" aria-label={`${monthLabel} 일정 달력`}>
          {weekdays.map((day) => <div className="calendar-weekday" role="columnheader" key={day}>{day}</div>)}
          {calendarDays.map((date) => {
            const key = dateKey(date);
            const daySchedules = schedulesByDate.get(key) ?? [];
            const isCurrentMonth = date.getMonth() === displayedMonth.getMonth();
            const isToday = key === todayString();
            const isSelected = key === selectedDate;
            const monthText = new Intl.DateTimeFormat("ko-KR", { month: "long" }).format(date);
            return (
              <button
                type="button"
                role="gridcell"
                aria-selected={isSelected}
                aria-label={`${monthText} ${date.getDate()}일, 일정 ${daySchedules.length}개. 눌러서 추가`}
                className={`calendar-day${isCurrentMonth ? "" : " outside-month"}${isToday ? " today" : ""}${isSelected ? " selected" : ""}`}
                key={key}
                onClick={() => handleDateClick(date, isCurrentMonth)}
              >
                <span className="calendar-day-number">{date.getDate()}</span>
                <span className="calendar-day-items">
                  {daySchedules.slice(0, 2).map((item) => (
                    <span
                      className={`calendar-item ${item.kind}${item.done ? " done" : ""}`}
                      key={item.id}
                      title={`${item.kind === "task" ? "할 일" : "일정"}: ${item.title}`}
                    >
                      {item.title}
                    </span>
                  ))}
                  {daySchedules.length > 2 ? <span className="calendar-more">+{daySchedules.length - 2}개</span> : null}
                </span>
              </button>
            );
          })}
        </div>
        <div className="calendar-hint"><span className="calendar-legend event" /> 일정 <span className="calendar-legend task" /> 할 일 <span>날짜를 누르면 바로 추가할 수 있어요.</span></div>
      </section>

      <section className="panel full-panel">
        <div className="selected-day-heading">
          <div><span className="eyebrow">SELECTED DAY</span><h2>{selectedDateLabel}</h2></div>
          <button className="button button-primary" onClick={() => onAdd(selectedDate)}><Plus size={16} /> 이 날짜에 추가</button>
        </div>
        <div className="list-toolbar">
          <div className="filter-tabs">
            {([["all", "전체"], ["todo", "할 일"], ["done", "완료"]] as const).map(([id, label]) => (
              <button className={filter === id ? "active" : ""} key={id} onClick={() => setFilter(id)}>{label}</button>
            ))}
          </div>
          <span className="list-count">{selectedDateSchedules.length}개 항목</span>
        </div>
        {selectedDateSchedules.length ? (
          <div className="full-schedule-list">
            {selectedDateSchedules.map((item) => <ScheduleRow item={item} key={item.id} onToggle={onToggle} onDelete={onDelete} />)}
          </div>
        ) : (
          <EmptyState
            icon={ListTodo}
            title={filter === "done" ? "완료한 할 일이 없어요" : "이 날짜에는 일정이 없어요"}
            detail="달력에서 날짜를 누르면 바로 일정을 추가할 수 있어요."
            action={<button className="button button-primary" onClick={() => onAdd(selectedDate)}><Plus size={16} /> 이 날짜에 추가</button>}
          />
        )}
      </section>
      <div className="inline-tip"><CircleHelp size={16} /> 날짜를 선택하면 해당 날짜로 바로 추가할 수 있어요. 할 일은 날짜 아래에서 완료할 수 있습니다.</div>
    </>
  );
}

function getLastSevenDays() {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return { date: key, label: weekdays[date.getDay()] };
  });
}

function GrowthPage({
  records,
  onAdd,
  onDelete,
}: {
  records: ActivityRecord[];
  onAdd: () => void;
  onDelete: (id: string) => void;
}) {
  const [filter, setFilter] = useState<"all" | RecordKind>("all");
  const monthRecords = records.filter((record) => record.date.startsWith(todayString().slice(0, 7)));
  const filtered = records
    .filter((record) => filter === "all" || record.kind === filter)
    .sort((a, b) => b.date.localeCompare(a.date));
  const studyRecords = monthRecords.filter((record) => record.kind === "study");
  const exerciseRecords = monthRecords.filter((record) => record.kind === "exercise");
  const studyMinutes = studyRecords.reduce((sum, record) => sum + record.minutes, 0);
  const exerciseMinutes = exerciseRecords.reduce((sum, record) => sum + record.minutes, 0);
  return (
    <>
      <PageHeading
        eyebrow="SMALL STEPS, BIG GROWTH"
        title="자기계발 기록"
        description="공부와 운동의 시간을 기록하고 나만의 페이스를 찾아봐요."
        action={<button className="button button-primary" onClick={onAdd}><Plus size={17} /> 기록 추가</button>}
      />
      <div className="growth-summary-grid">
        <div className="growth-summary study-summary">
          <span className="summary-icon"><BookOpen size={19} /></span>
          <div><span>이번 달 공부</span><strong>{formatMinutes(studyMinutes)}</strong></div><small>{studyRecords.length}회 기록</small>
        </div>
        <div className="growth-summary exercise-summary">
          <span className="summary-icon"><Dumbbell size={19} /></span>
          <div><span>이번 달 운동</span><strong>{formatMinutes(exerciseMinutes)}</strong></div><small>{exerciseRecords.length}회 기록</small>
        </div>
      </div>
      <section className="panel full-panel">
        <div className="list-toolbar">
          <div className="filter-tabs">
            {([["all", "전체"], ["study", "공부"], ["exercise", "운동"]] as const).map(([id, label]) => (
              <button className={filter === id ? "active" : ""} key={id} onClick={() => setFilter(id)}>{label}</button>
            ))}
          </div>
          <span className="list-count">{filtered.length}개 기록</span>
        </div>
        {filtered.length ? (
          <div className="record-list">
            {filtered.map((record) => (
              <div className="record-row" key={record.id}>
                <span className={`record-icon ${record.kind}`}>{record.kind === "study" ? <BookOpen size={17} /> : <Dumbbell size={17} />}</span>
                <div className="record-info"><strong>{record.title}</strong><span>{record.kind === "study" ? "공부" : "운동"} · {formatDate(record.date)}</span></div>
                <strong className="record-duration">{formatMinutes(record.minutes)}</strong>
                <button className="row-delete" aria-label="기록 삭제" onClick={() => onDelete(record.id)}><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Activity}
            title="아직 기록이 없어요"
            detail="오늘의 공부나 운동을 기록해 보세요."
            action={<button className="button button-primary" onClick={onAdd}><Plus size={16} /> 첫 기록 추가</button>}
          />
        )}
      </section>
    </>
  );
}

function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest}분`;
  return rest ? `${hours}시간 ${rest}분` : `${hours}시간`;
}

function ServicePage({
  profile,
  progress,
  remainingDays,
  onEdit,
}: {
  profile: Profile;
  progress: number;
  remainingDays: number | null;
  onEdit: () => void;
}) {
  const serviceDays = daysBetween(profile.enlistmentDate, profile.dischargeDate);
  const elapsed = profile.enlistmentDate ? Math.max(0, daysBetween(profile.enlistmentDate, todayString())) : 0;
  return (
    <>
      <PageHeading
        eyebrow="MY SERVICE"
        title="복무 관리"
        description="복무 일정을 확인하고, 나의 시간을 차근차근 기록해요."
        action={<button className="button button-secondary" onClick={onEdit}><Pencil size={16} /> 정보 수정</button>}
      />
      {profile.enlistmentDate && profile.dischargeDate ? (
        <>
          <section className="service-overview panel">
            <div className="service-overview-top">
              <div>
                <span className="service-chip"><Flag size={14} /> 나의 복무 여정</span>
                <h2>{remainingDays === 0 ? "복무 여정의 마지막 날이에요" : `전역까지 ${remainingDays}일`}</h2>
                <p>오늘도 한 걸음씩, 나만의 속도로 나아가요.</p>
              </div>
              <div className="service-big-percent">{Math.round(progress)}<small>%</small></div>
            </div>
            <div className="progress-track service-progress"><span style={{ width: `${progress}%` }} /></div>
            <div className="service-range">
              <span><small>입대일</small><strong>{formatDate(profile.enlistmentDate, { year: "numeric", month: "long", day: "numeric" })}</strong></span>
              <span><small>전역 예정일</small><strong>{formatDate(profile.dischargeDate, { year: "numeric", month: "long", day: "numeric" })}</strong></span>
            </div>
          </section>
          <div className="service-stats">
            <div className="panel service-stat"><span className="service-stat-icon mint"><Clock3 size={18} /></span><small>함께한 날</small><strong>{elapsed}<i>일</i></strong></div>
            <div className="panel service-stat"><span className="service-stat-icon blue"><Flag size={18} /></span><small>전체 복무 기간</small><strong>{Math.max(0, serviceDays)}<i>일</i></strong></div>
            <div className="panel service-stat"><span className="service-stat-icon peach"><Sparkles size={18} /></span><small>남은 복무</small><strong>{remainingDays}<i>일</i></strong></div>
          </div>
        </>
      ) : (
        <section className="panel service-empty">
          <span className="empty-icon"><Flag size={21} /></span>
          <h2>복무 정보를 등록해 주세요</h2>
          <p>입대일과 전역 예정일을 입력하면 복무 진행률과 남은 기간을 계산해 드려요.</p>
          <button className="button button-primary" onClick={onEdit}><Plus size={16} /> 복무 정보 등록</button>
        </section>
      )}
      <div className="inline-tip"><LockKeyhole size={16} /> 복무 정보는 이 브라우저에만 저장됩니다. 군사기밀이나 부대 내부 정보는 입력하지 마세요.</div>
    </>
  );
}

function formatWon(amount: number) {
  return `${new Intl.NumberFormat("ko-KR").format(amount)}원`;
}

function AssetsPage({
  items,
  onAdd,
  onDelete,
}: {
  items: AssetItem[];
  onAdd: () => void;
  onDelete: (id: string) => void;
}) {
  const [filter, setFilter] = useState<"all" | AssetItem["kind"]>("all");
  const month = todayString().slice(0, 7);
  const monthlyItems = items.filter((item) => item.date.startsWith(month));
  const income = monthlyItems.filter((item) => item.kind === "income").reduce((sum, item) => sum + item.amount, 0);
  const expense = monthlyItems.filter((item) => item.kind === "expense").reduce((sum, item) => sum + item.amount, 0);
  const filtered = items
    .filter((item) => filter === "all" || item.kind === filter)
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      <PageHeading
        eyebrow="PERSONAL FINANCE"
        title="자산 관리"
        description="수입과 지출을 기록하고 이번 달의 흐름을 살펴봐요."
        action={<button className="button button-primary" onClick={onAdd}><Plus size={17} /> 내역 추가</button>}
      />
      <div className="asset-summary-grid">
        <div className="asset-summary income-summary"><span>이번 달 수입</span><strong>{formatWon(income)}</strong></div>
        <div className="asset-summary expense-summary"><span>이번 달 지출</span><strong>{formatWon(expense)}</strong></div>
        <div className="asset-summary balance-summary"><span>이번 달 잔액</span><strong>{formatWon(income - expense)}</strong></div>
      </div>
      <section className="panel full-panel">
        <div className="list-toolbar">
          <div className="filter-tabs">
            {([["all", "전체"], ["income", "수입"], ["expense", "지출"]] as const).map(([id, label]) => (
              <button className={filter === id ? "active" : ""} key={id} onClick={() => setFilter(id)}>{label}</button>
            ))}
          </div>
          <span className="list-count">{filtered.length}개 내역</span>
        </div>
        {filtered.length ? (
          <div className="record-list">
            {filtered.map((item) => (
              <div className="record-row" key={item.id}>
                <span className={`asset-kind-icon ${item.kind}`}>{item.kind === "income" ? "＋" : "－"}</span>
                <div className="record-info">
                  <strong>{item.category}</strong>
                  <span>{formatDate(item.date)}{item.note ? ` · ${item.note}` : ""}</span>
                </div>
                <strong className={`asset-amount ${item.kind}`}>{item.kind === "income" ? "+" : "−"}{formatWon(item.amount)}</strong>
                <button className="row-delete" aria-label="내역 삭제" onClick={() => onDelete(item.id)}><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Wallet}
            title="아직 자산 내역이 없어요"
            detail="용돈이나 생활비를 기록하면 한 달 흐름을 확인할 수 있어요."
            action={<button className="button button-primary" onClick={onAdd}><Plus size={16} /> 첫 내역 추가</button>}
          />
        )}
      </section>
      <div className="inline-tip"><LockKeyhole size={16} /> 금융 계정이나 카드 정보를 입력하지 마세요. 직접 기록한 금액만 저장합니다.</div>
    </>
  );
}

function DiaryPage({
  entries,
  onAdd,
  onDelete,
}: {
  entries: DiaryEntry[];
  onAdd: () => void;
  onDelete: (id: string) => void;
}) {
  const sortedEntries = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <PageHeading
        eyebrow="MY JOURNEY"
        title="나의 기록"
        description="하루의 생각과 작은 변화를 나만의 일기로 남겨요."
        action={<button className="button button-primary" onClick={onAdd}><PenLine size={16} /> 일기 쓰기</button>}
      />
      {sortedEntries.length ? (
        <div className="diary-list">
          {sortedEntries.map((entry) => (
            <article className="panel diary-card" key={entry.id}>
              <div className="diary-card-top">
                <span className="service-chip">{entry.mood || "오늘의 기록"}</span>
                <span>{formatDate(entry.date, { year: "numeric", month: "long", day: "numeric", weekday: "long" })}</span>
                <button className="row-delete" aria-label="일기 삭제" onClick={() => onDelete(entry.id)}><Trash2 size={15} /></button>
              </div>
              <h2>{entry.title}</h2>
              <p>{entry.content}</p>
            </article>
          ))}
        </div>
      ) : (
        <section className="panel service-empty">
          <span className="empty-icon"><FolderHeart size={21} /></span>
          <h2>첫 번째 기록을 남겨볼까요?</h2>
          <p>오늘 기억하고 싶은 일이나 스스로에게 해주고 싶은 말을 적어 보세요.</p>
          <button className="button button-primary" onClick={onAdd}><PenLine size={16} /> 일기 쓰기</button>
        </section>
      )}
      <div className="inline-tip"><LockKeyhole size={16} /> 개인적인 기록은 앱 비밀번호로 보호됩니다. 민감한 군사 정보는 적지 마세요.</div>
    </>
  );
}

function LoginPage({
  mode,
  error,
  onLogin,
}: {
  mode: "login" | "setup";
  error: string;
  onLogin: (password: string) => Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    await onLogin(password);
    setSubmitting(false);
  };

  return (
    <main className="auth-page">
      <section className="panel auth-card">
        <span className="brand-mark"><ShieldCheck size={22} /></span>
        <span className="eyebrow">MY MILITARY SECRETARY</span>
        <h1>{mode === "login" ? "다시 오셨군요" : "MongoDB 연결 설정"}</h1>
        {mode === "login" ? (
          <form onSubmit={handleSubmit}>
            <p>개인 데이터 보호를 위해 앱 비밀번호를 입력해 주세요.</p>
            <label className="form-field"><span>앱 비밀번호</span><input autoFocus type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
            {error ? <p className="form-error" role="alert">{error}</p> : null}
            <button className="button button-primary auth-submit" disabled={submitting}>{submitting ? "확인 중..." : "로그인"}</button>
          </form>
        ) : (
          <>
            <p>MongoDB를 사용하려면 프로젝트 루트에 <code>.env.local</code>을 만들고 연결 정보를 설정한 다음 서버를 다시 시작하세요.</p>
            <pre className="env-example">{`MONGODB_URI=mongodb+srv://<계정>:<비밀번호>@<클러스터>/
MONGODB_DB=military_secretary
APP_PASSWORD=나만_아는_비밀번호
SESSION_SECRET=32자_이상의_무작위_문자열`}</pre>
            <p className="auth-help">설정 예시는 프로젝트의 <code>.env.example</code>에도 있습니다. 비밀값을 코드에 넣거나 공유 저장소에 올리지 마세요.</p>
          </>
        )}
      </section>
    </main>
  );
}

function EntryModal({
  type,
  initialDate,
  profile,
  onClose,
  onSchedule,
  onRecord,
  onProfile,
  onAsset,
  onDiary,
}: {
  type: Exclude<Modal, null>;
  initialDate?: string;
  profile: Profile;
  onClose: () => void;
  onSchedule: (title: string, date: string, kind: "task" | "event") => void;
  onRecord: (kind: RecordKind, title: string, minutes: number, date: string) => void;
  onProfile: (profile: Profile) => void;
  onAsset: (kind: AssetItem["kind"], category: string, amount: number, date: string, note: string) => void;
  onDiary: (title: string, content: string, mood: string, date: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(initialDate ?? todayString());
  const [itemKind, setItemKind] = useState<"task" | "event">("task");
  const [recordKind, setRecordKind] = useState<RecordKind>("study");
  const [minutes, setMinutes] = useState("30");
  const [assetKind, setAssetKind] = useState<AssetItem["kind"]>("expense");
  const [category, setCategory] = useState("식비");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [content, setContent] = useState("");
  const [mood, setMood] = useState("보통");
  const [nickname, setNickname] = useState(profile.nickname);
  const [enlistmentDate, setEnlistmentDate] = useState(profile.enlistmentDate);
  const [dischargeDate, setDischargeDate] = useState(profile.dischargeDate);
  const [error, setError] = useState("");
  const heading =
    type === "schedule" ? "일정 추가" :
      type === "record" ? "활동 기록" :
        type === "service" ? "복무 정보" :
          type === "asset" ? "자산 내역 추가" : "일기 쓰기";

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (type === "schedule") {
      if (!title.trim()) return setError("일정 제목을 입력해 주세요.");
      onSchedule(title.trim(), date, itemKind);
    } else if (type === "record") {
      const parsedMinutes = Number(minutes);
      if (!title.trim()) return setError("활동 이름을 입력해 주세요.");
      if (!Number.isInteger(parsedMinutes) || parsedMinutes < 1 || parsedMinutes > 1440) {
        return setError("시간은 1분 이상 24시간 이하로 입력해 주세요.");
      }
      onRecord(recordKind, title.trim(), parsedMinutes, date);
    } else if (type === "service") {
      if (!enlistmentDate || !dischargeDate) return setError("입대일과 전역 예정일을 모두 입력해 주세요.");
      if (dischargeDate <= enlistmentDate) return setError("전역 예정일은 입대일 이후여야 해요.");
      onProfile({ nickname: nickname.trim(), enlistmentDate, dischargeDate });
    } else if (type === "asset") {
      const parsedAmount = Number(amount);
      if (!category.trim()) return setError("분류를 입력해 주세요.");
      if (!Number.isSafeInteger(parsedAmount) || parsedAmount < 1 || parsedAmount > 1_000_000_000) {
        return setError("금액은 1원 이상 10억 원 이하의 정수로 입력해 주세요.");
      }
      onAsset(assetKind, category.trim(), parsedAmount, date, note.trim());
    } else {
      if (!title.trim()) return setError("일기 제목을 입력해 주세요.");
      if (content.trim().length > 5000) return setError("일기 내용은 5,000자 이내로 입력해 주세요.");
      onDiary(title.trim(), content.trim(), mood, date);
    }
    onClose();
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="entry-modal" role="dialog" aria-modal="true" aria-labelledby="modal-heading">
        <div className="modal-heading">
          <div><span className="eyebrow">MY MILITARY SECRETARY</span><h2 id="modal-heading">{heading}</h2></div>
          <button className="icon-button" aria-label="닫기" onClick={onClose}><X size={18} /></button>
        </div>
        <form onSubmit={handleSubmit}>
          {type === "schedule" ? (
            <>
              <div className="segmented-control">
                <button type="button" className={itemKind === "task" ? "active" : ""} onClick={() => setItemKind("task")}><CheckCheck size={15} /> 할 일</button>
                <button type="button" className={itemKind === "event" ? "active" : ""} onClick={() => setItemKind("event")}><CalendarDays size={15} /> 일정</button>
              </div>
              <label className="form-field">
                <span>{itemKind === "task" ? "할 일 이름" : "일정 이름"}</span>
                <input autoFocus maxLength={80} placeholder={itemKind === "task" ? "예: 영어 단어 20개 외우기" : "예: 개인 약속"} value={title} onChange={(event) => setTitle(event.target.value)} />
              </label>
              <label className="form-field"><span>날짜</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
            </>
          ) : null}
          {type === "record" ? (
            <>
              <div className="segmented-control">
                <button type="button" className={recordKind === "study" ? "active" : ""} onClick={() => setRecordKind("study")}><BookOpen size={15} /> 공부</button>
                <button type="button" className={recordKind === "exercise" ? "active" : ""} onClick={() => setRecordKind("exercise")}><Dumbbell size={15} /> 운동</button>
              </div>
              <label className="form-field">
                <span>활동 이름</span>
                <input autoFocus maxLength={80} placeholder={recordKind === "study" ? "예: 독서, 자격증 공부" : "예: 달리기, 근력 운동"} value={title} onChange={(event) => setTitle(event.target.value)} />
              </label>
              <div className="form-row">
                <label className="form-field"><span>시간 (분)</span><input type="number" min="1" max="1440" step="1" value={minutes} onChange={(event) => setMinutes(event.target.value)} required /></label>
                <label className="form-field"><span>날짜</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
              </div>
            </>
          ) : null}
          {type === "service" ? (
            <>
              <div className="profile-form-note"><LockKeyhole size={15} /> 복무 일정 계산에 필요한 정보만 저장합니다.</div>
              <label className="form-field"><span>닉네임 <small>선택</small></span><input autoFocus maxLength={20} placeholder="화면에 표시할 이름" value={nickname} onChange={(event) => setNickname(event.target.value)} /></label>
              <div className="form-row">
                <label className="form-field"><span>입대일</span><input type="date" value={enlistmentDate} onChange={(event) => setEnlistmentDate(event.target.value)} required /></label>
                <label className="form-field"><span>전역 예정일</span><input type="date" value={dischargeDate} onChange={(event) => setDischargeDate(event.target.value)} required /></label>
              </div>
              <p className="form-help">군사기밀, 부대 내부 정보, 작전·근무 관련 내용은 입력하지 마세요.</p>
            </>
          ) : null}
          {type === "asset" ? (
            <>
              <div className="segmented-control">
                <button type="button" className={assetKind === "income" ? "active" : ""} onClick={() => setAssetKind("income")}>수입</button>
                <button type="button" className={assetKind === "expense" ? "active" : ""} onClick={() => setAssetKind("expense")}>지출</button>
              </div>
              <div className="form-row">
                <label className="form-field"><span>분류</span><input autoFocus maxLength={40} placeholder={assetKind === "income" ? "예: 월급, 용돈" : "예: 식비, 생필품"} value={category} onChange={(event) => setCategory(event.target.value)} required /></label>
                <label className="form-field"><span>금액 (원)</span><input type="number" min="1" max="1000000000" step="1" placeholder="예: 10000" value={amount} onChange={(event) => setAmount(event.target.value)} required /></label>
              </div>
              <label className="form-field"><span>날짜</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
              <label className="form-field"><span>메모 <small>선택</small></span><input maxLength={200} placeholder="간단한 메모" value={note} onChange={(event) => setNote(event.target.value)} /></label>
            </>
          ) : null}
          {type === "diary" ? (
            <>
              <div className="form-row">
                <label className="form-field"><span>제목</span><input autoFocus maxLength={80} placeholder="오늘 기억하고 싶은 일" value={title} onChange={(event) => setTitle(event.target.value)} required /></label>
                <label className="form-field"><span>기분</span><select value={mood} onChange={(event) => setMood(event.target.value)}><option>아주 좋아요</option><option>좋아요</option><option>보통</option><option>조금 지쳐요</option><option>힘들어요</option></select></label>
              </div>
              <label className="form-field"><span>날짜</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
              <label className="form-field"><span>오늘의 기록</span><textarea maxLength={5000} rows={6} placeholder="오늘 하루는 어땠나요?" value={content} onChange={(event) => setContent(event.target.value)} /></label>
              <p className="form-help">개인적인 감정이나 일상만 기록하고, 군사기밀이나 부대 내부 정보는 입력하지 마세요.</p>
            </>
          ) : null}
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={onClose}>취소</button>
            <button type="submit" className="button button-primary"><Check size={16} /> 저장하기</button>
          </div>
        </form>
      </section>
    </div>
  );
}
