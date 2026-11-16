import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "군 비서 | 나만의 복무 관리",
  description: "복무 일정부터 자기계발까지, 군 생활을 한곳에서 관리하세요.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
