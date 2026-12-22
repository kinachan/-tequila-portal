import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "テキーラ！専用アプリ", template: "%s | テキーラ！専用アプリ" },
  description: "テキーラ！専用アプリのバンドメンバー向け運営ポータル",
  robots: { index: false, follow: false },
};

const themeScript = `(() => {
  let theme;
  try { theme = localStorage.getItem('bankatsu-theme'); } catch {}
  document.documentElement.dataset.theme = theme === 'dark' || theme === 'light'
    ? theme : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>{children}</body>
    </html>
  );
}
