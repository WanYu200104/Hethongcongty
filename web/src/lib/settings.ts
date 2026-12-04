import { prisma } from "./prisma";

// Mặc định hệ thống — chỉ dùng khi DB chưa có key (seed ghi đè bằng cùng giá trị).
export const SETTING_DEFAULTS: Record<string, string> = {
  orgName: "Công ty TNHH Đào tạo Đắc Thành",
  defaultTuition: "300000",
  vatTeacher: "10",
  vatRoom: "8",
  vatB4: "10",
  officeRent: "12800000",
  officeSessionRate: "400000",
  taSalary: "375000",
  refundBeforeFirst: "100",
  refundAfter12: "50",
  refundAfter3Plus: "0",
  refundThreshold1: "0",
  refundThreshold2: "2",
  mgmtFeeDefault: "10",
  cycleDay: "25",
};

export async function getSettings(): Promise<Record<string, string>> {
  const rows = await prisma.setting.findMany();
  const map: Record<string, string> = { ...SETTING_DEFAULTS };
  for (const r of rows) map[r.key] = r.value;
  return map;
}

export async function getSetting(key: string): Promise<string> {
  const row = await prisma.setting.findUnique({ where: { key } });
  if (row) return row.value;
  return SETTING_DEFAULTS[key] ?? "";
}

export async function getSettingNum(key: string): Promise<number> {
  const v = await getSetting(key);
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await prisma.setting.upsert({
    where: { key },
    update: { value },
    create: { key, value },
  });
}
