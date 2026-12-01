export const SERVICE_TYPES = [
  { id: "army", label: "육군", months: 18 },
  { id: "marine", label: "해병대", months: 18 },
  { id: "navy", label: "해군", months: 20 },
  { id: "airForce", label: "공군", months: 21 },
  { id: "socialService", label: "사회복무요원", months: 21 },
  { id: "alternativeService", label: "대체복무", months: 36 },
] as const;

export type ServiceType = (typeof SERVICE_TYPES)[number]["id"];

export function isServiceType(value: unknown): value is ServiceType {
  return SERVICE_TYPES.some((service) => service.id === value);
}

export function calculateDischargeDate(
  enlistmentDate: string,
  serviceType: ServiceType,
): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(enlistmentDate);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month, day));
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  const service = SERVICE_TYPES.find((item) => item.id === serviceType);
  if (!service) return null;

  const serviceMonths = service.months;
  const targetMonthIndex = year * 12 + month + serviceMonths;
  const targetYear = Math.floor(targetMonthIndex / 12);
  const targetMonth = targetMonthIndex % 12;
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const dischargeDate = new Date(
    Date.UTC(targetYear, targetMonth, Math.min(day, lastDayOfTargetMonth) - 1),
  );

  return dischargeDate.toISOString().slice(0, 10);
}
