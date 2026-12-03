import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import Sidebar, { LogoutButton, ThemeToggle } from "@/components/Sidebar";
import { ToastHost } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <div className="flex min-h-screen">
      <Sidebar permissions={user.permissions} username={user.username} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-brand-200 bg-brand-50/90 px-4 py-3 backdrop-blur dark:border-brand-800 dark:bg-brand-950/90 md:px-6">
          <p className="truncate text-sm font-semibold text-brand-900 dark:text-brand-100">
            Công ty TNHH Đào tạo Đắc Thành
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <span className="hidden max-w-40 truncate text-sm text-stone-600 dark:text-stone-300 sm:inline">
              {user.username}
            </span>
            <LogoutButton />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1560px] flex-1 p-4 md:p-6">{children}</main>
      </div>
      <ToastHost />
    </div>
  );
}
