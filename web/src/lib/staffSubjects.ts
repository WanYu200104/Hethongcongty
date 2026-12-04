/* Môn dạy của nhân sự — tách ra khỏi route staff (Next.js không cho route
   export hàm ngoài các handler) để dùng chung giữa /api/staff và
   /api/staff/[id]. Logic giữ nguyên như hệ gốc liststaff/savestaff. */

/* Môn dạy suy ra từ các lớp đang dạy/phụ giảng (như hệ gốc liststaff);
   mảng subjects đã lưu chỉ là dự phòng khi nhân sự chưa có lớp nào. */
export function derivedSubjects(
  stored: unknown,
  classSubjects: (string | null | undefined)[],
): string[] {
  const fromClasses = [...new Set(classSubjects.filter(Boolean) as string[])];
  if (fromClasses.length > 0) return fromClasses;
  return Array.isArray(stored) ? (stored as string[]) : [];
}

/* "Môn dạy" ở form là một chuỗi (như hệ gốc savestaff.subject); lưu thành
   mảng subjects để dùng làm dự phòng hiển thị khi chưa có lớp. */
export function subjectToArray(subject?: string | string[] | null): string[] | undefined {
  if (Array.isArray(subject)) return subject;
  if (typeof subject === "string") {
    return subject.split(",").map((x) => x.trim()).filter(Boolean);
  }
  return undefined;
}
