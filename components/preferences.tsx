"use client";

import { Moon, Sun } from "lucide-react";
import { workspaceMessages, type Locale } from "@/lib/i18n";
import { useDemoStore } from "./use-demo-store";

export function useTheme() {
  return useDemoStore<"light" | "dark">("theme", "light");
}

export function ThemeSwitch({ theme, onChange, locale }: { theme: "light" | "dark"; onChange: (theme: "light" | "dark") => void; locale: Locale }) {
  const copy = workspaceMessages[locale];
  const next = theme === "light" ? "dark" : "light";
  return <button className="theme-toggle icon-button" type="button" onClick={() => onChange(next)}
    aria-label={`${copy.theme}: ${copy[next]}`} title={`${copy.theme}: ${copy[next]}`} lang={locale}>
    {theme === "light" ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
  </button>;
}
