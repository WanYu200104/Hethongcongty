/**
 * Cache đọc phía server (in-memory, giới hạn bộ nhớ).
 * - Tối đa 200 entries, TTL 60s, đuổi entry cũ nhất khi đầy (LRU).
 * - Chỉ dùng cho các GET nặng chỉ-đọc (report, payment-stats, acceptance,
 *   classes, classes/[id]); mọi mutation handler gọi bustReadCache() ngay
 *   sau khi xác thực để số liệu không bao giờ cũ quá một lần ghi.
 * - Cache theo tiến trình (process-local): Render Free chạy 1 instance nên
 *   mọi request đều thấy cùng một cache; nếu sau này chạy nhiều instance,
 *   TTL 60s vẫn giới hạn độ cũ tối đa của số liệu.
 * - Chỉ cache kết quả thành công; lỗi (throw) không được ghi vào cache.
 */
const MAX_ENTRIES = 200;
const TTL_MS = 60_000;

type Entry = { value: unknown; expiresAt: number };

const store = new Map<string, Entry>();

function isFresh(e: Entry): boolean {
  return Date.now() < e.expiresAt;
}

/** Lấy giá trị đã cache, hoặc chạy loader rồi ghi vào cache. */
export async function getCached<T>(key: string, loader: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit) {
    if (isFresh(hit)) {
      // Chạm lại để giữ entry mới dùng ở cuối hàng đợi LRU.
      store.delete(key);
      store.set(key, hit);
      return hit.value as T;
    }
    store.delete(key);
  }
  const value = await loader();
  setCached(key, value);
  return value;
}

/** Ghi trực tiếp một giá trị vào cache (LRU: đầy thì đuổi entry cũ nhất). */
export function setCached<T>(key: string, value: T): void {
  if (store.has(key)) store.delete(key);
  while (store.size >= MAX_ENTRIES) {
    const oldest = store.keys().next();
    if (oldest.done) break;
    store.delete(oldest.value);
  }
  store.set(key, { value, expiresAt: Date.now() + TTL_MS });
}

/** Xóa toàn bộ cache đọc — gọi ở đầu mọi mutation handler (sau xác thực). */
export function bustReadCache(): void {
  store.clear();
}
