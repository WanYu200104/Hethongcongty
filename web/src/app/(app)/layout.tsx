import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import FloatingAppShell from "@/components/FloatingAppShell";
import QueryProvider from "@/components/QueryProvider";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <QueryProvider>
      <FloatingAppShell permissions={user.permissions} username={user.username} avatar={user.avatar}>
        {children}
      </FloatingAppShell>
    </QueryProvider>
  );
}
