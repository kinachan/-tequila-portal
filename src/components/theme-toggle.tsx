"use client";

import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  function toggleTheme() {
    const root = document.documentElement;
    const theme = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = theme;
    try {
      localStorage.setItem("bankatsu-theme", theme);
    } catch {
      // The in-page toggle still works when browser storage is unavailable.
    }
  }

  return (
    <button type="button" onClick={toggleTheme} className="button-secondary size-11 px-0">
      <Moon size={18} aria-hidden="true" className="dark:hidden" />
      <Sun size={18} aria-hidden="true" className="hidden dark:block" />
      <span className="sr-only dark:hidden">ダークテーマに切り替え</span>
      <span className="sr-only hidden dark:block">ライトテーマに切り替え</span>
    </button>
  );
}
