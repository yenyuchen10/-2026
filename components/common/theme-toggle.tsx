"use client";

import { useEffect, useState } from "react";

export type ThemeMode = "light-pink" | "light-blue" | "dark-pink" | "dark-blue";

const THEME_STORAGE_KEY = "riri-theme-mode";
const themeOptions: { value: ThemeMode; label: string }[] = [
  { value: "light-pink", label: "淺粉" },
  { value: "light-blue", label: "淺藍" },
  { value: "dark-pink", label: "深粉" },
  { value: "dark-blue", label: "深藍" },
];

const isThemeMode = (value: string | null): value is ThemeMode =>
  value === "light-pink" || value === "light-blue" || value === "dark-pink" || value === "dark-blue";

function applyTheme(theme: ThemeMode) {
  document.documentElement.setAttribute("data-theme", theme.startsWith("dark-") ? "dark" : "light");
  document.documentElement.setAttribute("data-palette", theme.endsWith("-blue") ? "blue" : "pink");
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<ThemeMode>("light-pink");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const preferred: ThemeMode = isThemeMode(saved)
        ? saved
        : saved === "dark"
          ? "dark-blue"
          : saved === "light"
            ? "light-pink"
            : prefersDark
              ? "dark-blue"
              : "light-pink";
      applyTheme(preferred);
      queueMicrotask(() => setTheme(preferred));
      if (saved === "dark" || saved === "light") {
        window.localStorage.setItem(THEME_STORAGE_KEY, preferred);
      }
    } catch {
      // Ignore storage access issues
    }
  }, []);

  function selectTheme(value: ThemeMode) {
    setTheme(value);
    applyTheme(value);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, value);
    } catch {
      // Ignore storage access issues
    }
  }

  return (
    <div className="theme-swatch-group" role="group" aria-label="色彩主題">
      {themeOptions.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          className={`theme-swatch theme-swatch-${value}${theme === value ? " is-selected" : ""}`}
          onClick={() => selectTheme(value)}
          aria-label={`切換至${label}主題`}
          aria-pressed={theme === value}
        />
      ))}
    </div>
  );
}
