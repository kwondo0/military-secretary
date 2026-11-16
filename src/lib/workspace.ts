export type Profile = {
  nickname: string;
  enlistmentDate: string;
  dischargeDate: string;
};

export type ScheduleItem = {
  id: string;
  title: string;
  date: string;
  kind: "task" | "event";
  done: boolean;
};

export type ActivityRecord = {
  id: string;
  kind: "study" | "exercise";
  title: string;
  minutes: number;
  date: string;
};

export type AssetItem = {
  id: string;
  kind: "income" | "expense";
  category: string;
  amount: number;
  date: string;
  note: string;
};

export type DiaryEntry = {
  id: string;
  title: string;
  content: string;
  mood: string;
  date: string;
};

export type WorkspaceData = {
  profile: Profile;
  schedules: ScheduleItem[];
  records: ActivityRecord[];
  assets: AssetItem[];
  diary: DiaryEntry[];
};

export const EMPTY_WORKSPACE: WorkspaceData = {
  profile: { nickname: "", enlistmentDate: "", dischargeDate: "" },
  schedules: [],
  records: [],
  assets: [],
  diary: [],
};

function isDate(value: unknown, optional = false): value is string {
  if (typeof value !== "string") return false;
  if (optional && !value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function parseWorkspace(value: unknown): WorkspaceData | null {
  if (!isRecord(value) || !isRecord(value.profile)) return null;
  const { profile } = value;
  const schedules = value.schedules;
  const records = value.records;
  const assets = value.assets ?? [];
  const diary = value.diary ?? [];

  if (
    typeof profile.nickname !== "string" ||
    profile.nickname.length > 20 ||
    !isDate(profile.enlistmentDate, true) ||
    !isDate(profile.dischargeDate, true) ||
    !Array.isArray(schedules) ||
    schedules.length > 5000 ||
    !Array.isArray(records) ||
    records.length > 5000 ||
    !Array.isArray(assets) ||
    assets.length > 5000 ||
    !Array.isArray(diary) ||
    diary.length > 5000
  ) {
    return null;
  }

  if (
    !schedules.every(
      (item) =>
        isRecord(item) &&
        typeof item.id === "string" &&
        item.id.length <= 100 &&
        typeof item.title === "string" &&
        item.title.length > 0 &&
        item.title.length <= 80 &&
        isDate(item.date) &&
        (item.kind === "task" || item.kind === "event") &&
        typeof item.done === "boolean",
    ) ||
    !records.every(
      (item) =>
        isRecord(item) &&
        typeof item.id === "string" &&
        item.id.length <= 100 &&
        (item.kind === "study" || item.kind === "exercise") &&
        typeof item.title === "string" &&
        item.title.length > 0 &&
        item.title.length <= 80 &&
        Number.isSafeInteger(item.minutes) &&
        Number(item.minutes) > 0 &&
        Number(item.minutes) <= 1440 &&
        isDate(item.date),
    ) ||
    !assets.every(
      (item) =>
        isRecord(item) &&
        typeof item.id === "string" &&
        item.id.length <= 100 &&
        (item.kind === "income" || item.kind === "expense") &&
        typeof item.category === "string" &&
        item.category.length > 0 &&
        item.category.length <= 40 &&
        Number.isSafeInteger(item.amount) &&
        Number(item.amount) > 0 &&
        Number(item.amount) <= 1_000_000_000 &&
        isDate(item.date) &&
        typeof item.note === "string" &&
        item.note.length <= 200,
    ) ||
    !diary.every(
      (item) =>
        isRecord(item) &&
        typeof item.id === "string" &&
        item.id.length <= 100 &&
        typeof item.title === "string" &&
        item.title.length > 0 &&
        item.title.length <= 80 &&
        typeof item.content === "string" &&
        item.content.length <= 5000 &&
        typeof item.mood === "string" &&
        item.mood.length <= 20 &&
        isDate(item.date),
    )
  ) {
    return null;
  }

  return {
    profile: {
      nickname: profile.nickname,
      enlistmentDate: profile.enlistmentDate,
      dischargeDate: profile.dischargeDate,
    },
    schedules: schedules as ScheduleItem[],
    records: records as ActivityRecord[],
    assets: assets as AssetItem[],
    diary: diary as DiaryEntry[],
  };
}
