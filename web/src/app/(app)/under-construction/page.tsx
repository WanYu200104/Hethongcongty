import Link from "next/link";

export const dynamic = "force-dynamic";

export default function UnderConstructionPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="max-w-md text-center">
        <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
          Đang xây dựng
        </h1>
        <p className="mt-2 text-[13.5px] leading-[1.45] text-[var(--ink-muted)]">
          Mục này thuộc bộ phận Nghiên cứu và đang được xây dựng. Vui lòng quay
          lại sau.
        </p>
        <Link href="/classes" className="btn-ghost mt-6">
          Về danh sách lớp học
        </Link>
      </div>
    </div>
  );
}
