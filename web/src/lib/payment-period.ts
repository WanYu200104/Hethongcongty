import { addMonths } from "./auth";

/* Kỳ đóng (period) của từng khoản đóng — phân bổ FIFO y hệt hệ gốc
   (listpaymentstats trong server/src/actions.ts):
   - dues: các tháng còn phải đóng của ghi danh (due > 0), theo thứ tự tháng.
   - Khoản đóng lấp đầy tháng nợ cũ nhất trước; hoàn phí gỡ phần lấp đầy
     gần nhất trước (un-fill từ segment cuối về).
   - Không lấp được tháng nào => "Dư chuyển kỳ sau"; 1 tháng => "Tháng M/YYYY";
     nhiều tháng liên tục => "Tháng M1/YYYY – Tháng M2/YYYY"; không liên tục
     => liệt kê các tháng cách nhau bằng dấu phẩy. */

export function monthShort(m: string): string {
  const [y = "", mo = ""] = m.split("-");
  return `Tháng ${Number(mo)}/${y}`;
}

export type DueMonth = { month: string; remaining: number };
export type MoneyEventLike = { id: number; date: string; amount: number };

/** Trả về Map paymentId -> chuỗi kỳ đóng. `dues` bị trừ dần trong lúc chạy
  (gọi với một mảng dues mới cho mỗi ghi danh). */
export function computePeriods(
  dues: DueMonth[],
  payments: MoneyEventLike[],
  refunds: MoneyEventLike[],
): Map<number, string> {
  const segments: { paymentId: number; month: string; amount: number }[] = [];
  const events = [
    ...payments.map((p) => ({ kind: "pay" as const, id: p.id, date: p.date, amount: p.amount })),
    ...refunds.map((r) => ({ kind: "refund" as const, id: -r.id, date: r.date, amount: r.amount })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  for (const ev of events) {
    if (ev.kind === "pay") {
      let left = ev.amount;
      for (const d of dues) {
        if (left <= 0) break;
        if (d.remaining <= 0) continue;
        const take = Math.min(d.remaining, left);
        d.remaining -= take;
        left -= take;
        segments.push({ paymentId: ev.id, month: d.month, amount: take });
      }
    } else {
      let left = ev.amount;
      for (let i = segments.length - 1; i >= 0 && left > 0; i--) {
        const seg = segments[i];
        if (!seg) continue;
        const take = Math.min(seg.amount, left);
        seg.amount -= take;
        left -= take;
        const due = dues.find((d) => d.month === seg.month);
        if (due) due.remaining += take;
      }
    }
  }
  const monthsByPayment = new Map<number, string[]>();
  for (const seg of segments) {
    if (seg.amount <= 0) continue;
    const list = monthsByPayment.get(seg.paymentId) ?? [];
    if (!list.includes(seg.month)) list.push(seg.month);
    monthsByPayment.set(seg.paymentId, list);
  }
  const out = new Map<number, string>();
  for (const p of payments) {
    const months = (monthsByPayment.get(p.id) ?? []).sort();
    if (months.length === 0) {
      out.set(p.id, "Dư chuyển kỳ sau");
    } else if (months.length === 1) {
      out.set(p.id, monthShort(months[0] ?? ""));
    } else {
      const first = months[0] ?? "";
      const last = months[months.length - 1] ?? "";
      let contiguous = true;
      for (let i = 1; i < months.length; i++) {
        if (addMonths(months[i - 1] ?? "", 1) !== months[i]) {
          contiguous = false;
          break;
        }
      }
      out.set(
        p.id,
        contiguous
          ? `${monthShort(first)} – ${monthShort(last)}`
          : months.map(monthShort).join(", "),
      );
    }
  }
  return out;
}
