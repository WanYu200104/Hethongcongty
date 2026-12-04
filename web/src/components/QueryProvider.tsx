"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, keepPreviousData } from "@tanstack/react-query";

/**
 * Provider TanStack Query dùng chung cho toàn app (gắn vào layout ở Phase 3).
 * Một QueryClient duy nhất cho mỗi phiên client; các trang chưa được chuyển
 * sang useQuery nên provider này hiện chỉ là nền tảng, chưa ảnh hưởng hành vi.
 */
export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: 600_000,
        refetchOnWindowFocus: false,
        placeholderData: keepPreviousData,
      },
    },
  });
}

export default function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => makeQueryClient());
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
