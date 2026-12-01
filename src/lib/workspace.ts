import { isServiceType } from "@/lib/service-dates";
import type { ServiceType } from "@/lib/service-dates";

export type Profile = {
  nickname: string;
  serviceType: ServiceType;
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

export type VirtualFinanceSettings = {
  monthlySalary: number;
  payday: number;
  startMonth: string;
  openingBalance: number;
  savingsAmounts: [number, number];
};

export type DiaryEntry = {
  id: string;
  title: string;
  content: string;
  mood: string;
  date: string;
};

export type VacationKind = "annual" | "reward" | "other";

export type VacationUsage = {
  id: string;
  kind: VacationKind;
  days: number;
  date: string;
  note: string;
};

export type VacationData = {
  allocations: [number, number, number];
  usages: VacationUsage[];
};

export type WorkspaceData = {
  profile: Profile;
  schedules: ScheduleItem[];
  records: ActivityRecord[];
  assets: AssetItem[];
  virtualFinance: VirtualFinanceSettings | null;
  vacation: VacationData;
  diary: DiaryEntry[];
};

export const EMPTY_VACATION: VacationData = {
  allocations: [0, 0, 0],
  usages: [],
};

export const EMPTY_WORKSPACE: WorkspaceData = {
  profile: { nickname: "", serviceType: "army", enlistmentDate: "", dischargeDate: "" },
  schedules: [],
  records: [],
  assets: [],
  virtualFinance: null,
  vacation: EMPTY_VACATION,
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
  const serviceType = profile.serviceType === undefined ? "army" : profile.serviceType;
  const schedules = value.schedules;
  const records = value.records;
  const assets = value.assets ?? [];
  const virtualFinance = value.virtualFinance ?? null;
  const vacation = value.vacation ?? EMPTY_VACATION;
  const diary = value.diary ?? [];

  if (
    typeof profile.nickname !== "string" ||
    profile.nickname.length > 20 ||
    !isServiceType(serviceType) ||
    !isDate(profile.enlistmentDate, true) ||
    !isDate(profile.dischargeDate, true) ||
    !Array.isArray(schedules) ||
    schedules.length > 5000 ||
    !Array.isArray(records) ||
    records.length > 5000 ||
    !Array.isArray(assets) ||
    assets.length > 5000 ||
    (virtualFinance !== null &&
      (!isRecord(virtualFinance) ||
        !Number.isSafeInteger(virtualFinance.monthlySalary) ||
        Number(virtualFinance.monthlySalary) < 1 ||
        Number(virtualFinance.monthlySalary) > 10_000_000 ||
        !Number.isInteger(virtualFinance.payday) ||
        Number(virtualFinance.payday) < 1 ||
        Number(virtualFinance.payday) > 28 ||
        typeof virtualFinance.startMonth !== "string" ||
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(virtualFinance.startMonth) ||
        virtualFinance.startMonth < "2000-01" ||
        !Number.isSafeInteger(virtualFinance.openingBalance) ||
        Number(virtualFinance.openingBalance) < 0 ||
        Number(virtualFinance.openingBalance) > 1_000_000_000 ||
        !Array.isArray(virtualFinance.savingsAmounts) ||
        virtualFinance.savingsAmounts.length !== 2 ||
        !virtualFinance.savingsAmounts.every(
          (amount) => Number.isSafeInteger(amount) && Number(amount) >= 0 && Number(amount) <= 300_000,
        ) ||
        Number(virtualFinance.savingsAmounts[0]) + Number(virtualFinance.savingsAmounts[1]) > 550_000 ||
        Number(virtualFinance.savingsAmounts[0]) + Number(virtualFinance.savingsAmounts[1]) >
          Number(virtualFinance.monthlySalary))) ||
    !isRecord(vacation) ||
    !Array.isArray(vacation.allocations) ||
    vacation.allocations.length !== 3 ||
    !vacation.allocations.every(
      (days) => Number.isFinite(days) && Number(days) >= 0 && Number(days) <= 365 && Number(days) * 2 % 1 === 0,
    ) ||
    !Array.isArray(vacation.usages) ||
    vacation.usages.length > 5000 ||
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
    !vacation.usages.every(
      (item) =>
        isRecord(item) &&
        typeof item.id === "string" &&
        item.id.length <= 100 &&
        (item.kind === "annual" || item.kind === "reward" || item.kind === "other") &&
        Number.isFinite(item.days) &&
        Number(item.days) > 0 &&
        Number(item.days) <= 365 &&
        Number(item.days) * 2 % 1 === 0 &&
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
      serviceType,
      enlistmentDate: profile.enlistmentDate,
      dischargeDate: profile.dischargeDate,
    },
    schedules: schedules as ScheduleItem[],
    records: records as ActivityRecord[],
    assets: assets as AssetItem[],
    virtualFinance: virtualFinance
      ? {
          monthlySalary: Number(virtualFinance.monthlySalary),
          payday: Number(virtualFinance.payday),
          startMonth: virtualFinance.startMonth as string,
          openingBalance: Number(virtualFinance.openingBalance),
          savingsAmounts: [
            Number((virtualFinance.savingsAmounts as unknown[])[0]),
            Number((virtualFinance.savingsAmounts as unknown[])[1]),
          ],
        }
      : null,
    vacation: {
      allocations: [
        Number((vacation.allocations as unknown[])[0]),
        Number((vacation.allocations as unknown[])[1]),
        Number((vacation.allocations as unknown[])[2]),
      ],
      usages: vacation.usages as VacationUsage[],
    },
    diary: diary as DiaryEntry[],
  };
}
