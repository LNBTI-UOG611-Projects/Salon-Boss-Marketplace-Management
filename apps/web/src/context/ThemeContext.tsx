"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

type Theme = "dark" | "light";

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: "light",
  toggleTheme: () => {},
  setTheme: () => {},
});

function readDocumentTheme(): Theme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function applyThemeToDocument(theme: Theme) {
  const root = document.documentElement;
  root.setAttribute("data-theme", theme);
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("light");

  useEffect(() => {
    const saved = localStorage.getItem("bossone-theme") as Theme | null;
    const initial: Theme =
      saved === "dark" || saved === "light" ? saved : readDocumentTheme();
    setThemeState(initial);
    applyThemeToDocument(initial);

    // Stay in sync when shared <ThemeToggle /> toggles html.dark directly
    const observer = new MutationObserver(() => {
      const current = readDocumentTheme();
      setThemeState(current);
      if (document.documentElement.getAttribute("data-theme") !== current) {
        document.documentElement.setAttribute("data-theme", current);
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  const setTheme = (t: Theme) => {
    setThemeState(t);
    try {
      localStorage.setItem("bossone-theme", t);
    } catch {
      // ignore private mode
    }
    applyThemeToDocument(t);
  };

  const toggleTheme = () => {
    const next: Theme = readDocumentTheme() === "dark" ? "light" : "dark";
    setTheme(next);
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
