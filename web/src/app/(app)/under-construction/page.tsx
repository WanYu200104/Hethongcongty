import Link from "next/link";

export const dynamic = "force-dynamic";

export default function UnderConstructionPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="card max-w-md p-8 text-center">
        <div
          className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-brand-100 dark:bg-brand-800"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-7 w-7 text-brand-700 dark:text-brand-300"
          >
            <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
          </svg>
        </div>
        <h1 className="text-xl font-bold">Đang xây dựng</h1>
        <p className="mt-2 text-sm text-stone-500 dark:text-stone-400">
          Mục này thuộc bộ phận Nghiên cứu và đang được xây dựng. Vui lòng quay
          lại sau.
        </p>
        <Link href="/classes" className="btn-primary mt-6">
          Về danh sách lớp học
        </Link>
      </div>
    </div>
  );
}
