"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/language";
import { cn } from "@/lib/utils";

type Theme = "light" | "dark";

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  try {
    localStorage.setItem("explore-theme", theme);
  } catch (error) {
    console.error("Could not save the selected theme:", error);
  }
}

export function ThemeToggle({ inverted = false }: { inverted?: boolean }) {
  const [theme, setTheme] = useState<Theme>("light");
  const { t } = useLanguage();

  useEffect(() => {
    setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
  }, []);

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    applyTheme(nextTheme);
    setTheme(nextTheme);
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={toggleTheme}
      aria-label={t(`Switch to ${theme === "dark" ? "light" : "dark"} mode`)}
      title={t(`Switch to ${theme === "dark" ? "light" : "dark"} mode`)}
      className={cn(
        inverted
          ? "text-destination-menu-foreground hover:bg-destination-menu-foreground/10"
          : undefined
      )}
    >
      {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}
