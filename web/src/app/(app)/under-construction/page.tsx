import Link from "next/link";

export const dynamic = "force-dynamic";

export default function UnderConstructionPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="card max-w-md px-8 py-12 text-center">
        <h1 className="text-[28px] font-semibold leading-[1.2] tracking-[-0.025em] text-[var(--ink-primary)]">
          Đang xây dựng
        </h1>
        <p className="mt-2 text-[15px] leading-[1.45] text-[var(--ink-muted)]">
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
