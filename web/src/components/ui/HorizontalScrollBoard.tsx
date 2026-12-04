"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * HorizontalScrollBoard — khung cuộn ngang dùng chung cho mọi bảng rộng.
 *
 * Đặt BÊN TRONG soft-panel bo tròn (rounded-[24px]); chính component này là
 * lớp cuộn, không phải panel.
 *
 * Containment (bắt buộc để cuộn được thay vì bị cắt):
 * - Board tự giữ `min-w-0 max-w-full`; mọi flex/grid ancestor của <main>
 *   (FloatingAppShell: cột phải `min-w-0 flex-1`, <main> `min-w-0 max-w-full`)
 *   và mọi soft-panel bọc board cũng phải có min-w-0 max-w-full — nếu một
 *   ancestor thiếu min-w-0, nội dung rộng sẽ ép vỡ layout thay vì cuộn.
 * - Nội dung trong dùng `w-max min-w-full` (+ minWidth nếu truyền) nên board
 *   luôn rộng bằng nội dung, không bao giờ bị co lại.
 *
 * 3 cách cuộn:
 * 1. Native: trackpad / thanh cuộn siêu mỏng 6px (class .hscrollboard,
 *    globals.css) ở đáy board.
 * 2. Kéo-thả (click-and-drag) trên vùng trống của bảng: cursor-grab /
 *    active:cursor-grabbing; các click trên button / link / input / cell
 *    tương tác KHÔNG bị chiếm (drag chỉ bắt đầu khi target không nằm trong
 *    button, a, input, select, textarea, [contenteditable], [data-no-drag]);
 *    click đi sau một lần kéo bị chặn để không kích hoạt hành động của ô.
 * 3. Shift + wheel: native, không bị chặn. Cộng thêm 2 nút kính nổi ‹ / ›
 *    chỉ hiện khi còn cột ngoài màn hình (theo dõi scrollLeft/scrollWidth/
 *    clientWidth qua scroll + ResizeObserver), kèm dải mờ gradient 24px ở
 *    (các) cạnh còn nội dung ẩn.
 *
 * Props: children, minWidth (vd "1280px") — chiều rộng tối thiểu của nội
 * dung, className — class thêm cho khung ngoài. Không phụ thuộc thêm.
 */
export default function HorizontalScrollBoard({
  children,
  minWidth,
  className,
}: {
  children: ReactNode;
  minWidth?: string;
  className?: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startLeft: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
  const [dragging, setDragging] = useState(false);

  const update = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 1);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, []);

  /* Cập nhật trạng thái nút/mờ khi cuộn, đổi kích thước, hoặc nội dung đổi. */
  useEffect(() => {
    update();
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    const inner = el.firstElementChild;
    if (inner) ro.observe(inner);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [update]);

  const scrollBy = (dir: 1 | -1) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const t = e.target as HTMLElement;
    /* Không chiếm click trên phần tử tương tác — chỉ kéo từ vùng trống. */
    if (t.closest("button, a, input, select, textarea, [contenteditable], [data-no-drag]")) return;
    const el = scrollRef.current;
    if (!el) return;
    suppressClickRef.current = false;
    dragRef.current = { startX: e.clientX, startLeft: el.scrollLeft, moved: false };
    el.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const el = scrollRef.current;
    if (!drag || !el) return;
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) > 3) {
      drag.moved = true;
      setDragging(true);
    }
    if (drag.moved) el.scrollLeft = drag.startLeft - dx;
  };

  const endDrag = () => {
    if (dragRef.current?.moved) suppressClickRef.current = true;
    dragRef.current = null;
    setDragging(false);
  };

  /* Click đi ngay sau một lần kéo là hệ quả của kéo, không phải click thật. */
  const onClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className={`relative min-w-0 max-w-full ${className ?? ""}`}>
      <div
        ref={scrollRef}
        onScroll={update}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={onClickCapture}
        className={`hscrollboard w-full overflow-x-auto overscroll-x-contain ${
          dragging ? "cursor-grabbing select-none" : "cursor-grab"
        }`}
      >
        <div style={minWidth ? { minWidth } : undefined} className="w-max min-w-full">
          {children}
        </div>
      </div>

      {/* Dải mờ 24px ở cạnh còn nội dung ẩn */}
      {canLeft && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 bg-gradient-to-r from-[var(--surface-sheet)] to-transparent"
        />
      )}
      {canRight && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 bg-gradient-to-l from-[var(--surface-sheet)] to-transparent"
        />
      )}

      {/* Nút kính nổi — chỉ hiện khi còn cột ngoài màn hình ở hướng đó */}
      {canLeft && (
        <button
          type="button"
          onClick={() => scrollBy(-1)}
          aria-label="Cuộn sang trái"
          className="glass-bubble absolute left-2 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[18px] leading-none text-[var(--ink-secondary)] transition-colors duration-150 ease-out hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
        >
          ‹
        </button>
      )}
      {canRight && (
        <button
          type="button"
          onClick={() => scrollBy(1)}
          aria-label="Cuộn sang phải"
          className="glass-bubble absolute right-2 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[18px] leading-none text-[var(--ink-secondary)] transition-colors duration-150 ease-out hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
        >
          ›
        </button>
      )}
    </div>
  );
}
