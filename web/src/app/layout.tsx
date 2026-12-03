import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hệ thống quản lý trung tâm đào tạo — Công ty TNHH Đào tạo Đắc Thành",
  description: "Quản lý lớp học, học phí, điểm danh, nghiệm thu phòng, đối soát và báo cáo.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark')}}catch(e){}`,
          }}
        />
      </head>
      <body className="bg-brand-50 text-stone-800 dark:bg-brand-950 dark:text-stone-200 antialiased">
        {children}
      </body>
    </html>
  );
}
